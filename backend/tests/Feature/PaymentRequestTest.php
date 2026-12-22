<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\FirmBankAccount;
use App\Models\PaymentRequest;
use App\Models\User;
use App\Support\Numbering;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Payment Requests: raised on the server, routed, paid and kept - with who did each step. */
class PaymentRequestTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function raise(string $who, array $changes = []): array
    {
        return $this->as($who)->post($this->api('payment-requests'), [
            'invoiceDate' => '2026-10-05',
            'invoiceNumber' => 'INV-9001',
            'supplier' => 'Omantel',
            'invoiceFile' => UploadedFile::fake()->create('omantel.pdf', 30, 'application/pdf'),
            'lines' => [
                ['typeKey' => 'office', 'path' => ['Internet & Telecommunications', 'Internet'], 'description' => 'Fibre', 'amountBeforeTax' => 100, 'taxAmount' => 5],
                ['typeKey' => 'office', 'path' => ['Stationery & Printing', 'Printing Paper'], 'amountBeforeTax' => 20.5, 'taxAmount' => 1.025],
            ],
            ...$changes,
        ], ['Accept' => 'application/json'])->assertCreated()->json('data');
    }

    private function account(): int
    {
        return FirmBankAccount::where('active', true)->value('id');
    }

    public function test_an_employee_raises_a_request_that_goes_to_the_accountant(): void
    {
        $data = $this->raise('aisha');

        $this->assertSame('accountant', $data['status']);
        $this->assertSame('employee', $data['creatorRole']);
        $this->assertMatchesRegularExpression('/^GIN-2026-\d{3}$/', $data['reference']);
        $this->assertMatchesRegularExpression('#^REQ \d+/2026$#', $data['requestNo']);
        $this->assertSame('Aisha Al Kindi', $data['createdBy']);
        $this->assertSame('Omantel', $data['supplier']);
        $this->assertEqualsWithDelta(126.525, $data['total'], 0.0005);
        $this->assertCount(2, $data['lines']);
        $this->assertSame(['Internet & Telecommunications', 'Internet'], $data['lines'][0]['path']);
        $this->assertSame('Submitted', $data['history'][0]['action']);
        $this->assertSame('2026-10-09', $data['history'][0]['at']);
        $this->assertSame('omantel.pdf', $data['invoiceFile']);

        // Kept on the server: the copy is downloadable, and the next request is numbered on.
        $this->as('admin')->get($this->api($data['invoiceFilePath']))->assertOk();
        $next = $this->raise('ahmed', ['invoiceNumber' => 'INV-9002']);
        $this->assertSame(Numbering::serialOf($data['reference']) + 1, Numbering::serialOf($next['reference']));
    }

    public function test_an_admin_raised_request_skips_the_accountant(): void
    {
        $data = $this->raise('admin');

        $this->assertSame('finance', $data['status']);
        $this->assertTrue($data['skipsAccountant']);
        $this->assertSame('Submitted by Admin - accountant step skipped', $data['history'][0]['action']);
    }

    public function test_a_request_needs_its_invoice_partner_and_classification(): void
    {
        $this->as('aisha')->postJson($this->api('payment-requests'), [
            'invoiceDate' => '2026-10-05', 'invoiceNumber' => 'X1', 'supplier' => 'Omantel',
            'lines' => [['typeKey' => 'office', 'path' => ['Cleaning'], 'amountBeforeTax' => 10]],
        ])->assertUnprocessable()->assertJsonValidationErrors('invoiceFile');

        $this->as('aisha')->postJson($this->api('payment-requests'), [
            'invoiceDate' => '2026-10-05', 'invoiceNumber' => 'X1', 'supplier' => 'Nobody LLC', 'noInvoice' => true,
            'lines' => [['typeKey' => 'office', 'path' => ['Cleaning'], 'amountBeforeTax' => 10]],
        ])->assertUnprocessable()->assertJsonValidationErrors('supplier');

        $this->as('aisha')->postJson($this->api('payment-requests'), [
            'invoiceDate' => '2026-10-05', 'invoiceNumber' => 'X1', 'supplier' => 'Omantel', 'noInvoice' => true,
            'lines' => [['typeKey' => 'other', 'path' => ['Other Expenses', 'Other Expense'], 'amountBeforeTax' => 10]],
        ])->assertUnprocessable()->assertJsonValidationErrors('lines.0.description');

        $data = $this->as('aisha')->postJson($this->api('payment-requests'), [
            'invoiceDate' => '2026-10-05', 'invoiceNumber' => 'X1', 'supplier' => 'Omantel', 'noInvoice' => true,
            'lines' => [['typeKey' => 'office', 'path' => ['Cleaning', 'Cleaning Services'], 'amountBeforeTax' => 10]],
        ])->assertCreated()->json('data');
        $this->assertTrue($data['noInvoice']);
        $this->assertNull($data['invoiceFilePath']);
    }

    public function test_the_full_route_accountant_finance_manager_then_payments(): void
    {
        $id = $this->raise('aisha')['id'];

        // Only the finance manager approves at their step; the accountant's own step is theirs.
        $this->as('aisha')->postJson($this->api("payment-requests/$id/approve"))->assertForbidden();
        $this->as('accounts')->postJson($this->api("payment-requests/$id/approve"))->assertOk()
            ->assertJsonPath('data.status', 'finance')
            ->assertJsonPath('data.history.1.action', 'Approved by Accountant')
            ->assertJsonPath('data.history.1.by', 'Nadia Al Siyabi');
        $this->as('accounts')->postJson($this->api("payment-requests/$id/approve"))->assertForbidden();

        $this->as('admin')->postJson($this->api("payment-requests/$id/approve"))->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.history.2.action', 'Approved for Payment');

        // Paid in two parts; the request number goes once nothing is left to chase.
        $this->as('aisha')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 50, 'method' => 'Cash'])->assertForbidden();
        $this->as('accounts')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 500, 'method' => 'Cash'])
            ->assertUnprocessable()->assertJsonValidationErrors('amount');
        $this->as('accounts')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 50, 'method' => 'Cheque', 'reference' => 'CHQ-1'])
            ->assertOk()
            ->assertJsonPath('data.status', 'partiallyPaid')
            ->assertJsonPath('data.history.3.action', 'Part payment recorded');
        $paid = $this->as('accounts')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 76.525, 'method' => 'Bank Transfer'])
            ->assertOk()->json('data');

        $this->assertSame('paid', $paid['status']);
        $this->assertNull($paid['requestNo']);
        $this->assertSame('Payment recorded in full', $paid['history'][4]['action']);
        $this->assertCount(2, $paid['payments']);
        $this->assertEqualsWithDelta(126.525, $paid['paid'], 0.0005);

        $this->as('accounts')->postJson($this->api("payment-requests/$id/approve"))->assertUnprocessable();
    }

    public function test_less_may_be_approved_with_a_reason_and_payments_stop_there(): void
    {
        // Part IV 13.12: requested 126.525, approved 100, paid 60 + 40.
        $id = $this->raise('aisha')['id'];
        $this->as('accounts')->postJson($this->api("payment-requests/$id/approve"))->assertOk();

        $this->as('admin')->postJson($this->api("payment-requests/$id/approve"), ['approvedAmount' => 100])
            ->assertUnprocessable()->assertJsonValidationErrors(['reason' => 'Give the reason for approving less than was requested.']);
        $this->as('admin')->postJson($this->api("payment-requests/$id/approve"), ['approvedAmount' => 200, 'reason' => 'x'])
            ->assertUnprocessable()->assertJsonValidationErrors('approvedAmount');

        $data = $this->as('admin')->postJson($this->api("payment-requests/$id/approve"), ['approvedAmount' => 100, 'reason' => 'The second night is not covered.'])
            ->assertOk()->json('data');
        $this->assertSame('approved', $data['status']);
        $this->assertEqualsWithDelta(126.525, $data['total'], 0.0005);
        $this->assertEqualsWithDelta(100, $data['approvedAmount'], 0.0005);
        $this->assertEqualsWithDelta(100, $data['remaining'], 0.0005);
        $this->assertSame('The second night is not covered.', $data['approvalNote']);
        $this->assertSame('Approved for Payment: 100.000 of 126.525 OMR', $data['history'][2]['action']);

        // No payment past what was approved.
        $this->as('accounts')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 100.5, 'method' => 'Cash'])
            ->assertUnprocessable()->assertJsonValidationErrors('amount');
        $part = $this->as('accounts')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 60, 'method' => 'Cash'])
            ->assertOk()->json('data');
        $this->assertSame('partiallyPaid', $part['status']);
        $this->assertEqualsWithDelta(40, $part['remaining'], 0.0005);
        $this->as('accounts')->postJson($this->api("payment-requests/$id/payments"), ['date' => '2026-10-09', 'amount' => 40, 'method' => 'Cash'])
            ->assertOk()->assertJsonPath('data.status', 'paid');

        // Financial Requests shows the three apart.
        $row = collect($this->as('admin')->getJson($this->api('financial-requests'))->json('data'))->firstWhere('key', 'invoice-'.$id);
        $this->assertNotNull($row);
        $this->assertEqualsWithDelta(126.525, $row['requestedAmount'], 0.0005);
        $this->assertEqualsWithDelta(100, $row['approvedAmount'], 0.0005);
        $this->assertEqualsWithDelta(100, $row['paidAmount'], 0.0005);
    }

    public function test_the_finance_manager_approves_and_pays_in_one_step(): void
    {
        $id = $this->raise('admin')['id'];
        $account = $this->account();

        // The accountant holds pay but not approve.
        $this->as('accounts')->post($this->api("payment-requests/$id/pay"), ['date' => '2026-10-08', 'accountId' => $account], ['Accept' => 'application/json'])
            ->assertForbidden();

        $data = $this->as('admin')->post($this->api("payment-requests/$id/pay"), [
            'date' => '2026-10-08', 'accountId' => $account, 'reference' => 'TRX-55',
            'document' => UploadedFile::fake()->create('transfer.pdf', 10, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertOk()->json('data');

        $this->assertSame('paid', $data['status']);
        $this->assertNull($data['requestNo']);
        $this->assertSame('Approved for Payment - payment processed', $data['history'][1]['action']);
        $this->assertSame('Transaction TRX-55', $data['history'][1]['reason']);
        $this->assertSame('2026-10-08', $data['history'][1]['at']);
        $this->assertSame('Bank Transfer', $data['payments'][0]['method']);
        $this->assertSame('transfer.pdf', $data['payments'][0]['document']);
        $this->assertEqualsWithDelta(126.525, $data['payments'][0]['amount'], 0.0005);
        $this->as('admin')->get($this->api($data['payments'][0]['documentPath']))->assertOk();
    }

    public function test_a_second_click_on_pay_finds_the_request_already_paid(): void
    {
        $id = $this->raise('admin')['id'];

        // Another click pays the request between this one loading it and
        // writing: the write must see that and add no second payment.
        $raced = false;
        PaymentRequest::retrieved(function (PaymentRequest $one) use ($id, &$raced) {
            if (! $raced && $one->id === $id) {
                $raced = true;
                PaymentRequest::whereKey($id)->toBase()->update(['status' => 'paid']);
            }
        });

        $this->as('admin')->postJson($this->api("payment-requests/$id/pay"), ['date' => '2026-10-08', 'accountId' => $this->account()])
            ->assertUnprocessable();
        $this->assertSame(0, PaymentRequest::findOrFail($id)->payments()->count());
    }

    public function test_return_and_reject_need_a_reason_and_a_returned_request_is_resubmitted(): void
    {
        $id = $this->raise('aisha')['id'];

        $this->as('accounts')->postJson($this->api("payment-requests/$id/return"))->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->as('aisha')->postJson($this->api("payment-requests/$id/return"), ['reason' => 'x'])->assertForbidden();
        $this->as('accounts')->postJson($this->api("payment-requests/$id/return"), ['reason' => 'Wrong branch on the invoice.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'returned')
            ->assertJsonPath('data.history.1.reason', 'Wrong branch on the invoice.');

        $this->as('aisha')->postJson($this->api("payment-requests/$id/resubmit"))->assertOk()
            ->assertJsonPath('data.status', 'accountant')
            ->assertJsonPath('data.history.2.action', 'Resubmitted after correction');

        $this->as('accounts')->postJson($this->api("payment-requests/$id/reject"), ['reason' => 'Duplicate.'])
            ->assertOk()->assertJsonPath('data.status', 'rejected');
        $this->as('accounts')->postJson($this->api("payment-requests/$id/reject"), ['reason' => 'Again.'])->assertUnprocessable();
    }

    public function test_who_sees_which_requests(): void
    {
        $aishas = $this->raise('aisha')['id'];
        $ahmeds = $this->raise('ahmed', ['invoiceNumber' => 'INV-77'])['id'];

        // A lawyer reads their own; accounting and management read the whole firm.
        $own = collect($this->as('aisha')->getJson($this->api('payment-requests'))->assertOk()->json('data'));
        $this->assertContains($aishas, $own->pluck('id'));
        $this->assertNotContains($ahmeds, $own->pluck('id'));
        $this->assertSame(['Aisha Al Kindi'], $own->pluck('createdBy')->unique()->values()->all());
        $this->as('aisha')->getJson($this->api("payment-requests/$ahmeds"))->assertNotFound();
        $this->as('ahmed')->postJson($this->api("payment-requests/$aishas/resubmit"))->assertNotFound();

        $all = PaymentRequest::count();
        $this->assertCount($all, $this->as('accounts')->getJson($this->api('payment-requests'))->json('data'));
        $this->assertCount($all, $this->as('admin')->getJson($this->api('payment-requests'))->json('data'));

        // Search and status filters.
        $found = $this->as('admin')->getJson($this->api('payment-requests?search=INV-77'))->json('data');
        $this->assertSame([$ahmeds], collect($found)->pluck('id')->all());
        $this->assertSame(['accountant'], collect($this->as('admin')->getJson($this->api('payment-requests?status=accountant'))->json('data'))->pluck('status')->unique()->values()->all());
    }

    public function test_without_the_payment_requests_permission_nothing_is_read_or_raised(): void
    {
        $execution = User::create(['name' => 'Exec Team', 'email' => 'exec@sadeed.om', 'password' => 'password', 'role' => Role::Execution])->fresh();

        $this->actingAs($execution, 'sanctum')->getJson($this->api('payment-requests'))->assertForbidden();
        $this->actingAs($execution, 'sanctum')->postJson($this->api('payment-requests'), [])->assertForbidden();
    }

    public function test_the_demo_requests_are_seeded_at_every_stage(): void
    {
        $statuses = PaymentRequest::pluck('status')->unique()->sort()->values()->all();

        $this->assertSame(['accountant', 'approved', 'finance', 'paid', 'rejected', 'returned'], $statuses);
        $this->assertNull(PaymentRequest::where('status', 'paid')->value('request_no'));
    }

    public function test_a_possible_duplicate_invoice_is_flagged_for_review_not_refused(): void
    {
        $first = $this->raise('aisha');
        $this->assertSame([], $first['possibleDuplicates']);

        $second = $this->raise('ahmed', ['invoiceNumber' => 'inv 9001']);
        $this->assertCount(1, $second['possibleDuplicates']);
        $this->assertSame('Same invoice number from the same supplier', $second['possibleDuplicates'][0]['why']);
        $this->assertSame($first['id'], $second['possibleDuplicates'][0]['id']);

        $third = $this->raise('admin', ['invoiceNumber' => 'INV-7777', 'supplier' => 'Ooredoo']);
        $this->assertSame([], $third['possibleDuplicates']);
    }

    public function test_vat_recoverability_is_decided_by_the_approver_not_the_requester(): void
    {
        // Sent by the requester, it is not taken.
        $data = $this->raise('aisha', ['vatRecoverable' => true]);
        $this->assertNull($data['vatRecoverable']);
        $this->assertNull($data['vatDecidedBy']);

        $this->as('accounts')->postJson($this->api("payment-requests/{$data['id']}/approve"), ['vatRecoverable' => false])->assertOk()
            ->assertJsonPath('data.status', 'finance')
            ->assertJsonPath('data.vatRecoverable', false)
            ->assertJsonPath('data.vatDecidedBy', 'Nadia Al Siyabi');

        // The finance manager may change the answer when approving; otherwise it stands.
        $this->as('admin')->postJson($this->api("payment-requests/{$data['id']}/approve"))->assertOk()
            ->assertJsonPath('data.vatRecoverable', false);
    }
}
