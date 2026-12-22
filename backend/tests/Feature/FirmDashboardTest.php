<?php

namespace Tests\Feature;

use App\Enums\RequestStatus;
use App\Models\Client;
use App\Models\Employee;
use App\Models\EmployeePermission;
use App\Models\EntitlementRequest;
use App\Models\Payroll;
use App\Models\PayrollLine;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Models\User;
use Illuminate\Support\Once;
use Illuminate\Testing\TestResponse;

/**
 * Part III 10: the Firm Dashboard's Clients, Human Resources, Business
 * Partners and Documents categories - their shape, figures matching the
 * records, the period before, the branch filter and who may see what.
 * Every figure is read before and after a record is added, so the demo
 * data does not decide the numbers.
 */
class FirmDashboardTest extends ApiTestCase
{
    private function category(string $key, array $query = [], string $who = 'admin'): TestResponse
    {
        return $this->as($who)->getJson($this->api('dashboard/firm/'.$key.($query ? '?'.http_build_query($query) : '')));
    }

    private function kpi(TestResponse $response, string $key): ?array
    {
        return collect($response->json('data.kpis'))->firstWhere('key', $key);
    }

    private function client(string $registered, array $columns = []): Client
    {
        static $n = 0;
        $n++;

        return Client::create([
            'client_no' => 'CL-D'.$n, 'type' => 'Company', 'name_en' => 'Dashboard Client '.$n, 'status' => 'Active',
            'registration_date' => $registered, 'contract_type' => 'Standing Agreement',
            'poa_status' => 'Available', 'poa_no' => 'POA-D'.$n, 'poa_expiry' => '2027-12-31',
            ...$columns,
        ]);
    }

    private function payroll(string $month, float $gross, int $employeeId = 2, string $status = Payroll::APPROVED): void
    {
        $payroll = Payroll::create(['month' => $month, 'status' => $status]);
        $employee = Employee::find($employeeId);
        PayrollLine::create([
            'payroll_id' => $payroll->id, 'employee_id' => $employee->id, 'name' => $employee->name,
            'department' => $employee->department, 'branch' => $employee->branch,
            'days_in_month' => 30, 'days_worked' => 30, 'gross' => $gross, 'net' => $gross,
        ]);
    }

    public function test_each_category_answers_in_the_shared_shape(): void
    {
        $this->as('admin')->getJson($this->api('dashboard/firm'))->assertOk()
            ->assertJsonFragment(['key' => 'clients', 'allowed' => true])
            ->assertJsonFragment(['key' => 'human-resources', 'allowed' => true])
            ->assertJsonFragment(['key' => 'business-partners', 'allowed' => true])
            ->assertJsonFragment(['key' => 'documents', 'allowed' => true]);

        foreach (['clients', 'human-resources', 'business-partners', 'documents'] as $key) {
            $response = $this->category($key)->assertOk()->assertJsonStructure(['data' => [
                'category', 'title', 'filters', 'applied', 'kpis' => [['key', 'label', 'value', 'format', 'kind']], 'charts' => [['key', 'title', 'type', 'series']], 'tables' => [['key', 'title', 'columns', 'rows']], 'insights',
            ]]);
            foreach ($response->json('data.kpis') as $kpi) {
                $this->assertContains($kpi['kind'], ['balance', 'period']);
                $this->assertArrayHasKey('previous', $kpi);
                if (isset($kpi['link'])) {
                    $this->assertStringStartsWith('/', $kpi['link']['to']);
                }
            }
        }
    }

    public function test_clients_count_new_clients_against_the_period_before_and_what_they_owe(): void
    {
        $before = $this->category('clients');
        $new = $this->client('2026-10-02');
        $this->client('2026-08-15');
        $this->client('2026-05-01', ['status' => 'Inactive']);
        $new->invoices()->create(['invoice_no' => 'INV-D1', 'description' => 'Fees', 'invoice_date' => '2026-06-01', 'due_date' => '2026-07-01', 'amount' => 800, 'paid_amount' => 300]);
        $new->invoices()->create(['invoice_no' => 'INV-D2', 'description' => 'Fees', 'invoice_date' => '2026-06-01', 'due_date' => '2026-07-01', 'amount' => 100, 'paid_amount' => 100]);
        $after = $this->category('clients')->assertOk();

        // Quarter: Oct-Dec 2026 against Jul-Sep 2026.
        $this->assertSame($this->kpi($before, 'new')['value'] + 1, $this->kpi($after, 'new')['value']);
        $this->assertSame($this->kpi($before, 'new')['previous'] + 1, $this->kpi($after, 'new')['previous']);
        $this->assertSame($this->kpi($before, 'active')['value'] + 2, $this->kpi($after, 'active')['value']);
        $this->assertSame($this->kpi($before, 'inactive')['value'] + 1, $this->kpi($after, 'inactive')['value']);
        $this->assertEqualsWithDelta($this->kpi($before, 'outstanding')['value'] + 500, $this->kpi($after, 'outstanding')['value'], 0.001);
        $this->assertEquals(['to' => '/clients', 'query' => ['status' => 'all', 'from' => '2026-10-01', 'to' => '2026-12-31']], $this->kpi($after, 'new')['link']);

        // One client chosen: its figures only.
        $one = $this->category('clients', ['client' => $new->id])->assertOk();
        $this->assertSame(1, $this->kpi($one, 'active')['value']);
        $this->assertEqualsWithDelta(500, $this->kpi($one, 'outstanding')['value'], 0.001);
        $this->assertSame($new->name_en, $one->json('data.tables.0.rows.0.client'));
        $this->assertNotEmpty(collect($one->json('data.insights.items'))->filter(fn ($f) => str_contains($f['text'], 'overdue')));
    }

    public function test_clients_with_an_expired_contract_or_power_of_attorney_are_brought_up(): void
    {
        $before = $this->kpi($this->category('clients'), 'poa')['value'];
        $this->client('2026-01-01', ['poa_expiry' => '2026-09-01']);
        $after = $this->category('clients');

        $this->assertSame($before + 1, $this->kpi($after, 'poa')['value']);
        $this->assertNotEmpty(collect($after->json('data.insights.items'))->filter(fn ($f) => str_contains($f['text'], 'expired power of attorney')));
    }

    public function test_invoice_money_stays_with_those_who_see_the_firms_finances(): void
    {
        $lawyer = $this->category('clients', [], 'aisha')->assertOk();
        $this->assertNotNull($this->kpi($lawyer, 'active'));
        $this->assertNull($this->kpi($lawyer, 'outstanding'));

        $this->assertNotNull($this->kpi($this->category('clients', [], 'accounts'), 'outstanding'));
    }

    public function test_human_resources_counts_people_and_narrows_to_a_branch(): void
    {
        $all = $this->category('human-resources')->assertOk();
        $this->assertSame(Employee::where('status', 'Active')->count(), $this->kpi($all, 'employees')['value']);

        $muscat = $this->category('human-resources', ['branch' => 1])->assertOk();
        $this->assertSame(Employee::where('status', 'Active')->where('branch', 'Muscat')->count(), $this->kpi($muscat, 'employees')['value']);
        $this->assertSame(['branch' => 1, 'status' => 'Active'], $this->kpi($muscat, 'employees')['link']['query']);

        $department = $this->category('human-resources', ['department' => 'Administrative'])->assertOk();
        $this->assertSame(Employee::where('status', 'Active')->where('department', 'Administrative')->count(), $this->kpi($department, 'employees')['value']);
        $this->assertSame(0, $this->kpi($department, 'lawyers')['value']);
    }

    public function test_payroll_cost_is_compared_with_the_period_before_and_an_unusual_change_brought_up(): void
    {
        $this->payroll('2026-07', 1000);
        $this->payroll('2026-10', 1500);
        // A draft is not a cost yet.
        $this->payroll('2026-11', 9999, 2, Payroll::DRAFT);

        $response = $this->category('human-resources', [], 'accounts')->assertOk();
        $cost = $this->kpi($response, 'payrollCost');
        $this->assertSame('period', $cost['kind']);
        $this->assertEqualsWithDelta(1500, $cost['value'], 0.001);
        $this->assertEqualsWithDelta(1000, $cost['previous'], 0.001);
        $this->assertNotEmpty(collect($response->json('data.insights.items'))->filter(fn ($f) => str_contains($f['text'], 'payroll cost rose 50%')));

        // In another branch, nobody on those payrolls.
        $this->assertEqualsWithDelta(0, $this->kpi($this->category('human-resources', ['branch' => 2], 'accounts'), 'payrollCost')['value'], 0.001);
    }

    public function test_payroll_intelligence_findings_are_brought_up_and_link_to_the_payroll(): void
    {
        Employee::query()->where('nationality', 'Omani')->where('status', 'Active')->firstOrFail()->update(['social_protection' => false]);

        $response = $this->category('human-resources', [], 'accounts')->assertOk();
        $item = collect($response->json('data.insights.items'))->first(fn ($f) => str_starts_with($f['text'], 'Payroll Intelligence:'));
        $this->assertNotNull($item);
        $this->assertStringContainsString('social protection', $item['text']);
        $this->assertStringContainsString('/payroll', json_encode($item['link']));
    }

    public function test_payroll_figures_stay_with_those_allowed_to_see_payroll(): void
    {
        $this->payroll('2026-10', 1500);

        // A lawyer has no HR access at all.
        $this->category('human-resources', [], 'aisha')->assertForbidden();

        // HR access without payroll: the category, but no payroll in it.
        $aisha = User::where('email', 'aisha@sadeed.om')->first();
        EmployeePermission::create(['employee_id' => $aisha->employee_id, 'template' => 'staff', 'grants' => ['employees.view'], 'scope' => 'all', 'departments' => []]);
        $response = $this->category('human-resources', [], 'aisha')->assertOk();
        $this->assertNotNull($this->kpi($response, 'employees'));
        $this->assertNull($this->kpi($response, 'payrollCost'));
        $this->assertNull(collect($response->json('data.charts'))->firstWhere('key', 'payrollByMonth'));
    }

    public function test_pending_requests_are_listed_oldest_first_and_long_waits_brought_up(): void
    {
        $before = $this->kpi($this->category('human-resources'), 'pendingRequests')['value'];
        EntitlementRequest::create(['kind' => 'transport', 'employee_id' => 2, 'request_date' => '2026-08-01', 'amount' => 20, 'status' => RequestStatus::Pending]);
        $response = $this->category('human-resources')->assertOk();

        $this->assertSame($before + 1, $this->kpi($response, 'pendingRequests')['value']);
        $waits = array_column($response->json('data.tables.0.rows'), 'waiting');
        $this->assertSame($waits, collect($waits)->sortDesc()->values()->all());
        $this->assertContains(69, $waits);
        $this->assertNotEmpty(collect($response->json('data.insights.items'))->filter(fn ($f) => str_contains($f['text'], 'pending for more than 7 days')));
    }

    public function test_business_partner_payments_are_counted_in_their_period(): void
    {
        $partner = Supplier::create(['partner_type' => Supplier::SERVICE_PROVIDER, 'name' => 'Dashboard Clinic', 'category' => 'Medical', 'status' => 'Active']);
        $before = $this->category('business-partners')->assertOk();
        $claim = fn (string $date, string $status, float $amount) => EntitlementRequest::create([
            'kind' => 'medical', 'employee_id' => 2, 'supplier_id' => $partner->id, 'request_date' => $date, 'amount' => $amount,
            'status' => $status, 'payment_date' => $status === 'Paid' ? $date : null,
        ]);
        $claim('2026-10-05', 'Paid', 200);
        $claim('2026-08-05', 'Paid', 50);
        $claim('2026-07-01', 'Approved', 80);
        $after = $this->category('business-partners')->assertOk();

        $this->assertEqualsWithDelta($this->kpi($before, 'payments')['value'] + 200, $this->kpi($after, 'payments')['value'], 0.001);
        $this->assertEqualsWithDelta($this->kpi($before, 'payments')['previous'] + 50, $this->kpi($after, 'payments')['previous'], 0.001);
        $this->assertEqualsWithDelta($this->kpi($before, 'pendingAmount')['value'] + 80, $this->kpi($after, 'pendingAmount')['value'], 0.001);
        $this->assertSame($this->kpi($before, 'active')['value'], $this->kpi($after, 'active')['value']);
        $this->assertContains('Dashboard Clinic', array_column($after->json('data.tables.0.rows'), 'partner'));
        $this->assertNotEmpty(collect($after->json('data.insights.items'))->filter(fn ($f) => str_contains($f['text'], 'pending for more than 30 days')));

        $classes = collect($after->json('data.charts.0.series.0.points'))->keyBy('label');
        $this->assertSame(Supplier::where('status', 'Active')->where('partner_type', Supplier::SERVICE_PROVIDER)->count(), $classes[Supplier::SERVICE_PROVIDER]['value']);
        $this->assertSame(['status' => 'Active', 'type' => [Supplier::SERVICE_PROVIDER]], $classes[Supplier::SERVICE_PROVIDER]['link']['query']);

        // Business partners are finance's register: not a lawyer's.
        $this->category('business-partners', [], 'aisha')->assertForbidden();
    }

    public function test_documents_count_current_versions_only_by_owner(): void
    {
        $before = $this->category('documents')->assertOk();
        $client = $this->client('2026-01-01', ['type' => 'Individual']);
        $old = $client->documents()->create(['type' => 'Identity Card', 'file_name' => 'id.pdf', 'file_path' => 'x', 'expiry' => '2026-09-01', 'uploaded_at' => now()->subMonth()]);
        $new = $client->documents()->create(['type' => 'Identity Card', 'file_name' => 'id2.pdf', 'file_path' => 'x', 'expiry' => '2026-10-20', 'uploaded_at' => now()]);
        $old->replaceWith($new);
        $partner = Supplier::create(['partner_type' => Supplier::SUPPLIER, 'name' => 'Dashboard Supplies', 'category' => 'Office Supplies', 'status' => 'Active']);
        SupplierDocument::create(['supplier_id' => $partner->id, 'type' => 'VAT Certificate', 'file_name' => 'v.pdf', 'file_path' => 'x', 'expiry' => '2026-09-30', 'uploaded_at' => now()]);
        $after = $this->category('documents')->assertOk();

        $delta = fn (string $key) => $this->kpi($after, $key)['value'] - $this->kpi($before, $key)['value'];
        // The client: its ID expiring soon (the replaced copy does not count), Power of Attorney, Contract and Bank Letter missing.
        // The partner: an expired VAT certificate, its Commercial Registration missing.
        $this->assertSame(1, $delta('expiring'));
        $this->assertSame(1, $delta('expired'));
        $this->assertSame(4, $delta('missing'));
        $this->assertContains($client->name_en, array_column($after->json('data.tables.0.rows'), 'name'));

        $owners = collect($after->json('data.charts.0.series'))->keyBy('name');
        $this->assertSame(['status' => 'Active', 'documents' => ['expired']], collect($owners['Expired']['points'])->firstWhere('label', 'Business Partners')['link']['query']);
    }

    public function test_employee_papers_follow_the_branch_and_the_firms_warning_window(): void
    {
        $count = fn (array $query) => collect($this->category('documents', $query)->json('data.charts.0.series'))
            ->mapWithKeys(fn ($s) => [$s['name'] => collect($s['points'])->firstWhere('label', 'Employees')['value']]);
        $muscat = $count(['branch' => 1]);
        $salalah = $count(['branch' => 2]);

        // Ahmed (Salalah): a passport running out in 80 days.
        Employee::find(3)->update(['passport_number' => 'P123', 'passport_expiry' => now()->addDays(80)->format('Y-m-d')]);
        Employee::find(3)->documents()->create(['type' => 'Passport', 'file_name' => 'p.pdf', 'file_path' => 'x', 'expiry' => now()->addDays(80)->format('Y-m-d'), 'uploaded_at' => now()]);

        // Outside the firm's default month of warning...
        $this->assertSame($salalah['Expiring Soon'], $count(['branch' => 2])['Expiring Soon']);

        // ...inside it once the firm warns three months ahead (Firm Profile > Settings, Part II 14).
        $this->as('admin')->putJson($this->api('firm/settings'), ['expiryReminderDays' => 90])->assertOk();
        Once::flush();
        $this->assertSame($salalah['Expiring Soon'] + 1, $count(['branch' => 2])['Expiring Soon']);
        $this->assertSame($muscat['Expiring Soon'], $count(['branch' => 1])['Expiring Soon']);
    }

    public function test_documents_show_only_the_papers_a_user_may_see(): void
    {
        // A lawyer sees clients' papers, not employees', partners' or the firm's.
        $owners = collect($this->category('documents', [], 'aisha')->assertOk()->json('data.charts.0.series.0.points'))->pluck('label')->all();
        $this->assertSame(['Clients'], $owners);
    }
}
