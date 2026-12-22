<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\DirectExpense;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Direct expenses (Add Expense, Expense Reports): recorded, kept and read on the server. */
class DirectExpenseTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function record(string $who, array $changes = []): array
    {
        return $this->as($who)->post($this->api('direct-expenses'), [
            'typeKey' => 'office',
            'path' => ['Cleaning', 'Cleaning Services'],
            'branch' => 'Muscat',
            'date' => '2026-10-08',
            'amount' => 42.125,
            'description' => 'Deep clean after the move',
            'receipt' => UploadedFile::fake()->create('receipt.pdf', 10, 'application/pdf'),
            ...$changes,
        ], ['Accept' => 'application/json'])->assertCreated()->json('data');
    }

    public function test_the_demo_data_seeds_a_few_direct_expenses(): void
    {
        $this->assertSame(5, DirectExpense::count());
        $this->assertSame(['EXP-2026-00001', 'EXP-2026-00002', 'EXP-2026-00003', 'EXP-2026-00004', 'EXP-2026-00005'], DirectExpense::orderBy('id')->pluck('expense_no')->all());
    }

    public function test_an_expense_is_recorded_numbered_with_its_receipt_and_who_recorded_it(): void
    {
        $data = $this->record('aisha');

        $this->assertSame('EXP-2026-00006', $data['expenseNo']);
        $this->assertSame('office', $data['typeKey']);
        $this->assertSame(['Cleaning', 'Cleaning Services'], $data['path']);
        $this->assertSame('2026-10-08', $data['date']);
        $this->assertEquals(42.125, $data['amount']);
        $this->assertSame('Aisha Al Kindi', $data['createdBy']);
        $this->assertSame('2026-10-09 10:00', $data['createdAt']);
        $this->assertSame('receipt.pdf', $data['receipt']);
        Storage::disk('local')->assertExists(DirectExpense::find($data['id'])->receipt_path);

        $this->as('aisha')->get($this->api($data['receiptPath']))->assertOk()->assertDownload('receipt.pdf');
        $this->as('aisha')->getJson($this->api('direct-expenses/'.$data['id']))->assertOk()->assertJsonPath('data.expenseNo', 'EXP-2026-00006');

        // Without a receipt, and numbered on the year it was spent in.
        $earlier = $this->record('aisha', ['date' => '2025-12-30', 'receipt' => null]);
        $this->assertSame('EXP-2025-00001', $earlier['expenseNo']);
        $this->assertNull($earlier['receiptPath']);
        $this->as('aisha')->get($this->api('direct-expenses/'.$earlier['id'].'/receipt'))->assertNotFound();
    }

    public function test_a_number_is_never_given_twice_even_after_a_deletion(): void
    {
        $one = $this->record('accounts');
        $this->as('admin')->deleteJson($this->api('direct-expenses/'.$one['id']))->assertOk();

        $this->assertSame('EXP-2026-00007', $this->record('accounts')['expenseNo']);
    }

    public function test_what_an_expense_needs(): void
    {
        $this->as('aisha')->postJson($this->api('direct-expenses'), ['typeKey' => 'lunch', 'path' => [], 'amount' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['typeKey', 'path', 'date', 'amount']);

        // Other Expenses must say what they were for.
        $this->as('aisha')->postJson($this->api('direct-expenses'), [
            'typeKey' => 'other', 'path' => ['Miscellaneous Expenses', 'Miscellaneous Expense'], 'date' => '2026-10-01', 'amount' => 5,
        ])->assertUnprocessable()->assertJsonValidationErrors('description');

        // A link names both the kind of record and the record.
        $this->as('aisha')->postJson($this->api('direct-expenses'), [
            'typeKey' => 'employee', 'path' => ['Salaries'], 'date' => '2026-10-01', 'amount' => 5, 'linkKind' => 'employee',
        ])->assertUnprocessable()->assertJsonValidationErrors('linkId');
        $this->as('aisha')->postJson($this->api('direct-expenses'), [
            'typeKey' => 'employee', 'path' => ['Salaries'], 'branch' => 'Muscat', 'date' => '2026-10-01', 'amount' => 5, 'linkKind' => 'employee', 'linkId' => 3,
        ])->assertCreated()->assertJsonPath('data.linkKind', 'employee')->assertJsonPath('data.linkId', 3);

        $this->as('aisha')->post($this->api('direct-expenses'), [
            'typeKey' => 'office', 'path' => ['Cleaning'], 'date' => '2026-10-01', 'amount' => 5,
            'receipt' => UploadedFile::fake()->create('receipt.exe', 10),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('receipt');
    }

    public function test_an_expense_belongs_to_a_branch_of_the_firm(): void
    {
        // D-3 (19 Dec): expenses are branch-linked, shown in one table.
        $this->as('aisha')->postJson($this->api('direct-expenses'), [
            'typeKey' => 'office', 'path' => ['Cleaning'], 'date' => '2026-10-01', 'amount' => 5,
        ])->assertUnprocessable()->assertJsonValidationErrors(['branch' => 'Choose the branch this expense was for.']);
        $this->as('aisha')->postJson($this->api('direct-expenses'), [
            'typeKey' => 'office', 'path' => ['Cleaning'], 'branch' => 'Nizwa', 'date' => '2026-10-01', 'amount' => 5,
        ])->assertUnprocessable()->assertJsonValidationErrors('branch');

        $salalah = $this->record('aisha', ['branch' => 'Salalah']);
        $this->assertSame('Salalah', $salalah['branch']);
        $this->record('aisha');

        $rows = $this->as('aisha')->getJson($this->api('direct-expenses?branch=Salalah'))->assertOk()->json('data');
        $this->assertSame([$salalah['id']], array_column($rows, 'id'));
    }

    public function test_who_sees_which_expenses(): void
    {
        $aishas = $this->record('aisha')['id'];
        $ahmeds = $this->record('ahmed')['id'];

        // A lawyer reads their own; the accounts team and the admin read the firm's.
        $this->assertSame([$aishas], collect($this->as('aisha')->getJson($this->api('direct-expenses'))->json('data'))->pluck('id')->all());
        $this->as('aisha')->getJson($this->api("direct-expenses/$ahmeds"))->assertNotFound();
        $this->as('aisha')->get($this->api("direct-expenses/$ahmeds/receipt"))->assertNotFound();
        $this->assertCount(7, $this->as('accounts')->getJson($this->api('direct-expenses'))->json('data'));
        $this->assertCount(7, $this->as('admin')->getJson($this->api('direct-expenses'))->json('data'));
        $this->as('accounts')->get($this->api("direct-expenses/$ahmeds/receipt"))->assertOk();

        $this->assertCount(1, $this->as('admin')->getJson($this->api('direct-expenses?typeKey=other'))->json('data'));
        $this->assertCount(2, $this->as('admin')->getJson($this->api('direct-expenses?from=2026-10-08'))->json('data'));
        $this->assertCount(1, $this->as('admin')->getJson($this->api('direct-expenses?search=Parking'))->json('data'));
    }

    public function test_who_may_record_and_delete(): void
    {
        $execution = User::create(['name' => 'Exec', 'email' => 'exec@sadeed.om', 'password' => 'password', 'role' => Role::Execution])->fresh();
        $this->actingAs($execution, 'sanctum')->getJson($this->api('direct-expenses'))->assertForbidden();
        $this->actingAs($execution, 'sanctum')->postJson($this->api('direct-expenses'), [])->assertForbidden();
        $this->actingAs($execution, 'sanctum')->getJson($this->api('direct-expenses/1'))->assertForbidden();

        $mine = $this->record('aisha');
        // Deleting is its own permission: not the lawyer who recorded it, not the accounts team.
        $this->as('aisha')->deleteJson($this->api('direct-expenses/'.$mine['id']))->assertForbidden();
        $this->as('accounts')->deleteJson($this->api('direct-expenses/'.$mine['id']))->assertForbidden();

        $path = DirectExpense::find($mine['id'])->receipt_path;
        $this->as('admin')->deleteJson($this->api('direct-expenses/'.$mine['id']))->assertOk();
        $this->assertNull(DirectExpense::find($mine['id']));
        Storage::disk('local')->assertMissing($path);
        $this->as('admin')->getJson($this->api('direct-expenses/'.$mine['id']))->assertNotFound();
    }
}
