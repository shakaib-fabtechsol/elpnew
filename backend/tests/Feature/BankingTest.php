<?php

namespace Tests\Feature;

use App\Models\BankReconciliationEvent;
use App\Models\BankStatement;
use App\Models\BankStatementLine;
use App\Services\Banking\StatementReader;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use ZipArchive;

/**
 * Finance > Banking: balances, transfers, other receipts, statement import
 * with automatic matching, and the exception review on Bank Transactions.
 * The demo carries the Banking test data: last month's (September's)
 * statement for Bank Muscat, matched.
 */
class BankingTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function balanceOf(int $accountId): float
    {
        return collect($this->as('admin')->getJson($this->api('banking/accounts'))->assertOk()->json('data'))
            ->firstWhere('id', $accountId)['bookBalance'];
    }

    public function test_only_people_given_banking_see_it_and_the_accountant_has_it(): void
    {
        $this->as('aisha')->getJson($this->api('banking/accounts'))->assertForbidden();
        $this->as('aisha')->postJson($this->api('banking/transfers'), [])->assertForbidden();
        $this->as('accounts')->getJson($this->api('banking/dashboard'))->assertOk();
    }

    public function test_the_dashboard_is_worked_out_from_the_records(): void
    {
        $data = $this->as('admin')->getJson($this->api('banking/dashboard?month=2026-10'))->assertOk()->json('data');

        $this->assertSame(6, $data['balance']['accounts']);
        $this->assertEqualsWithDelta($data['balance']['total'], $data['balance']['firm'] + $data['balance']['client'], 0.001);
        $this->assertEqualsWithDelta($data['income'] - $data['expenses'], $data['net'], 0.001);
        $this->assertCount(6, $data['chart']);
        $this->assertSame('2026-10', $data['chart'][5]['month']);

        // September's statement is matched with exceptions left to review.
        $september = $this->as('admin')->getJson($this->api('banking/dashboard?month=2026-09'))->json('data.reconciliation');
        $this->assertSame(1, $september['attention']);
    }

    public function test_a_transfer_moves_the_balance_between_two_different_accounts(): void
    {
        $before = [$this->balanceOf(1), $this->balanceOf(2)];

        $this->as('admin')->postJson($this->api('banking/transfers'), [
            'transferDate' => '2026-10-08', 'fromAccountId' => 1, 'toAccountId' => 1, 'amount' => 100,
        ])->assertUnprocessable()->assertJsonValidationErrors('toAccountId');

        $this->as('accounts')->post($this->api('banking/transfers'), [
            'transferDate' => '2026-10-08', 'fromAccountId' => 1, 'toAccountId' => 2, 'amount' => 250.5,
            'reference' => 'TRX-777', 'proof' => UploadedFile::fake()->create('proof.pdf', 20, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('data.transferNo', fn ($no) => str_starts_with($no, 'TRF-'))
            ->assertJsonPath('data.proofName', 'proof.pdf');

        $this->assertEqualsWithDelta($before[0] - 250.5, $this->balanceOf(1), 0.001);
        $this->assertEqualsWithDelta($before[1] + 250.5, $this->balanceOf(2), 0.001);
    }

    public function test_an_other_receipt_adds_to_the_credited_account(): void
    {
        $before = $this->balanceOf(4);
        $this->as('admin')->postJson($this->api('banking/receipts'), [
            'receiptDate' => '2026-10-05', 'description' => 'Bank Interest', 'accountId' => 4, 'amount' => 12.345,
        ])->assertCreated()->assertJsonPath('data.receiptNo', fn ($no) => str_starts_with($no, 'OR-'));

        $this->assertEqualsWithDelta($before + 12.345, $this->balanceOf(4), 0.001);
        $this->as('admin')->postJson($this->api('banking/receipts'), ['receiptDate' => '2026-10-05', 'accountId' => 4, 'amount' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors(['description', 'amount']);
    }

    public function test_a_statement_is_imported_matched_and_never_imported_twice(): void
    {
        $this->as('admin')->postJson($this->api('banking/receipts'), [
            'receiptDate' => '2026-10-03', 'description' => 'Insurance Refund', 'accountId' => 2, 'amount' => 80, 'reference' => 'INS-5521',
        ])->assertCreated();
        $receipts = $this->as('admin')->getJson($this->api('banking/receipts'))->json('data');

        $csv = "Statement Period: 01/10/2026 to 08/10/2026\nOpening Balance,,,,,1000.000\n"
            ."Date,Description,Reference,Debit,Credit,Balance\n"
            ."03/10/2026,Insurance refund INS-5521,,,80.000,1080.000\n"
            ."06/10/2026,Bank Charges,CHG-9,1.500,,1078.500\n"
            ."07/10/2026,Unknown credit,,,500.000,1578.500\n";
        $file = UploadedFile::fake()->createWithContent('NBO Oct 2026.csv', $csv);

        $statement = $this->as('accounts')->post($this->api('banking/statements'), ['accountId' => 2, 'file' => $file], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'Processed')
            ->assertJsonPath('data.periodFrom', '2026-10-01')
            ->assertJsonPath('data.periodTo', '2026-10-08')
            ->assertJsonPath('data.lineCount', 3)
            ->json('data');
        $this->assertSame(1, $statement['review']['matched']);

        $statuses = BankStatementLine::where('statement_id', $statement['id'])->orderBy('line_date')->pluck('match_status')->all();
        $this->assertSame(['matched', 'missing_in_sadeed', 'unidentified'], $statuses);
        $this->assertSame('receipt:'.collect($receipts)->firstWhere('reference', 'INS-5521')['id'], BankStatementLine::where('statement_id', $statement['id'])->first()->matched_key);
        $this->assertTrue(BankReconciliationEvent::where('statement_id', $statement['id'])->where('action', 'imported')->exists());

        // The same account over an overlapping period is refused, with the reason.
        $again = UploadedFile::fake()->createWithContent('again.csv', "Date,Description,Amount\n05/10/2026,Something,10\n");
        $this->as('admin')->post($this->api('banking/statements'), ['accountId' => 2, 'file' => $again], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('file')
            ->assertJsonPath('errors.file.0', fn ($m) => str_contains($m, 'already imported'));

        // An unreadable file type.
        $this->as('admin')->post($this->api('banking/statements'), ['accountId' => 2, 'file' => UploadedFile::fake()->create('x.docx', 5)], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_exceptions_are_reviewed_without_changing_any_amount(): void
    {
        $statement = BankStatement::firstOrFail();
        $view = $this->as('admin')->getJson($this->api('banking/reconciliation?statementId='.$statement->id))->assertOk()->json('data');
        $rows = collect($view['rows']);
        $this->assertSame($view['summary']['counts']['all'], $rows->count());
        $this->assertGreaterThan(0, $view['summary']['counts']['review']);
        $this->assertSame($view['summary']['counts']['review'], $view['summary']['requiringReview']);

        // Confirm the suggested match.
        $possible = $rows->firstWhere('status', 'possible_match');
        $after = $this->as('admin')->postJson($this->api('banking/reconciliation/match'), [
            'statementId' => $statement->id, 'lineId' => $possible['lineId'], 'entryKey' => $possible['suggested']['key'],
        ])->assertOk()->json('data');
        $this->assertSame('matched', collect($after['rows'])->firstWhere('lineId', $possible['lineId'])['status']);

        // The same SADEED record cannot be matched twice.
        $charge = $rows->firstWhere('status', 'missing_in_sadeed');
        $this->as('admin')->postJson($this->api('banking/reconciliation/match'), [
            'statementId' => $statement->id, 'lineId' => $charge['lineId'], 'entryKey' => $possible['suggested']['key'],
        ])->assertUnprocessable();

        // Reject it again: back to unmatched.
        $this->as('admin')->postJson($this->api('banking/reconciliation/reject'), ['statementId' => $statement->id, 'lineId' => $possible['lineId']])
            ->assertOk();
        $this->assertNull(BankStatementLine::find($possible['lineId'])->matched_key);

        // Mark as reviewed: recorded, nothing else changes.
        $mismatch = $rows->firstWhere('status', 'amount_mismatch');
        $amounts = BankStatementLine::where('statement_id', $statement->id)->pluck('amount', 'id')->all();
        $reviewed = $this->as('admin')->postJson($this->api('banking/reconciliation/review'), ['statementId' => $statement->id, 'lineId' => $mismatch['lineId']])
            ->assertOk()->json('data');
        $row = collect($reviewed['rows'])->firstWhere('lineId', $mismatch['lineId']);
        $this->assertSame('amount_mismatch', $row['status']);
        $this->assertNotNull($row['reviewed']);
        $this->assertSame($amounts, BankStatementLine::where('statement_id', $statement->id)->pluck('amount', 'id')->all());
        $this->assertEquals($view['summary']['difference'], $reviewed['summary']['difference']);

        // A note on a SADEED record the bank does not show.
        $missing = collect($reviewed['rows'])->firstWhere('status', 'not_in_statement');
        $this->as('admin')->postJson($this->api('banking/reconciliation/note'), ['statementId' => $statement->id, 'entryKey' => $missing['entryKey'], 'note' => 'Cleared on 2 Oct.'])
            ->assertOk();
        $history = $this->as('admin')->getJson($this->api('banking/reconciliation/history?statementId='.$statement->id.'&entryKey='.$missing['entryKey']))->json('data');
        $this->assertSame('Cleared on 2 Oct.', collect($history)->firstWhere('action', 'note')['note']);

        $this->as('aisha')->postJson($this->api('banking/reconciliation/review'), ['statementId' => $statement->id, 'lineId' => $mismatch['lineId']])->assertForbidden();
    }

    public function test_an_excel_statement_is_read_directly(): void
    {
        $rows = [['Transaction Date', 'Narrative', 'Ref', 'Amount', 'Balance'], ['46300', 'Salary transfer', 'TRX-1', '-100.5', '900'], ['01/10/2026', 'Deposit', '', '1,250.000', '2150']];
        $path = tempnam(sys_get_temp_dir(), 'xlsx');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        $strings = [];
        $sheet = '';
        foreach ($rows as $r => $row) {
            $sheet .= '<row r="'.($r + 1).'">';
            foreach ($row as $c => $value) {
                $ref = chr(65 + $c).($r + 1);
                if (is_numeric($value)) {
                    $sheet .= '<c r="'.$ref.'"><v>'.$value.'</v></c>';
                } else {
                    $strings[] = $value;
                    $sheet .= '<c r="'.$ref.'" t="s"><v>'.(count($strings) - 1).'</v></c>';
                }
            }
            $sheet .= '</row>';
        }
        $zip->addFromString('xl/worksheets/sheet1.xml', '<worksheet><sheetData>'.$sheet.'</sheetData></worksheet>');
        $zip->addFromString('xl/sharedStrings.xml', '<sst>'.implode('', array_map(fn ($s) => '<si><t>'.htmlspecialchars($s).'</t></si>', $strings)).'</sst>');
        $zip->close();

        $read = app(StatementReader::class)->read(new UploadedFile($path, 'statement.xlsx', null, null, true));

        $this->assertSame('excel', $read['method']);
        $this->assertCount(2, $read['lines']);
        $this->assertSame('2026-10-05', $read['lines'][0]['date']);
        $this->assertSame(-100.5, $read['lines'][0]['amount']);
        $this->assertSame(1250.0, $read['lines'][1]['amount']);
    }
}
