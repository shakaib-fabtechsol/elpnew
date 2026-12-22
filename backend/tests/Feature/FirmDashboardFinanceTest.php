<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\DirectExpense;
use App\Models\SalaryPayment;
use App\Services\Ai\AiClient;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\NullAiClient;
use App\Services\Banking\BookEntries;
use App\Services\Dashboard\Insights;
use Illuminate\Http\UploadedFile;

/**
 * Firm Dashboard - Financial Overview and Bank Accounts (Part III 10), and
 * AI Management Insights (Part III 10.5): figures from the records, against
 * the period before, drilling through to the list they came from, and only
 * for those allowed to see the firm's money.
 */
class FirmDashboardFinanceTest extends ApiTestCase
{
    /** A quiet stretch of 2024 the demo data does not reach; its previous period is the 91 days before. */
    private const PERIOD = 'dashboard/firm/financial-overview?period=custom&from=2024-01-01&to=2024-03-31';

    private Client $client;

    protected function setUp(): void
    {
        parent::setUp();
        $this->app->instance(AiClient::class, new NullAiClient);

        $this->client = Client::create(['client_no' => 'CL-9801', 'type' => 'Company', 'name_en' => 'Dashboard Test LLC', 'status' => 'Active']);
        $invoice = fn (string $no, string $date, string $due, float $amount, float $paid, array $more = []) => ClientInvoice::create([
            'client_id' => $this->client->id, 'invoice_no' => $no, 'description' => 'Legal Fees', 'invoice_date' => $date,
            'due_date' => $due, 'amount' => $amount, 'paid_amount' => $paid, ...$more,
        ]);
        $invoice('INV-T1', '2024-01-10', '2024-02-10', 1000, 1000);
        $invoice('INV-T2', '2024-02-01', '2024-03-01', 500, 0);
        $invoice('INV-T3', '2023-11-15', '2023-12-15', 800, 300);
        $invoice('INV-T4', '2024-03-05', '2024-03-20', 200, 0, ['cancelled_at' => '2024-03-06 10:00:00']);

        $expense = fn (string $no, string $day, float $amount) => DirectExpense::create([
            'expense_no' => $no, 'type_key' => 'office', 'path' => ['Office Expenses'], 'spent_on' => $day, 'amount' => $amount,
        ]);
        $expense('EXP-T-1', '2024-02-02', 400);
        $expense('EXP-T-2', '2023-11-20', 100);
    }

    private function kpi(array $data, string $key): ?array
    {
        return collect($data['kpis'])->firstWhere('key', $key);
    }

    public function test_figures_come_from_the_records_against_the_period_before(): void
    {
        $data = $this->as('accounts')->getJson($this->api(self::PERIOD))->assertOk()->json('data');

        $this->assertSame(['from' => '2023-10-02', 'to' => '2023-12-31'], array_intersect_key($data['applied']['previous'], ['from' => 1, 'to' => 1]));
        // Cancelled INV-T4 is not revenue.
        $this->assertEquals([1500, 800, 'period'], [$this->kpi($data, 'revenue')['value'], $this->kpi($data, 'revenue')['previous'], $this->kpi($data, 'revenue')['kind']]);
        // Paid amounts, dated as Banking books them (the due date).
        $this->assertEquals([1000, 300], [$this->kpi($data, 'collections')['value'], $this->kpi($data, 'collections')['previous']]);
        $this->assertEquals([400, 100], [$this->kpi($data, 'expenses')['value'], $this->kpi($data, 'expenses')['previous']]);
        $this->assertEquals([600, 200], [$this->kpi($data, 'profit')['value'], $this->kpi($data, 'profit')['previous']]);

        $this->assertSame('balance', $this->kpi($data, 'outstanding')['kind']);
        $this->assertNull($this->kpi($data, 'outstanding')['previous']);
        $this->assertEquals(1000, $this->kpi($data, 'outstanding')['value']);
        $this->assertSame(2, $this->kpi($data, 'outstanding-count')['value']);

        // Revenue vs expenses for each month, and every unpaid invoice > 90 days late.
        $months = collect($data['charts'])->firstWhere('key', 'revenue-expenses')['series'];
        $this->assertSame(['Jan 2024', 'Feb 2024', 'Mar 2024'], array_column($months[0]['points'], 'label'));
        $this->assertEquals([1000, 500, 0], array_column($months[0]['points'], 'value'));
        $this->assertEquals([0, 400, 0], array_column($months[1]['points'], 'value'));
        $ageing = collect($data['charts'])->firstWhere('key', 'invoice-ageing')['series'][0]['points'];
        $this->assertEquals([0, 0, 0, 0, 1000], array_column($ageing, 'value'));
        $this->assertSame(['Not Yet Due', '1–30 Days', '31–60 Days', '61–90 Days', 'Over 90 Days'], array_column($ageing, 'label'));

        $this->assertEqualsCanonicalizing(['INV-T3', 'INV-T2'], array_column($data['tables'][0]['rows'], 'invoiceNo'));

        // Findings: late invoices, and expenses up 300%.
        $texts = array_column($data['insights']['items'], 'text');
        $this->assertSame('risk', $data['insights']['items'][0]['level']);
        $this->assertStringContainsString('2 invoices are past due', $texts[0]);
        $this->assertStringContainsString('Expenses rose by 300%', $texts[1]);
    }

    public function test_expenses_are_the_firms_own_cost_salaries_in_and_recoverable_or_lent_money_out(): void
    {
        // Client, 19 Dec 2026: salaries count; court fees paid for clients and
        // employee advances or loans do not; a salary is never counted twice.
        $employee = \App\Models\Employee::query()->first();
        SalaryPayment::create([
            'employee_id' => $employee->id, 'month' => 2, 'year' => 2024,
            'basic' => 1000, 'allowances' => 200, 'loan_deducted' => 50, 'status' => SalaryPayment::TRANSFERRED, 'payment_date' => '2024-02-25',
        ]);
        $expense = fn (string $no, string $type, array $path, float $amount) => DirectExpense::create([
            'expense_no' => $no, 'type_key' => $type, 'path' => $path, 'spent_on' => '2024-02-10', 'amount' => $amount,
        ]);
        $expense('EXP-T-3', 'court-case', ['Court & Case Expenses', 'Court Fees', 'Case Filing Fees'], 75);
        $expense('EXP-T-4', 'advances-loans', ['Employee Advances & Loans', 'Advances & Loans', 'Salary Advance'], 300);
        $expense('EXP-T-5', 'employee', ['Employee Expenses', 'Employee Expenses', 'Salaries'], 1200);

        $data = $this->as('accounts')->getJson($this->api(self::PERIOD))->assertOk()->json('data');

        // 400 office expense + 1,200 salary (basic + allowances, before the loan recovery).
        $this->assertEquals(1600, $this->kpi($data, 'expenses')['value']);
    }

    public function test_a_direct_expense_counts_under_the_branch_it_was_recorded_for(): void
    {
        // D-3 (19 Dec): expenses are branch-linked; one recorded before
        // branches were asked for (EXP-T-1) counts under All Branches only.
        DirectExpense::create([
            'expense_no' => 'EXP-T-6', 'type_key' => 'office', 'path' => ['Office Expenses'], 'branch' => 'Salalah', 'spent_on' => '2024-02-12', 'amount' => 250,
        ]);

        $all = $this->as('accounts')->getJson($this->api(self::PERIOD))->assertOk()->json('data');
        $salalah = $this->as('accounts')->getJson($this->api(self::PERIOD.'&branch=2'))->assertOk()->json('data');
        $muscat = $this->as('accounts')->getJson($this->api(self::PERIOD.'&branch=1'))->assertOk()->json('data');

        $this->assertEquals(650, $this->kpi($all, 'expenses')['value']);
        $this->assertEquals(250, $this->kpi($salalah, 'expenses')['value']);
        $this->assertEquals(0, $this->kpi($muscat, 'expenses')['value']);
    }

    public function test_outstanding_invoices_open_the_invoices_list_on_the_same_records(): void
    {
        $data = $this->as('admin')->getJson($this->api(self::PERIOD.'&client='.$this->client->id))->assertOk()->json('data');

        $this->assertSame(
            ['to' => '/finance', 'query' => ['client' => ['Dashboard Test LLC'], 'status' => ['Unpaid', 'Partially Paid']]],
            $this->kpi($data, 'outstanding')['link'],
        );
        $this->assertSame(['client' => ['Dashboard Test LLC'], 'from' => '2024-01-01', 'to' => '2024-03-31'], $this->kpi($data, 'revenue')['link']['query']);
        // Expenses are not kept per client.
        $this->assertNull($this->kpi($data, 'expenses'));
        $this->assertNull($this->kpi($data, 'profit'));
    }

    public function test_bank_balances_are_the_banking_book_and_unreconciled_items_are_counted(): void
    {
        $data = $this->as('accounts')->getJson($this->api('dashboard/firm/bank-accounts'))->assertOk()->json('data');

        $book = app(BookEntries::class);
        $expected = round($book->accounts()->filter(fn ($a) => $a->active || abs($book->balance($a)) >= 0.0005)->sum(fn ($a) => $book->balance($a)), 3);
        $this->assertEquals($expected, $this->kpi($data, 'total-balance')['value']);
        $this->assertSame('period', $this->kpi($data, 'deposits')['kind']);
        $this->assertArrayHasKey('previous', $this->kpi($data, 'withdrawals'));

        // The demo statement carries differences left to review.
        $open = $this->kpi($data, 'unreconciled-count');
        $this->assertGreaterThan(0, $open['value']);
        $this->assertSame('/banking/transactions', $open['link']['to']);
        $this->assertSame('no', $open['link']['query']['reviewed']);

        // One branch's accounts only, and its money in Financial Overview.
        $branch = $this->as('accounts')->getJson($this->api('dashboard/firm/bank-accounts?period=year&branch=1'))->assertOk()->json('data');
        $this->assertCount(3, $branch['charts'][0]['series'][0]['points']);
        $this->as('accounts')->getJson($this->api('dashboard/firm/financial-overview?period=year&branch=1'))->assertOk();
    }

    public function test_the_firms_money_is_closed_to_those_without_finance_rights(): void
    {
        $this->as('aisha')->getJson($this->api('dashboard/firm/financial-overview'))->assertForbidden();
        $this->as('aisha')->getJson($this->api('dashboard/firm/bank-accounts'))->assertForbidden();

        $listed = collect($this->as('aisha')->getJson($this->api('dashboard/firm'))->assertOk()->json('data'))->keyBy('key');
        $this->assertFalse($listed['financial-overview']['allowed']);
        $this->assertFalse($listed['bank-accounts']['allowed']);
    }

    public function test_without_ai_the_findings_are_shown_as_the_rules_wrote_them(): void
    {
        $findings = [['level' => 'watch', 'text' => 'B.'], ['level' => 'risk', 'text' => 'A.', 'link' => ['to' => '/finance', 'query' => []]]];
        $insights = app(Insights::class)->write('financial-overview', $findings);

        $this->assertSame('rules', $insights['engine']);
        $this->assertSame(['A.', 'B.'], array_column($insights['items'], 'text'));
        $this->assertStringContainsString('fixed rules', $insights['note']);
        $this->assertSame(['engine' => 'rules', 'items' => [], 'note' => null], app(Insights::class)->write('financial-overview', []));
    }

    public function test_ai_rewords_findings_but_keeps_their_level_and_link_and_adds_nothing(): void
    {
        $ai = new class implements AiClient
        {
            public int $calls = 0;

            public bool $down = false;

            public function available(): bool
            {
                return true;
            }

            public function engine(): string
            {
                return 'openai';
            }

            public function json(string $instructions, string $prompt, array $schema, ?UploadedFile $file = null): array
            {
                $this->calls++;
                if ($this->down) {
                    throw new AiUnavailable('down', 503);
                }

                return ['items' => [
                    ['finding' => 1, 'text' => 'Overdue invoices need chasing.'],
                    ['finding' => 7, 'text' => 'An invented matter.'],
                    ['finding' => 1, 'text' => 'The same finding twice.'],
                    ['finding' => 0, 'text' => 'Expenses rose.'],
                ]];
            }
        };
        $this->app->instance(AiClient::class, $ai);
        $link = ['to' => '/finance', 'query' => ['status' => ['Unpaid']]];
        $findings = [['level' => 'attention', 'text' => 'Expenses rose by 30%.'], ['level' => 'risk', 'text' => '3 invoices are past due.', 'link' => $link]];

        $insights = app(Insights::class)->write('financial-overview', $findings);
        $this->assertSame('openai', $insights['engine']);
        $this->assertSame([
            ['level' => 'risk', 'text' => 'Overdue invoices need chasing.', 'link' => $link],
            ['level' => 'attention', 'text' => 'Expenses rose.'],
        ], $insights['items']);

        // Kept for the next load; new findings are asked again.
        app(Insights::class)->write('financial-overview', $findings);
        $this->assertSame(1, $ai->calls);

        $ai->down = true;
        $fallback = app(Insights::class)->write('financial-overview', [$findings[0]]);
        $this->assertSame(2, $ai->calls);
        $this->assertSame('rules', $fallback['engine']);
        $this->assertStringContainsString('could not be reached', $fallback['note']);
    }
}
