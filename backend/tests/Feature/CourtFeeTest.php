<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Court Fee Payments: raised, kept, approved or rejected on the server. */
class CourtFeeTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function raise(string $who, array $changes = []): array
    {
        return $this->as($who)->post($this->api('court-fees'), [
            'branch' => 'Muscat',
            'client' => 'Rahul Menon',
            'opponent' => 'Al Noor Trading LLC',
            'court' => 'Muscat Primary Court',
            'level' => 'First Instance',
            'caseNo' => '125/2026',
            'expenseType' => 'Lawsuit Filing Fees',
            'subcategory' => 'Commercial Case',
            'amount' => 150.5,
            'paymentMethod' => 'Bank Transfer',
            'bank' => 'Bank Muscat',
            'accountNo' => '0123456789',
            'receipt' => UploadedFile::fake()->create('receipt.pdf', 10, 'application/pdf'),
            ...$changes,
        ], ['Accept' => 'application/json'])->assertCreated()->json('data');
    }

    public function test_a_court_payment_is_raised_pending_numbered_and_tied_to_the_client(): void
    {
        $client = DB::table('clients')->insertGetId(['client_no' => 'CL-9001', 'type' => 'Individual', 'name_en' => 'Rahul Menon', 'status' => 'Active']);

        $data = $this->raise('aisha');

        $this->assertSame('CF-2026-00001', $data['expenseNo']);
        $this->assertSame('Pending', $data['status']);
        $this->assertSame($client, $data['clientId']);
        $this->assertSame('Judicial Authority Expenses', $data['category']);
        $this->assertSame('courtFee', $data['kind']);
        $this->assertSame('Aisha Al Kindi', $data['submittedBy']);
        $this->assertSame('2026-10-09', $data['submittedAt']);
        $this->assertSame('receipt.pdf', $data['receipt']);
        $this->as('admin')->get($this->api($data['receiptPath']))->assertOk();

        $this->assertSame('CF-2026-00002', $this->raise('ahmed', ['expenseType' => 'Expert Fees'])['expenseNo']);
    }

    public function test_a_court_payment_needs_its_case_and_a_known_type(): void
    {
        $this->as('aisha')->postJson($this->api('court-fees'), ['branch' => 'Muscat', 'client' => 'X', 'expenseType' => 'Lunch', 'amount' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['caseNo', 'expenseType', 'amount']);
    }

    public function test_the_finance_manager_approves_or_rejects(): void
    {
        $one = $this->raise('aisha')['id'];
        $two = $this->raise('aisha')['id'];

        $this->as('aisha')->postJson($this->api("court-fees/$one/approve"))->assertForbidden();
        $this->as('accounts')->postJson($this->api("court-fees/$one/approve"))->assertForbidden();
        $this->as('admin')->postJson($this->api("court-fees/$one/approve"))->assertOk()
            ->assertJsonPath('data.status', 'Approved')
            ->assertJsonPath('data.financeApprovedBy', 'Mohammed Al Yahyaei')
            ->assertJsonPath('data.approvedAt', '2026-10-09');
        $this->as('admin')->postJson($this->api("court-fees/$one/reject"), ['reason' => 'x'])->assertUnprocessable();

        $this->as('admin')->postJson($this->api("court-fees/$two/reject"))->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->as('admin')->postJson($this->api("court-fees/$two/reject"), ['reason' => 'Billed to the client.'])->assertOk()
            ->assertJsonPath('data.status', 'Rejected')
            ->assertJsonPath('data.rejectionReason', 'Billed to the client.');
    }

    public function test_who_sees_which_court_payments(): void
    {
        $aishas = $this->raise('aisha')['id'];
        $ahmeds = $this->raise('ahmed')['id'];

        $this->assertSame([$aishas], collect($this->as('aisha')->getJson($this->api('court-fees'))->json('data'))->pluck('id')->all());
        $this->as('aisha')->getJson($this->api("court-fees/$ahmeds"))->assertNotFound();
        $this->assertCount(2, $this->as('accounts')->getJson($this->api('court-fees'))->json('data'));
        $this->assertCount(2, $this->as('admin')->getJson($this->api('court-fees'))->json('data'));
        $this->assertCount(0, $this->as('admin')->getJson($this->api('court-fees?kind=litigation'))->json('data'));

        // The execution team files court payments; a user with no court access reads none.
        $execution = User::create(['name' => 'Exec', 'email' => 'exec@sadeed.om', 'password' => 'password', 'role' => Role::Execution])->fresh();
        $this->actingAs($execution, 'sanctum')->getJson($this->api('court-fees'))->assertOk();
        $this->actingAs($execution, 'sanctum')->getJson($this->api('payment-requests'))->assertForbidden();
    }
}
