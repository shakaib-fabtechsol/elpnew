<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Employee;
use App\Models\FirmBranch;
use App\Models\Supplier;
use App\Support\Numbering;

/** The SADEED Numbering System (Part II 17). */
class NumberingTest extends ApiTestCase
{
    public function test_records_are_numbered_without_separators_and_keep_a_permanent_id(): void
    {
        $employee = Employee::first();
        $this->assertSame('EMP0001', $employee->emp_no);
        $this->assertMatchesRegularExpression('/^[0-9a-f-]{36}$/', (string) Supplier::create(['name' => 'Test LLC', 'category' => 'Other'])->uuid);
        $this->assertSame('BP0017', Supplier::latest('id')->value('supplier_no'));

        // A number stays with the employee whatever changes.
        $employee->update(['branch' => 'Salalah', 'department' => 'Finance']);
        $this->assertSame('EMP0001', $employee->refresh()->emp_no);
    }

    public function test_case_files_are_counted_per_branch(): void
    {
        [$muscat, $salalah] = FirmBranch::orderBy('branch_number')->take(2)->get()->all();

        $this->assertSame('10001', Numbering::caseFile($muscat));
        $this->assertSame('10002', Numbering::caseFile($muscat));
        $this->assertSame('20001', Numbering::caseFile($salalah));
    }

    public function test_starting_numbers_and_branch_codes_can_be_set_but_never_moved_back(): void
    {
        $this->as('admin')->getJson($this->api('numbering'))->assertOk()
            ->assertJsonPath('data.series.0.next', 'EMP0026')
            ->assertJsonPath('data.series.1.next', 'CL0001')
            ->assertJsonPath('data.branches.0.next', '10001');

        $branch = FirmBranch::orderBy('branch_number')->first();
        $this->as('admin')->putJson($this->api('numbering'), [
            'series' => [['key' => 'CL', 'start' => 500]],
            'branches' => [['id' => $branch->id, 'caseCode' => '7', 'start' => 1000]],
        ])->assertOk()
            ->assertJsonPath('data.series.1.next', 'CL0500')
            ->assertJsonPath('data.branches.0.next', '71000');

        // Back is refused: those numbers may already be in use.
        $this->as('admin')->putJson($this->api('numbering'), ['series' => [['key' => 'EMP', 'start' => 3]]])
            ->assertUnprocessable()->assertJsonValidationErrors(['series.0.start']);

        // Once a case file carries the code, the code is fixed.
        Numbering::caseFile($branch->refresh());
        $this->as('admin')->putJson($this->api('numbering'), ['branches' => [['id' => $branch->id, 'caseCode' => '9', 'start' => 1001]]])
            ->assertUnprocessable()->assertJsonValidationErrors(['branches.0.caseCode']);

        // Two branches cannot share a code.
        $other = FirmBranch::orderBy('branch_number')->skip(1)->first();
        $this->as('admin')->putJson($this->api('numbering'), ['branches' => [['id' => $other->id, 'caseCode' => '7', 'start' => 1]]])
            ->assertUnprocessable()->assertJsonValidationErrors(['branches.0.caseCode']);

        $this->as('aisha')->putJson($this->api('numbering'), ['series' => [['key' => 'CL', 'start' => 900]]])->assertForbidden();
    }

    public function test_a_new_client_takes_the_next_number_in_its_series(): void
    {
        Numbering::atLeast('CL', 41);
        $this->assertSame('CL0042', Client::nextNumber());
    }
}
