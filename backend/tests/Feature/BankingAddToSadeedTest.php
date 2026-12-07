<?php

namespace Tests\Feature;

use App\Models\BankExpense;
use App\Models\BankReconciliationEvent;
use App\Models\BankStatement;
use App\Models\OtherReceipt;
use Illuminate\Support\Facades\Storage;

/**
 * Bank Transactions: why each row differs from SADEED, and Add to SADEED -
 * a bank line SADEED has no record of entered as an expense or as income,
 * and matched to it. The demo's statement (Bank Muscat, last month) has a
 * bank charge, an unidentified credit, an amount mismatch and a SADEED
 * record not on the statement.
 */
class BankingAddToSadeedTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function reconciliation(int $statementId): array
    {
        return $this->as('admin')->getJson($this->api('banking/reconciliation?statementId='.$statementId))->assertOk()->json('data');
    }

    private function balanceOf(int $accountId): float
    {
        return collect($this->as('admin')->getJson($this->api('banking/accounts'))->assertOk()->json('data'))
            ->firstWhere('id', $accountId)['bookBalance'];
    }

    public function test_every_row_that_differs_says_why_and_the_summary_explains_the_difference(): void
    {
        $statement = BankStatement::firstOrFail();
        $view = $this->reconciliation($statement->id);
        $rows = collect($view['rows']);

        $charge = $rows->firstWhere('status', 'missing_in_sadeed');
        $this->assertStringContainsString('Bank charge on the statement with no matching expense in SADEED', $charge['reason']);
        $this->assertSame(['kind' => 'expense', 'category' => 'Bank Charges'], array_intersect_key($charge['suggestion'], ['kind' => 1, 'category' => 1]));

        $credit = $rows->firstWhere('status', 'unidentified');
        $this->assertStringContainsString('Credit of 300.000 with no invoice payment or receipt in SADEED', $credit['reason']);
        $this->assertSame('income', $credit['suggestion']['kind']);

        $this->assertStringContainsString('25.000 more left the account', $rows->firstWhere('status', 'amount_mismatch')['reason']);
        $this->assertStringContainsString('but the statement shows no such', $rows->firstWhere('status', 'not_in_statement')['reason']);
        $this->assertNull($rows->firstWhere('status', 'matched')['reason']);

        $this->assertStringStartsWith('Difference of '.number_format(abs($view['summary']['difference']), 3).':', $view['summary']['explanation']);
        $this->assertStringContainsString('1 bank charge not in SADEED (15.000)', $view['summary']['explanation']);
        $this->assertStringContainsString('1 unrecorded credit (300.000)', $view['summary']['explanation']);
    }

    public function test_a_bank_charge_is_added_as_an_expense_lowers_the_balance_and_is_matched(): void
    {
        $statement = BankStatement::firstOrFail();
        $before = $this->reconciliation($statement->id);
        $charge = collect($before['rows'])->firstWhere('status', 'missing_in_sadeed');
        $balance = $this->balanceOf($statement->account_id);

        $after = $this->as('accounts')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $charge['lineId'], 'kind' => 'expense',
        ])->assertOk()->json('data');

        $expense = BankExpense::firstOrFail();
        $this->assertSame('Bank Charges', $expense->category);
        $this->assertSame(15.0, $expense->amount);
        $this->assertSame($charge['lineId'], $expense->statement_line_id);

        $row = collect($after['rows'])->firstWhere('lineId', $charge['lineId']);
        $this->assertSame('matched', $row['status']);
        $this->assertSame('bank-expense:'.$expense->id, $row['entryKey']);
        $this->assertSame('Bank Expense', $row['sourceKind']);
        $this->assertSame($before['summary']['counts']['matched'] + 1, $after['summary']['counts']['matched']);
        $this->assertEqualsWithDelta($before['summary']['difference'] - 15, $after['summary']['difference'], 0.001);
        $this->assertStringNotContainsString('bank charge', $after['summary']['explanation']);

        $this->assertEqualsWithDelta($balance - 15, $this->balanceOf($statement->account_id), 0.001);
        $history = $this->as('admin')->getJson($this->api('banking/accounts/'.$statement->account_id.'/entries'))->json('data');
        $this->assertSame('Bank Expense', collect($history)->firstWhere('key', 'bank-expense:'.$expense->id)['kind']);

        $event = BankReconciliationEvent::where('action', 'added_to_sadeed')->firstOrFail();
        $this->assertStringStartsWith('Added to SADEED as Expense', $event->note);
        $this->assertStringContainsString('by ', $event->note);

        // Never twice.
        $this->as('admin')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $charge['lineId'], 'kind' => 'expense',
        ])->assertUnprocessable()->assertJsonValidationErrors('lineId');
        $this->as('admin')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $charge['lineId'], 'kind' => 'income',
        ])->assertUnprocessable();
        $this->assertSame(1, BankExpense::count());
    }

    public function test_an_unidentified_credit_is_added_as_income_and_matched(): void
    {
        $statement = BankStatement::firstOrFail();
        $credit = collect($this->reconciliation($statement->id)['rows'])->firstWhere('status', 'unidentified');
        $balance = $this->balanceOf($statement->account_id);

        $after = $this->as('admin')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $credit['lineId'], 'kind' => 'income', 'description' => 'Client deposit, to be identified',
        ])->assertOk()->json('data');

        $receipt = OtherReceipt::where('statement_line_id', $credit['lineId'])->firstOrFail();
        $this->assertSame(300.0, $receipt->amount);
        $this->assertSame('Client deposit, to be identified', $receipt->description);
        $this->assertSame($credit['date'], $receipt->receipt_date->format('Y-m-d'));
        $row = collect($after['rows'])->firstWhere('lineId', $credit['lineId']);
        $this->assertSame('matched', $row['status']);
        $this->assertSame('receipt:'.$receipt->id, $row['entryKey']);
        // The book balance rises by the credit; the receipt is not before the statement's dates.
        $this->assertEqualsWithDelta($balance + 300, $this->balanceOf($statement->account_id), 0.001);

        $this->as('admin')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $credit['lineId'], 'kind' => 'income',
        ])->assertUnprocessable();
    }

    public function test_only_lines_sadeed_lacks_can_be_added_and_only_by_those_who_reconcile(): void
    {
        $statement = BankStatement::firstOrFail();
        $rows = collect($this->reconciliation($statement->id)['rows']);

        $this->as('admin')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $rows->firstWhere('status', 'amount_mismatch')['lineId'], 'kind' => 'expense',
        ])->assertUnprocessable()->assertJsonValidationErrors('lineId');
        $this->as('admin')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $rows->firstWhere('status', 'unidentified')['lineId'], 'kind' => 'gift',
        ])->assertUnprocessable()->assertJsonValidationErrors('kind');

        $this->as('aisha')->postJson($this->api('banking/reconciliation/add'), [
            'statementId' => $statement->id, 'lineId' => $rows->firstWhere('status', 'missing_in_sadeed')['lineId'], 'kind' => 'expense',
        ])->assertForbidden();
        $this->assertSame(0, BankExpense::count());
    }
}
