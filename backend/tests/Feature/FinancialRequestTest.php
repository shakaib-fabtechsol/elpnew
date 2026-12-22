<?php

namespace Tests\Feature;

use App\Enums\RequestStatus;
use App\Http\Controllers\Api\FinancialRequestController;
use App\Models\AssistanceRequest;
use App\Models\Bonus;
use App\Models\CourtFee;
use App\Models\EntitlementRequest;
use App\Models\Loan;
use App\Models\PaymentRequest;
use App\Models\SalaryAdvance;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Finance > Financial Requests: every money request in one list, with its four figures. */
class FinancialRequestTest extends ApiTestCase
{
    private const MODELS = [SalaryAdvance::class, Loan::class, AssistanceRequest::class, EntitlementRequest::class, Bonus::class];

    /** Every request of every kind that is not withdrawn, counted straight from the tables. */
    private function expected(?int $employeeId = null): array
    {
        $counts = ['administration' => 0, 'accounting' => 0, 'approved' => 0, 'rejected' => 0];
        $amounts = $counts;
        foreach (self::MODELS as $model) {
            $model::query()
                ->when($employeeId, fn ($q) => $q->where('employee_id', $employeeId))
                ->where('status', '!=', RequestStatus::Cancelled->value)
                ->with($model === Loan::class ? ['payments'] : [])
                ->get()
                ->each(function ($record) use (&$counts, &$amounts): void {
                    $stage = match ($record->status) {
                        RequestStatus::Approved => 'accounting',
                        RequestStatus::Paid => 'approved',
                        RequestStatus::Rejected => 'rejected',
                        default => 'administration',
                    };
                    $counts[$stage]++;
                    $amounts[$stage] += in_array($stage, ['accounting', 'approved'], true) ? $record->grantedAmount() : $record->requestedAmount();
                });
        }

        // Payment requests to business partners and court payments, by whoever raised them.
        $userId = $employeeId ? User::where('employee_id', $employeeId)->value('id') : null;
        PaymentRequest::query()
            ->when($employeeId, fn ($q) => $q->where('created_by', $userId))
            ->where('status', '!=', 'draft')
            ->with(['lines', 'payments'])
            ->get()
            ->each(function (PaymentRequest $one) use (&$counts, &$amounts): void {
                $stage = match ($one->status) {
                    'approved', 'partiallyPaid' => 'accounting',
                    'paid' => 'approved',
                    'rejected' => 'rejected',
                    default => 'administration',
                };
                $counts[$stage]++;
                $amounts[$stage] += $one->total();
            });
        CourtFee::query()
            ->when($employeeId, fn ($q) => $q->where('submitted_by', $userId))
            ->get()
            ->each(function (CourtFee $fee) use (&$counts, &$amounts): void {
                $stage = match ($fee->status) {
                    'Approved' => 'approved',
                    'Rejected' => 'rejected',
                    default => 'administration',
                };
                $counts[$stage]++;
                $amounts[$stage] += (float) $fee->amount;
            });

        return [$counts, $amounts];
    }

    public function test_lists_every_kind_with_the_stage_totals(): void
    {
        [$counts, $amounts] = $this->expected();

        $response = $this->as('admin')->getJson($this->api('financial-requests'))->assertOk();

        $this->assertCount(array_sum($counts), $response->json('data'));
        foreach ($counts as $stage => $count) {
            $this->assertSame($count, $response->json("totals.$stage.count"), $stage);
            $this->assertEqualsWithDelta($amounts[$stage], $response->json("totals.$stage.amount"), 0.001, $stage);
        }

        $sources = collect($response->json('data'))->pluck('source')->unique()->sort()->values()->all();
        $this->assertSame(['advance', 'assistance', 'bonus', 'entitlement', 'invoice', 'loan'], $sources);
    }

    public function test_a_row_reads_the_request_and_who_decided_it(): void
    {
        $row = collect($this->as('admin')->getJson($this->api('financial-requests'))->json('data'))
            ->firstWhere('number', 'SA-2026-00013');

        $this->assertSame('Salary Advance', $row['typeLabel']);
        $this->assertSame('accounting', $row['stage']);
        $this->assertSame('Aisha Al Kindi', $row['employee']['name']);
        $this->assertSame('2026-10-02', $row['requestDate']);
        $this->assertEquals(400, $row['requestedAmount']);
        $this->assertEquals(300, $row['approvedAmount']);
        $this->assertSame('2026-10-04', $row['approvedAt']);
        $this->assertNotNull($row['approvedBy']);
        $this->assertNull($row['disbursement']);

        $paid = collect($this->as('admin')->getJson($this->api('financial-requests'))->json('data'))
            ->firstWhere('number', 'SA-2026-00015');
        $this->assertSame('approved', $paid['stage']);
        $this->assertSame('2026-08-16', $paid['disbursement']['date']);
        $this->assertSame('TRX-2026-00412', $paid['disbursement']['reference']);
    }

    public function test_filters_by_stage_and_search_without_changing_the_figures(): void
    {
        $all = $this->as('admin')->getJson($this->api('financial-requests'))->json('totals');

        $pending = $this->as('admin')->getJson($this->api('financial-requests?stage=administration'))
            ->assertOk()
            ->assertJsonPath('totals', $all);
        $this->assertSame(['administration'], collect($pending->json('data'))->pluck('stage')->unique()->values()->all());

        $processed = $this->as('admin')->getJson($this->api('financial-requests?stage=processed'))->json('data');
        $this->assertCount($all['approved']['count'] + $all['rejected']['count'], $processed);

        $found = $this->as('admin')->getJson($this->api('financial-requests?search=SA-2026-00012'))->json('data');
        $this->assertSame(['SA-2026-00012'], collect($found)->pluck('number')->all());
    }

    public function test_withdrawn_requests_are_not_listed(): void
    {
        $advance = SalaryAdvance::where('request_no', 'SA-2026-00012')->firstOrFail();
        $advance->update(['status' => RequestStatus::Cancelled]);

        $numbers = collect($this->as('admin')->getJson($this->api('financial-requests'))->json('data'))->pluck('number');
        $this->assertNotContains('SA-2026-00012', $numbers);
    }

    public function test_an_employee_sees_only_their_own_requests(): void
    {
        $response = $this->as('aisha')->getJson($this->api('financial-requests'))->assertOk();
        $aisha = $response->json('data.0.employee.id');

        $this->assertNotEmpty($response->json('data'));
        $this->assertSame([$aisha], collect($response->json('data'))->pluck('employee.id')->unique()->values()->all());

        [$counts] = $this->expected($aisha);
        foreach ($counts as $stage => $count) {
            $this->assertSame($count, $response->json("totals.$stage.count"), $stage);
        }
    }

    public function test_accounting_sees_the_whole_firm(): void
    {
        $admin = $this->as('admin')->getJson($this->api('financial-requests'))->json('data');
        $accounts = $this->as('accounts')->getJson($this->api('financial-requests'))->assertOk()->json('data');

        $this->assertCount(count($admin), $accounts);
    }

    public function test_payment_requests_are_listed_at_their_stage(): void
    {
        $rows = collect($this->as('admin')->getJson($this->api('financial-requests'))->json('data'))->where('source', 'invoice');

        $paid = PaymentRequest::with('lines')->where('status', 'paid')->firstOrFail();
        $row = $rows->firstWhere('recordId', $paid->id);
        $this->assertSame('approved', $row['stage']);
        $this->assertSame('Payment Request', $row['typeLabel']);
        $this->assertSame($paid->reference, $row['number']);
        $this->assertSame($paid->supplier_name, $row['beneficiary']);
        $this->assertEqualsWithDelta($paid->total(), $row['approvedAmount'], 0.001);
        $this->assertSame('Bank Transfer', $row['disbursement']['method']);
        $this->assertSame('/expenses', $row['link']);
        $returned = $rows->firstWhere('status', 'returned');
        $this->assertSame('/expense-requests?request='.$returned['recordId'], $returned['link']);

        $this->assertSame('accounting', $rows->firstWhere('status', 'approved')['stage']);
        $this->assertSame('administration', $rows->firstWhere('status', 'returned')['stage']);
        $this->assertSame('rejected', $rows->firstWhere('status', 'rejected')['stage']);
        // Raised by an admin, it is read on Pending Disbursements.
        $byAdmin = PaymentRequest::where('creator_role', 'admin')->value('id');
        $this->assertSame('/partner-disbursements?request='.$byAdmin, $rows->firstWhere('recordId', $byAdmin)['link']);
    }

    public function test_court_payments_fill_the_court_expenses_card(): void
    {
        Storage::fake('local');
        $raise = fn (string $type, string $who = 'aisha') => $this->as($who)->post($this->api('court-fees'), [
            'branch' => 'Muscat', 'client' => 'Rahul Menon', 'opponent' => 'Al Noor Trading LLC', 'court' => 'Muscat Primary Court',
            'level' => 'Appeal', 'caseNo' => '125/2026', 'expenseType' => $type, 'amount' => 100, 'bank' => 'Bank Muscat', 'accountNo' => '0123',
            'receipt' => UploadedFile::fake()->create('r.pdf', 5, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');

        $filing = $raise('Lawsuit Filing Fees');
        $raise('Expert Fees');
        $raise('Translation Expenses', 'ahmed');
        $this->as('admin')->postJson($this->api("court-fees/$filing/approve"))->assertOk();

        $response = $this->as('admin')->getJson($this->api('financial-requests'))->assertOk();
        $this->assertSame(3, $response->json('totals.court.count'));
        $this->assertSame(1, $response->json('totals.court.courtFee.count'));
        $this->assertSame(2, $response->json('totals.court.litigation.count'));
        $this->assertEqualsWithDelta(200, $response->json('totals.court.litigation.amount'), 0.001);

        $row = collect($response->json('data'))->firstWhere('key', 'court-'.$filing);
        $this->assertSame('approved', $row['stage']);
        $this->assertSame('Court Fee', $row['typeLabel']);
        $this->assertSame('Muscat Primary Court', $row['beneficiary']);
        $this->assertSame(['kind' => 'courtFee', 'level' => 'Appeal', 'fileNo' => '125/2026', 'client' => 'Rahul Menon', 'clientId' => null, 'opponent' => 'Al Noor Trading LLC'], $row['court']);
        $this->assertSame('Bank Muscat', $row['disbursement']['bank']);
        $this->assertSame('2026-10-09', $row['disbursement']['date']);
        $this->assertSame('/court-fee-payments/'.$filing, $row['link']);

        $litigation = $this->as('admin')->getJson($this->api('financial-requests?court=litigation'))->json('data');
        $this->assertSame(['litigation'], collect($litigation)->pluck('type')->unique()->values()->all());

        // A lawyer counts only their own court payments.
        $this->assertSame(2, $this->as('aisha')->getJson($this->api('financial-requests'))->json('totals.court.count'));
    }

    public function test_each_row_names_its_payee_and_the_names_are_listed_by_type(): void
    {
        $response = $this->as('admin')->getJson($this->api('financial-requests'))->assertOk();
        $rows = collect($response->json('data'));
        $payees = $response->json('payees');

        $this->assertSame(FinancialRequestController::PAYEE_TYPES, array_keys($payees));
        // Employees' own requests pay an individual; court payments a government entity.
        $advance = $rows->firstWhere('source', 'advance');
        $this->assertSame(['type' => 'Individuals', 'name' => $advance['beneficiary']], $advance['payee']);
        $rows->where('source', 'court')->each(fn (array $row) => $this->assertSame('Government Entities', $row['payee']['type']));
        // A payment request's payee is its business partner, typed from the partner's record.
        $invoice = $rows->firstWhere('source', 'invoice');
        $supplier = PaymentRequest::with('supplier')->findOrFail($invoice['recordId'])->supplier;
        $this->assertSame(FinancialRequestController::payeeTypeOf($supplier), $invoice['payee']['type']);
        // Every payee on the list can be picked by name under its type.
        $rows->each(fn (array $row) => $row['payee']['name'] === '' || $this->assertContains($row['payee']['name'], $payees[$row['payee']['type']]));
        $this->assertContains(\App\Models\Employee::where('status', 'Active')->value('name'), $payees['Individuals']);
    }

    public function test_a_partner_is_typed_by_its_class_alone(): void
    {
        $type = fn (array $attributes) => FinancialRequestController::payeeTypeOf(new Supplier($attributes));

        $this->assertSame('Government Entities', $type(['partner_type' => Supplier::GOVERNMENT]));
        $this->assertSame('Other Entities', $type(['partner_type' => Supplier::CSR]));
        // The class decides, never the business activity.
        $this->assertSame('Suppliers', $type(['partner_type' => Supplier::SUPPLIER, 'category' => 'IT & Technology']));
        $this->assertSame('Service Providers', $type(['partner_type' => Supplier::SERVICE_PROVIDER, 'category' => 'Office Supplies']));
        $this->assertSame('Service Providers', $type(['partner_type' => Supplier::SERVICE_PROVIDER, 'category' => 'Government']));
        $this->assertSame('Other Entities', FinancialRequestController::payeeTypeOf(null));
    }

    public function test_each_stage_carries_its_date_and_time(): void
    {
        // Part IV 11.2: who, when (to the minute) and how long each stage took.
        $id = $this->as('aisha')->postJson($this->api('salary-advances'), ['amount' => 300, 'deductMonth' => 'December', 'deductYear' => 2026])->assertCreated()->json('data.id');
        $this->travel(3)->hours();
        $this->as('admin')->postJson($this->api("salary-advances/$id/decision"), ['decision' => 'full'])->assertOk();
        $this->travel(1)->days();
        $this->as('accounts')->postJson($this->api("salary-advances/$id/payment"), [
            'paymentMethod' => 'Bank Transfer', 'paymentDate' => '2026-10-10', 'bankAccount' => 'Bank Muscat', 'paymentReference' => 'TRX-9',
        ])->assertOk();

        $row = collect($this->as('admin')->getJson($this->api('financial-requests'))->json('data'))
            ->first(fn ($one) => $one['source'] === 'advance' && $one['recordId'] === $id);
        $times = array_map(fn ($at) => \Carbon\CarbonImmutable::parse($at), $row['times']);

        $this->assertSame(180, (int) $times['submitted']->diffInMinutes($times['decided']));
        $this->assertSame(24 * 60, (int) $times['decided']->diffInMinutes($times['paid']));
    }

    public function test_needs_a_signed_in_user(): void
    {
        $this->getJson($this->api('financial-requests'))->assertUnauthorized();
    }
}
