<?php

namespace Tests\Feature;

class EmployeeTest extends ApiTestCase
{
    public function test_management_lists_everyone_with_worked_out_pay(): void
    {
        $this->as('admin')->getJson($this->api('employees?perPage=50'))
            ->assertOk()
            ->assertJsonCount(25, 'data')
            ->assertJsonPath('data.6.empNo', 'EMP-0007')
            ->assertJsonPath('data.6.employeeName', 'Aisha Al Kindi')
            // 1800 + 216 + 90 + 54 allowances - 126 administrative
            ->assertJsonPath('data.6.netSalary', 2034);
    }

    public function test_an_employee_sees_only_their_own_record(): void
    {
        $this->as('aisha')->getJson($this->api('employees'))->assertOk()->assertJsonCount(1, 'data');
        $this->as('aisha')->getJson($this->api('employees/1'))->assertForbidden();
        $this->as('aisha')->getJson($this->api('employees/7'))->assertOk();
    }

    public function test_adding_an_employee_hands_out_the_next_number(): void
    {
        $this->as('admin')->getJson($this->api('employees/next-number'))->assertJsonPath('data.empNo', 'EMP-0026');

        $this->as('admin')->postJson($this->api('employees'), [
            'employeeName' => 'Said Al Amri',
            'arabicName' => 'سعيد العامري',
            'dateOfJoining' => '2026-10-01',
            'department' => 'Judicial',
            'occupation' => 'Lawyer',
            'practiceLevel' => 'Trainee Lawyer',
            'salary' => 900,
            'housing' => 100,
            'iban' => 'OM12 0123 4567 8901 2345',
        ])->assertCreated()
            ->assertJsonPath('data.empNo', 'EMP-0026')
            ->assertJsonPath('data.name', 'Said Al Amri')
            ->assertJsonPath('data.netSalary', 1000);
    }

    public function test_an_employee_is_created_from_only_the_add_employee_sheets_fields(): void
    {
        // Personal Information, Employment & Contract, Payroll & Banking: the
        // starred fields of the client's sheets and nothing else.
        $sheet = [
            'arabicName' => 'سالم الهنائي', 'employeeName' => 'Salim Al Hinai', 'gender' => 'Male',
            'highestEducation' => "Bachelor's Degree", 'dateOfBirth' => '1992-04-10', 'nationality' => 'Omani',
            'civilId' => '99887766', 'idExpiry' => '2030-01-01', 'languages' => ['Arabic', 'English'],
            'dialCode' => '+968', 'phone' => '9123 4567', 'workEmail' => 'salim.hinai@example.com',
            'professionalClassification' => 'Lawyer', 'practiceLevel' => 'Primary Court Lawyer',
            'branch' => 'Muscat', 'department' => 'Judicial', 'occupation' => 'Lawyer',
            'contractType' => 'Indefinite-term', 'noticePeriod' => '1 Month',
            'salary' => 900, 'special' => 150,
            'bankName' => 'Bank Muscat', 'accountHolder' => 'Salim Al Hinai', 'accountNumber' => '0312 0456 7890',
        ];

        $this->as('admin')->postJson($this->api('employees'), $sheet)
            ->assertCreated()
            ->assertJsonPath('data.workEmail', 'salim.hinai@example.com')
            ->assertJsonPath('data.status', 'Active')
            // No Date of Joining on the sheet: the record is given today.
            ->assertJsonPath('data.dateOfJoining', now()->toDateString())
            ->assertJsonPath('data.netSalary', 1050);

        // A temporary contract joins on its start, a trainee on the training's.
        $this->as('admin')->postJson($this->api('employees'), [
            ...$sheet, 'civilId' => '99887767', 'workEmail' => 'temp@example.com', 'contractType' => 'Fixed-term',
            'contractStartDate' => '2026-12-01', 'employmentEndDate' => '2027-11-30',
        ])->assertCreated()->assertJsonPath('data.dateOfJoining', '2026-12-01');

        $this->as('admin')->postJson($this->api('employees'), [
            ...$sheet, 'civilId' => '99887768', 'workEmail' => 'trainee@example.com', 'staffCategory' => 'Intern / Trainee',
            'occupation' => 'Trainee Lawyer', 'trainingStart' => '2027-01-03', 'trainingEnd' => '2027-06-30',
        ])->assertCreated()->assertJsonPath('data.dateOfJoining', '2027-01-03');
    }

    public function test_setup_answers_are_kept_and_an_unpaid_trainee_needs_no_salary(): void
    {
        $this->as('admin')->postJson($this->api('employees'), [
            'employeeName' => 'Huda Al Rawahi',
            'dateOfJoining' => '2026-11-01',
            'department' => 'Judicial',
            'occupation' => 'Legal Intern',
            'professionalClassification' => 'Lawyer',
            'staffCategory' => 'Intern / Trainee',
            'paid' => false,
        ])->assertCreated()
            ->assertJsonPath('data.professionalClassification', 'Lawyer')
            ->assertJsonPath('data.staffCategory', 'Intern / Trainee')
            ->assertJsonPath('data.paid', false)
            ->assertJsonPath('data.netSalary', 0);

        // Somebody who is paid still has to have a salary.
        $this->as('admin')->postJson($this->api('employees'), [
            'employeeName' => 'Salim Al Habsi',
            'dateOfJoining' => '2026-11-01',
            'department' => 'Judicial',
            'occupation' => 'Lawyer',
            'paid' => true,
        ])->assertUnprocessable()->assertJsonValidationErrors(['salary']);

        $this->as('admin')->postJson($this->api('employees'), [
            'employeeName' => 'Salim Al Habsi',
            'dateOfJoining' => '2026-11-01',
            'department' => 'Judicial',
            'occupation' => 'Lawyer',
            'staffCategory' => 'Contractor',
            'salary' => 800,
        ])->assertUnprocessable()->assertJsonValidationErrors(['staffCategory']);
    }

    public function test_add_employee_takes_the_department_circles_and_grades_the_form_offers(): void
    {
        foreach (['Judicial', 'Administrative', 'Financial / Accounting'] as $circle) {
            $this->as('admin')->postJson($this->api('employees'), [
                'employeeName' => 'Salma '.$circle,
                'dateOfJoining' => '2026-10-15',
                'department' => $circle,
                'occupation' => 'Lawyer',
                'practiceLevel' => 'Primary Court Lawyer',
                'salary' => 900,
            ])->assertCreated()
                ->assertJsonPath('data.department', $circle)
                ->assertJsonPath('data.practiceLevel', 'Primary Court Lawyer');
        }

        // The older departments were moved onto the circles and are no longer taken.
        foreach (['Legal Services', 'Administration', 'Partner', 'Litigation', 'Finance', 'Marketing'] as $old) {
            $this->as('admin')->patchJson($this->api('employees/7'), ['department' => $old])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['department']);
        }

        $this->as('admin')->getJson($this->api('lookups'))
            ->assertJsonPath('data.departments', ['Judicial', 'Administrative', 'Financial / Accounting']);
    }

    public function test_the_seeded_records_sit_in_the_circles(): void
    {
        $this->as('admin')->getJson($this->api('employees/1'))->assertJsonPath('data.department', 'Judicial');
        $this->as('admin')->getJson($this->api('employees/4'))->assertJsonPath('data.department', 'Administrative');
        $this->as('admin')->getJson($this->api('employees/13'))->assertJsonPath('data.department', 'Financial / Accounting');
    }

    public function test_the_circles_migration_moves_old_departments_and_scoped_permissions(): void
    {
        \DB::table('employees')->where('id', 1)->update(['department' => 'Partner']);
        \DB::table('employees')->where('id', 3)->update(['department' => 'Legal Services']);
        \DB::table('employees')->where('id', 4)->update(['department' => 'Administration']);
        \DB::table('employees')->where('id', 13)->update(['department' => 'Administration']);
        \DB::table('employees')->where('id', 8)->update(['department' => 'Finance']);
        \DB::table('employee_permissions')->updateOrInsert(['employee_id' => 7], [
            'template' => 'lawyer', 'grants' => '[]', 'scope' => 'department',
            'departments' => json_encode(['Legal Services', 'Partner', 'Administration']),
            'created_at' => now(), 'updated_at' => now(),
        ]);

        (require database_path('migrations/2026_11_27_120100_move_employee_departments_to_circles.php'))->up();

        $this->assertSame(
            [1 => 'Judicial', 3 => 'Judicial', 4 => 'Administrative', 8 => 'Financial / Accounting', 13 => 'Financial / Accounting'],
            \DB::table('employees')->whereIn('id', [1, 3, 4, 8, 13])->orderBy('id')->pluck('department', 'id')->all()
        );
        $this->assertSame(['Judicial', 'Administrative'], json_decode(\DB::table('employee_permissions')->where('employee_id', 7)->value('departments'), true));
        $this->assertSame(0, \DB::table('employees')->whereNotIn('department', ['Judicial', 'Administrative', 'Financial / Accounting'])->count());
    }

    public function test_a_trainee_keeps_a_training_period_that_ends_after_it_starts(): void
    {
        $base = [
            'employeeName' => 'Hind Al Busaidi', 'dateOfJoining' => '2026-01-01', 'department' => 'Judicial',
            'occupation' => 'Trainee Lawyer', 'staffCategory' => 'Intern / Trainee', 'paid' => false,
        ];

        $this->as('admin')->postJson($this->api('employees'), [...$base, 'trainingStart' => '2026-01-01', 'trainingEnd' => '2026-06-30'])
            ->assertCreated()
            ->assertJsonPath('data.trainingStart', '2026-01-01')
            ->assertJsonPath('data.trainingEnd', '2026-06-30');

        $this->as('admin')->postJson($this->api('employees'), [...$base, 'trainingStart' => '2026-06-30', 'trainingEnd' => '2026-01-01'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.trainingEnd.0', 'The training end date must be after its start date.');

        // A temporary contract's end likewise comes after its start.
        $this->as('admin')->postJson($this->api('employees'), [...$base, 'contractType' => 'Fixed-term', 'contractStartDate' => '2026-03-01', 'employmentEndDate' => '2026-02-01'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['employmentEndDate']);
    }

    public function test_a_salary_is_paid_by_bank_transfer_unless_another_method_is_chosen(): void
    {
        $this->assertSame('Bank Transfer', $this->as('admin')->getJson($this->api('employees/7'))->json('data.salaryPaymentMethod'));

        $this->as('admin')->patchJson($this->api('employees/7'), ['salaryPaymentMethod' => 'Cash'])
            ->assertOk()->assertJsonPath('data.salaryPaymentMethod', 'Cash');
        $this->as('admin')->patchJson($this->api('employees/7'), ['salaryPaymentMethod' => 'Crypto'])
            ->assertUnprocessable()->assertJsonValidationErrors('salaryPaymentMethod');
        // Sent empty, the method in force stays.
        $this->as('admin')->patchJson($this->api('employees/7'), ['salaryPaymentMethod' => null])
            ->assertOk()->assertJsonPath('data.salaryPaymentMethod', 'Cash');
    }

    public function test_bank_codes_in_small_letters_are_taken_and_bad_ones_say_why(): void
    {
        $this->as('admin')->patchJson($this->api('employees/7'), [
            'iban' => 'om81 0270 3120 4567 8901 234',
            'swiftCode' => 'bmusomrx',
            'phone' => '9123-4567',
        ])->assertOk()
            ->assertJsonPath('data.iban', 'OM81 0270 3120 4567 8901 234')
            ->assertJsonPath('data.swiftCode', 'BMUSOMRX')
            ->assertJsonPath('data.phone', '9123-4567');

        $this->as('admin')->patchJson($this->api('employees/7'), ['accountNumber' => '123', 'iban' => 'OM12', 'swiftCode' => 'BMUS'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.accountNumber.0', 'Enter a valid account number: digits only, at least 6.')
            ->assertJsonValidationErrors(['iban', 'swiftCode']);
    }

    public function test_fields_left_empty_take_their_defaults_instead_of_failing(): void
    {
        // What the form sends when Annual Leave Days, Status and the dial
        // codes are left empty: null. The record is still made.
        $this->as('admin')->postJson($this->api('employees'), [
            'employeeName' => 'Noor Al Said', 'dateOfJoining' => '2026-10-01', 'department' => 'Financial / Accounting',
            'occupation' => 'Accountant', 'salary' => 700,
            'annualLeaveDays' => null, 'status' => null, 'dialCode' => null, 'workDialCode' => null,
            'emergencyDialCode' => null, 'socialProtection' => null, 'housing' => null,
        ])->assertCreated()
            ->assertJsonPath('data.annualLeaveDays', 30)
            ->assertJsonPath('data.status', 'Active')
            ->assertJsonPath('data.dialCode', '+968')
            ->assertJsonPath('data.socialProtection', true)
            ->assertJsonPath('data.housing', 0);

        // On an edit, an empty one keeps what the record has.
        $this->as('admin')->patchJson($this->api('employees/7'), ['annualLeaveDays' => null, 'status' => null])
            ->assertOk()
            ->assertJsonPath('data.annualLeaveDays', 30)
            ->assertJsonPath('data.status', 'Active');
    }

    public function test_only_management_adds_or_changes_employees(): void
    {
        $this->as('aisha')->postJson($this->api('employees'), ['employeeName' => 'X'])->assertForbidden();
        $this->as('aisha')->patchJson($this->api('employees/7'), ['salary' => 99999])->assertForbidden();
    }

    public function test_an_inactive_record_must_say_when_and_why(): void
    {
        $this->as('admin')->patchJson($this->api('employees/7'), ['status' => 'Inactive'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['lastWorkingDate', 'decisionMaker']);
    }

    public function test_requests_overview_counts_each_kind_by_status(): void
    {
        $this->as('aisha')->getJson($this->api('employees/7/requests-overview'))
            ->assertOk()
            // SA-12 pending, SA-13 approved, SA-14 returned, SA-15 paid
            ->assertJsonPath('data.financing.salaryAdvance', ['total' => 4, 'approved' => 2, 'pending' => 1, 'returned' => 1, 'rejected' => 0])
            ->assertJsonPath('data.financing.loan.pending', 1)
            ->assertJsonPath('data.eligibility.loan.canRequest', false);
    }
}
