<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\FirmBankAccount;
use App\Models\Notice;
use App\Models\User;
use App\Models\Leave;
use App\Models\Loan;
use App\Models\SalaryAdvance;
use App\Models\SalaryPayment;
use App\Models\Violation;

/**
 * Finance > Payroll: October 2026 on the demo data (the tests run on
 * 9 October 2026). In it: Mohammed's three loans each have an installment
 * due (700 + 1,000 + 850), Ahmed and Aisha each have a 300 advance to be
 * deducted, and Ahmed's sick leave is within his 21 full-pay days.
 */
class PayrollTest extends ApiTestCase
{
    private function month(string $who = 'admin', string $month = '2026-10'): array
    {
        return $this->as($who)->getJson($this->api('payroll?month='.$month))->assertOk()->json('data');
    }

    /** What recording a payment needs besides the month and date: the account and the transfer reference. */
    private function paid(array $body): array
    {
        $account = FirmBankAccount::query()->firstOrCreate(['account_number' => '0100123456789'], ['bank_name' => 'Bank Muscat', 'account_name' => 'The Firm']);

        return $body + ['bankAccountId' => $account->id, 'reference' => 'TRF-001'];
    }

    private function line(array $payroll, int $employeeId): ?array
    {
        return collect($payroll['lines'])->firstWhere('employeeId', $employeeId);
    }

    public function test_everybody_employed_and_paid_is_in_the_month_with_their_pay(): void
    {
        $data = $this->month();

        $this->assertSame('Not Calculated', $data['status']);
        // 25 on file, three of whom left before October.
        $this->assertSame(22, $data['totals']['employees']);
        $this->assertNull($this->line($data, 5));

        $sarah = $this->line($data, 4);
        $this->assertEqualsWithDelta(650, $sarah['basic'], 0.001);
        $this->assertEqualsWithDelta(78, $sarah['housing'], 0.001);
        $this->assertEqualsWithDelta(33, $sarah['transport'], 0.001);
        $this->assertEqualsWithDelta(19, $sarah['special'], 0.001);
        $this->assertEqualsWithDelta(780, $sarah['gross'], 0.001);
        $this->assertEqualsWithDelta(780, $sarah['net'], 0.001);

        foreach ($data['lines'] as $line) {
            $this->assertEqualsWithDelta($line['basic'] + $line['allowances'], $line['gross'], 0.001);
            $this->assertEqualsWithDelta($line['loan'] + $line['advance'] + $line['sickLeave'] + $line['unpaidLeave'] + $line['penalties'] + $line['otherDeduction'], $line['deductions'], 0.001);
            $this->assertEqualsWithDelta($line['gross'] - $line['deductions'], $line['net'], 0.001);
        }
        $this->assertEqualsWithDelta(collect($data['lines'])->sum('net'), $data['totals']['net'], 0.001);
    }

    public function test_loan_installments_and_advances_due_in_the_month_come_off(): void
    {
        $data = $this->month();

        $mohammed = $this->line($data, 1);
        $this->assertEqualsWithDelta(2550, $mohammed['loan'], 0.001);
        $this->assertCount(3, $mohammed['details']['loans']);
        $this->assertEqualsWithDelta(3000 - 2550, $mohammed['net'], 0.001);

        $this->assertEqualsWithDelta(300, $this->line($data, 3)['advance'], 0.001); // Ahmed, granted 300 of 400
        $this->assertEqualsWithDelta(300, $this->line($data, 7)['advance'], 0.001); // Aisha
        $this->assertEqualsWithDelta(0, $this->line($data, 3)['sickLeave'], 0.001); // within the full-pay days
    }

    public function test_sick_leave_past_the_full_pay_days_is_paid_in_bands(): void
    {
        $layla = Employee::find(9); // gross 720
        foreach ([['2026-01-01', '2026-01-30'], ['2026-10-01', '2026-10-10']] as [$from, $to]) {
            Leave::create(['employee_id' => $layla->id, 'category' => 'Regular Leave', 'type' => 'Sick Leave', 'starts_on' => $from, 'ends_on' => $to, 'year' => 2026, 'status' => 'Approved', 'stage' => 'management']);
        }

        $line = $this->line($this->month(), 9);
        // October's days are the year's 31st to 40th: 5 at 75%, 5 at 50%.
        $daily = 720 / 31;
        $this->assertEqualsWithDelta(round(5 * $daily * 0.25, 3) + round(5 * $daily * 0.5, 3), $line['sickLeave'], 0.002);
        $this->assertSame([75, 50], array_column($line['details']['sickLeave'][0]['bands'], 'payPercent'));
    }

    public function test_unpaid_leave_and_financial_penalties_come_off(): void
    {
        Leave::create(['employee_id' => 15, 'category' => 'Regular Leave', 'type' => 'Unpaid Leave', 'starts_on' => '2026-10-12', 'ends_on' => '2026-10-14', 'year' => 2026, 'status' => 'Approved', 'stage' => 'management']);
        Leave::create(['employee_id' => 15, 'category' => 'Regular Leave', 'type' => 'Unpaid Leave', 'starts_on' => '2026-10-20', 'ends_on' => '2026-10-21', 'year' => 2026, 'status' => 'Pending', 'stage' => 'department']);

        $violation = ['employee_id' => 21, 'type' => 'Attendance', 'date' => '2026-10-02', 'description' => 'Late.', 'penalty_type' => Violation::DEDUCTION_PENALTY, 'penalty_date' => '2026-10-05'];
        Violation::create([...$violation, 'deduction_amount' => 40, 'modified_penalty_type' => Violation::DEDUCTION_PENALTY, 'modified_deduction_amount' => 15, 'status' => 'Closed']);
        Violation::create([...$violation, 'deduction_amount' => 30, 'status' => 'Cancelled']);
        Violation::create([...$violation, 'deduction_amount' => 20, 'status' => 'Closed']);

        $data = $this->month();
        $this->assertEqualsWithDelta(round(3 * 660 / 31, 3), $this->line($data, 15)['unpaidLeave'], 0.001);
        $sumaya = $this->line($data, 21);
        $this->assertEqualsWithDelta(35, $sumaya['penalties'], 0.001);
        $this->assertEqualsWithDelta($sumaya['gross'] - 35, $sumaya['net'], 0.001);
    }

    public function test_a_joiner_is_paid_for_the_days_employed(): void
    {
        $joiner = Employee::create(['name' => 'New Joiner', 'status' => 'Active', 'date_of_joining' => '2026-10-11', 'salary' => 3100, 'housing' => 310, 'department' => 'Judicial', 'branch' => 'Muscat']);

        $line = $this->line($this->month(), $joiner->id);
        $this->assertSame(21, $line['daysWorked']);
        $this->assertEqualsWithDelta(2100, $line['basic'], 0.001);
        $this->assertEqualsWithDelta(210, $line['housing'], 0.001);
        $this->assertNull($this->line($this->month('admin', '2026-09'), $joiner->id));
    }

    public function test_draft_approved_paid_and_the_figures_lock(): void
    {
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertUnprocessable();

        $this->as('admin')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk()
            ->assertJsonPath('data.status', 'Draft')->assertJsonPath('data.calculatedBy', fn ($name) => filled($name));
        // A draft recalculates, and picks up what changed (here effective from the 1st).
        Employee::find(4)->update(['housing' => 100, 'salary_effective_date' => '2026-10-01']);
        $this->as('admin')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->assertEqualsWithDelta(802, $this->line($this->month(), 4)['gross'], 0.001);

        $this->as('admin')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertUnprocessable();
        // A draft is submitted before it is approved.
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertUnprocessable()
            ->assertJsonPath('errors.month.0', 'Only a payroll submitted for approval can be approved; this one is draft.');
        $this->as('admin')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()
            ->assertJsonPath('data.status', 'Approved')->assertJsonPath('data.approvedAt', fn ($at) => filled($at));

        // Locked: a change to the record no longer moves the month.
        Employee::find(4)->update(['housing' => 500]);
        $this->as('admin')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertUnprocessable();
        $this->assertEqualsWithDelta(802, $this->line($this->month(), 4)['gross'], 0.001);
        // And the month is no longer prepared employee by employee.
        $this->as('admin')->postJson($this->api('salaries'), ['employeeId' => 4, 'month' => 10, 'year' => 2026])->assertUnprocessable();

        $this->as('admin')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-20']))->assertUnprocessable();
        $paid = $this->as('admin')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertOk()
            ->assertJsonPath('data.status', 'Paid')->assertJsonPath('data.paidOn', '2026-10-09')->json('data');
        $this->as('admin')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertUnprocessable();

        // Each line became the employee's salary for the month.
        $this->assertSame(22, SalaryPayment::where('year', 2026)->where('month', 10)->where('status', SalaryPayment::TRANSFERRED)->count());
        $salary = SalaryPayment::where('employee_id', 1)->where('year', 2026)->where('month', 10)->first();
        $this->assertNotNull($salary->salary_no);
        $this->assertEqualsWithDelta($this->line($paid, 1)['net'], $salary->net(), 0.001);
        $this->assertSame($salary->salary_no, $this->line($paid, 1)['salaryNo']);
        // The loan installment is repaid, and the advance deducted.
        $this->assertEqualsWithDelta(700, Loan::where('request_no', 'LNR-001')->first()->payments()->where('due_date', '2026-10-31')->value('amount'), 0.001);
        $aishaSalary = SalaryPayment::where('employee_id', 7)->where('month', 10)->first();
        $this->assertSame($aishaSalary->id, SalaryAdvance::where('request_no', 'SA-2026-00013')->value('salary_payment_id'));
    }

    public function test_a_salary_already_paid_on_its_own_is_shown_and_not_paid_again(): void
    {
        // Mohammed's September salary was transferred as SAL-006.
        $line = $this->line($this->month('admin', '2026-09'), 1);
        $this->assertSame('SAL-006', $line['separateSalary']['reference']);

        $this->as('admin')->postJson($this->api('payroll/calculate'), ['month' => '2026-09'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/submit'), ['month' => '2026-09'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-09'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-09', 'paidOn' => '2026-09-30']))->assertOk();
        $this->assertSame(1, SalaryPayment::where('employee_id', 1)->where('year', 2026)->where('month', 9)->count());
    }

    public function test_critical_errors_stop_approval_and_warnings_do_not(): void
    {
        // Part V 14.1. Nowhere to send one salary: a critical error.
        $employee = Employee::find(4);
        $bank = ['iban' => $employee->iban, 'account_number' => $employee->account_number];
        $employee->update(['salary_payment_method' => 'Bank Transfer', 'iban' => null, 'account_number' => null]);

        $this->as('admin')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $message = $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertUnprocessable()->json('errors.month.0');
        $this->assertStringStartsWith('1 critical error(s) in Payroll Checks must be fixed before approval', $message);
        $this->assertStringContainsString($employee->fresh()->name ?? '', $message);

        // Fixed on the record, it goes through; someone who has left (14.3) is only a warning.
        $employee->update($bank);
        Employee::find(5)?->update(['status' => 'Terminated']);
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()->assertJsonPath('data.status', 'Approved');
    }

    public function test_payroll_permissions(): void
    {
        // A lawyer has no payroll.
        $this->as('aisha')->getJson($this->api('payroll?month=2026-10'))->assertForbidden();
        $this->as('aisha')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertForbidden();

        // Accounting views, calculates and pays, but does not approve.
        $this->as('accounts')->getJson($this->api('payroll?month=2026-10'))->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertForbidden();

        // Management approves.
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertOk()
            ->assertJsonPath('data.paidBy', fn ($name) => filled($name));

        $this->as('admin')->getJson($this->api('payroll?month=2026-13'))->assertUnprocessable();
    }

    public function test_submitted_returned_approved_held_and_paid_in_parts(): void
    {
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk()
            ->assertJsonPath('data.status', 'Pending Approval');
        // Management is told it is waiting.
        $this->assertTrue(Notice::where('kind', 'payroll-approval')->exists());
        // Pending: not recalculated until it is returned.
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertUnprocessable();

        // Returned needs a reason, and goes back to draft.
        $this->as('accounts')->postJson($this->api('payroll/return'), ['month' => '2026-10', 'reason' => 'x'])->assertForbidden();
        $this->as('admin')->postJson($this->api('payroll/return'), ['month' => '2026-10'])->assertUnprocessable();
        $this->as('admin')->postJson($this->api('payroll/return'), ['month' => '2026-10', 'reason' => 'Check the advances'])->assertOk()
            ->assertJsonPath('data.status', 'Draft')->assertJsonPath('data.returnReason', 'Check the advances');

        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $month = $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()->json('data');
        $this->assertSame('Unpaid', $month['payment']['state']);
        $this->assertNotEmpty($month['history']);

        // A salary held needs a reason and is left out of the payment.
        $held = $this->line($month, 4)['id'];
        $this->as('accounts')->postJson($this->api('payroll/hold'), ['month' => '2026-10', 'lineId' => $held])->assertUnprocessable();
        $this->as('accounts')->postJson($this->api('payroll/hold'), ['month' => '2026-10', 'lineId' => $held, 'reason' => 'Clearance pending'])->assertOk();

        // Paid for one employee first, then everybody else not held.
        $one = $this->line($month, 1)['id'];
        $this->as('accounts')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09', 'lineIds' => [$one]]))->assertOk()
            ->assertJsonPath('data.status', 'Partially Paid')->assertJsonPath('data.payment.state', 'Partially Paid');
        $this->as('accounts')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertOk()
            ->assertJsonPath('data.status', 'Partially Paid')->assertJsonPath('data.payment.held', 1);
        $this->assertNull(SalaryPayment::where('employee_id', 4)->where('year', 2026)->where('month', 10)->first());
        // In the bank account's name, so Bank Transactions shows it.
        $this->assertStringContainsString('6789', (string) SalaryPayment::where('employee_id', 1)->where('month', 10)->value('bank_account'));

        // Released and paid: the month is fully paid.
        $this->as('accounts')->postJson($this->api('payroll/release'), ['month' => '2026-10', 'lineId' => $held])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertOk()
            ->assertJsonPath('data.status', 'Paid')->assertJsonPath('data.payment.state', 'Fully Paid');

        // An employee with a login is told the salary was deposited.
        $users = User::whereNotNull('employee_id')->pluck('id');
        $this->assertSame($users->count(), Notice::where('kind', 'salary-deposited')->whereIn('user_id', $users)->count());
        // It opens that salary on My Profile (Part V 18.4).
        $salaryId = SalaryPayment::where('employee_id', 1)->where('year', 2026)->where('month', 10)->value('id');
        $this->assertSame(
            '/my-profile?section=benefits&tab=salaries&salary='.$salaryId,
            Notice::where('kind', 'salary-deposited')->where('user_id', User::where('employee_id', 1)->value('id'))->value('href'),
        );
    }

    public function test_a_held_salary_of_someone_who_has_left_stays_owed_on_later_months(): void
    {
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $month = $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()->json('data');
        $held = $this->line($month, 4);
        $this->as('accounts')->postJson($this->api('payroll/hold'), ['month' => '2026-10', 'lineId' => $held['id'], 'reason' => 'Clearance pending'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertOk();

        // They leave at the end of October; November does not pay them, but still shows what they are owed.
        Employee::find(4)->update(['status' => 'Inactive', 'last_working_date' => '2026-10-31']);
        $november = $this->month('accounts', '2026-11');
        $this->assertNull($this->line($november, 4));
        $this->assertCount(1, $november['outstandingEarlier']);
        $owed = $november['outstandingEarlier'][0];
        $this->assertSame([$held['id'], '2026-10', true, 'Clearance pending', true], [$owed['lineId'], $owed['month'], $owed['held'], $owed['holdReason'], $owed['left']]);
        $this->assertEqualsWithDelta($held['net'], $owed['net'], 0.0005);

        // Released and paid in October, it is no longer outstanding.
        $this->as('accounts')->postJson($this->api('payroll/release'), ['month' => '2026-10', 'lineId' => $held['id']])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/pay'), $this->paid(['month' => '2026-10', 'paidOn' => '2026-10-09']))->assertOk();
        $this->assertSame([], $this->month('accounts', '2026-11')['outstandingEarlier']);
    }

    public function test_holding_a_salary_is_its_own_permission_apart_from_paying(): void
    {
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $month = $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()->json('data');
        $line = $this->line($month, 4)['id'];

        // The accountant pays salaries; with holding taken away, they can no longer hold one.
        $accounts = User::where('email', 'accounts@sadeed.om')->firstOrFail();
        $employeeId = $accounts->employee_id;
        $grants = array_values(array_diff(\App\Services\Permissions\Access::effective($accounts->employee), ['salaryHolds.edit']));
        \DB::table('employee_permissions')->updateOrInsert(['employee_id' => $employeeId], ['template' => 'accounting', 'grants' => json_encode($grants), 'scope' => 'all', 'departments' => '[]']);
        $this->as('accounts')->postJson($this->api('payroll/hold'), ['month' => '2026-10', 'lineId' => $line, 'reason' => 'Clearance pending'])->assertForbidden();

        // Given back on its own, they can.
        \DB::table('employee_permissions')->where('employee_id', $employeeId)->update(['grants' => json_encode([...$grants, 'salaryHolds.edit'])]);
        $this->as('accounts')->postJson($this->api('payroll/hold'), ['month' => '2026-10', 'lineId' => $line, 'reason' => 'Clearance pending'])->assertOk()
            ->assertJsonPath('data.payment.held', 1);
    }

    public function test_the_month_is_compared_with_the_last_overall_and_for_each_employee(): void
    {
        $october = $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk()->json('data');

        // In November one employee's housing goes up by 50, and another has left.
        $raised = Employee::find(2);
        $raised->update(['housing' => (float) $raised->housing + 50]);
        $leaver = Employee::find(collect($october['lines'])->pluck('employeeId')->reject(fn ($id) => $id === 2)->last());
        $leaver->update(['status' => 'Inactive', 'last_working_date' => '2026-10-31']);

        $november = $this->month('accounts', '2026-11');
        $this->assertEqualsWithDelta($october['totals']['allowances'], $november['previous']['allowances'], 0.0005);
        $this->assertSame([$leaver->name], $november['previous']['left']);
        $this->assertSame([], $november['previous']['joined']);

        $line = $this->line($november, 2);
        $before = $this->line($october, 2);
        $this->assertEqualsWithDelta($before['allowances'], $line['previousAllowances'], 0.0005);
        $this->assertEqualsWithDelta($before['gross'], $line['previousGross'], 0.0005);
        $this->assertEqualsWithDelta($before['deductions'], $line['previousDeductions'], 0.0005);
        $this->assertContains(
            'allowances '.number_format($before['allowances'], 3).' → '.number_format($before['allowances'] + 50, 3),
            $line['changeReasons'],
        );
    }

    public function test_a_payroll_paid_in_one_transfer_is_reconciled_against_the_one_bank_debit(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();
        // An account whose last four digits are its own, so the payment names it alone.
        $account = \App\Models\FirmBankAccount::create(['bank_name' => 'Bank Dhofar', 'account_name' => 'The Firm Payroll', 'account_number' => '0200555444321']);
        $paid = $this->as('accounts')->postJson($this->api('payroll/pay'), [
            'month' => '2026-10', 'paidOn' => '2026-10-09', 'bankAccountId' => $account->id, 'reference' => 'TRF-001',
        ])->assertOk()->json('data');

        // Paid is recorded, not yet reconciled.
        $this->assertSame(['Recorded'], collect($paid['lines'])->pluck('bankStatus')->unique()->values()->all());

        // The bank shows the whole payroll as one debit.
        $total = number_format(collect($paid['lines'])->sum('net'), 3, '.', '');
        $csv = "Statement Period: 01/10/2026 to 09/10/2026\nOpening Balance,,,,,50000.000\n"
            ."Date,Description,Reference,Debit,Credit,Balance\n"
            ."09/10/2026,Salaries October TRF-001,,{$total},,1.000\n";
        $statement = $this->as('accounts')->post($this->api('banking/statements'), [
            'accountId' => $account->id,
            'file' => \Illuminate\Http\UploadedFile::fake()->createWithContent('Oct.csv', $csv),
        ], ['Accept' => 'application/json'])->assertCreated()->json('data');

        $line = \App\Models\BankStatementLine::where('statement_id', $statement['id'])->firstOrFail();
        $this->assertSame('matched', $line->match_status);
        $this->assertStringStartsWith('payroll:2026-10:2026-10-09:', $line->matched_key);

        $after = $this->month('accounts');
        $this->assertSame(['Reconciled'], collect($after['lines'])->pluck('bankStatus')->unique()->values()->all());
    }

    public function test_the_whole_workflow_is_followed_on_the_payroll_page(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        $states = fn (array $data) => collect($data['workflow'])->pluck('state', 'key')->all();

        $preview = $this->month('accounts');
        $this->assertSame(['calculate', 'validate', 'submit', 'approve', 'bankFiles', 'execute', 'record', 'payslips', 'reconcile', 'reports'], collect($preview['workflow'])->pluck('key')->all());
        $this->assertSame('current', $states($preview)['calculate']);
        $this->assertSame('blocked', $states($preview)['bankFiles']);

        $draft = $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk()->json('data');
        $this->assertSame('done', $states($draft)['calculate']);
        $this->assertSame('done', $states($draft)['validate']);
        $this->assertSame('current', $states($draft)['submit']);

        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $approved = $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()->json('data');
        // The bank file waits on the bank's template; payment goes on regardless.
        $this->assertSame(['done', 'blocked', 'current'], [$states($approved)['approve'], $states($approved)['bankFiles'], $states($approved)['execute']]);

        $account = FirmBankAccount::create(['bank_name' => 'Bank Dhofar', 'account_name' => 'The Firm Payroll', 'account_number' => '0200555444321']);
        $paid = $this->as('accounts')->postJson($this->api('payroll/pay'), [
            'month' => '2026-10', 'paidOn' => '2026-10-09', 'bankAccountId' => $account->id, 'reference' => 'TRF-001',
        ])->assertOk()->json('data');
        $this->assertSame(['done', 'done', 'done', 'current', 'upcoming'], array_values(array_intersect_key($states($paid), array_flip(['execute', 'record', 'payslips', 'reconcile', 'reports']))));

        $total = number_format(collect($paid['lines'])->sum('net'), 3, '.', '');
        $csv = "Statement Period: 01/10/2026 to 09/10/2026\nOpening Balance,,,,,50000.000\n"
            ."Date,Description,Reference,Debit,Credit,Balance\n"
            ."09/10/2026,Salaries October TRF-001,,{$total},,1.000\n";
        $this->as('accounts')->post($this->api('banking/statements'), [
            'accountId' => $account->id,
            'file' => \Illuminate\Http\UploadedFile::fake()->createWithContent('Oct.csv', $csv),
        ], ['Accept' => 'application/json'])->assertCreated();

        $done = $states($this->month('accounts'));
        unset($done['bankFiles']);
        $this->assertSame(['done'], array_values(array_unique($done)));
    }

    public function test_a_salary_paid_in_cash_needs_a_reason_a_document_and_approval_and_is_outside_wps(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        $employee = Employee::find(3);
        $employee->update(['salary_payment_method' => 'Cash']);

        // Without the approval the payroll cannot be approved.
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $checks = collect($this->month('accounts')['checks'])->where('kind', 'method');
        $this->assertSame('error', $checks->firstWhere('employeeId', 3)['level']);
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertUnprocessable();
        $this->as('admin')->postJson($this->api('payroll/return'), ['month' => '2026-10', 'reason' => 'Cash salary not approved'])->assertOk();

        // The reason and the document, then the approval.
        $this->as('admin')->postJson($this->api('employees/3/salary-method/approve'))->assertUnprocessable();
        $this->as('admin')->post($this->api('employees/3/salary-method'), ['reason' => 'No bank account yet'], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('document');
        $this->as('admin')->post($this->api('employees/3/salary-method'), [
            'reason' => 'No bank account yet',
            'document' => \Illuminate\Http\UploadedFile::fake()->create('letter.pdf', 20, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertOk()->assertJsonPath('data.approved', false)->assertJsonPath('data.wps', false);
        $this->as('aisha')->postJson($this->api('employees/3/salary-method/approve'))->assertForbidden();
        $this->as('admin')->postJson($this->api('employees/3/salary-method/approve'))->assertOk()
            ->assertJsonPath('data.approved', true)->assertJsonPath('data.approvedBy', fn ($name) => filled($name));

        // Approved: a warning that it is outside WPS, and the payroll goes through.
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->assertSame('warning', collect($this->month('accounts')['checks'])->where('kind', 'method')->firstWhere('employeeId', 3)['level']);
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();

        // A change of method takes the approval away.
        $employee->refresh()->update(['salary_payment_method' => 'Check']);
        $this->assertFalse($employee->refresh()->outsideBankApproved());
    }

    public function test_a_pay_change_applies_from_its_effective_date_and_earlier_pay_is_kept(): void
    {
        $employee = Employee::find(4);
        $before = $this->line($this->month(), 4);
        $daily = fn (float $monthly) => $monthly / 31;

        // A raise from 16 October: fifteen days at the old basic, sixteen at the new.
        $oldBasic = (float) $employee->salary;
        $oldDate = $employee->salary_effective_date?->format('Y-m-d');
        $employee->update(['salary' => $oldBasic + 310, 'salary_effective_date' => '2026-10-16']);
        $this->assertSame($oldDate, $employee->fresh()->salary_effective_date?->format('Y-m-d'));
        // Until then the record shows the pay in force today.
        $this->assertEqualsWithDelta($oldBasic, (float) $employee->refresh()->salary, 0.0005);
        $october = $this->line($this->month(), 4);
        $this->assertEqualsWithDelta($before['basic'] + 16 * $daily(310), $october['basic'], 0.002);
        $this->assertCount(2, $october['details']['structures']);

        // September is paid at the old pay, untouched by the change.
        $this->assertEqualsWithDelta($before['basic'], $this->line($this->month('admin', '2026-09'), 4)['basic'], 0.002);

        // Both structures are kept, oldest first.
        $this->assertSame(2, $employee->salaryStructures()->count());
        $this->assertSame('2026-10-16', $employee->salaryStructures()->get()->last()->effective_from->format('Y-m-d'));

        // A change with no new date takes effect today (9 October), keeps the one
        // before it, and carries into the raise still to come.
        $housing = (float) $employee->housing + 31;
        $employee->refresh()->update(['housing' => $housing]);
        $this->assertSame('2026-10-09', $employee->refresh()->salary_effective_date->format('Y-m-d'));
        $this->assertSame(3, $employee->salaryStructures()->count());
        $raise = $employee->salaryStructures()->get()->last();
        $this->assertEqualsWithDelta([$oldBasic + 310, $housing], [(float) $raise->salary, (float) $raise->housing], 0.0005);
        $this->assertEqualsWithDelta($oldBasic, (float) $employee->salaryStructures()->where('effective_from', '2026-10-09')->value('salary'), 0.0005);

        // On the 16th the record takes up the raise.
        $this->travelTo(\Carbon\Carbon::parse('2026-10-16 01:00'));
        $this->artisan('payroll:apply-salary-changes')->assertSuccessful();
        $this->assertEqualsWithDelta($oldBasic + 310, (float) $employee->refresh()->salary, 0.0005);
        $this->travelBack();
        \Carbon\Carbon::setTestNow('2026-10-09 10:00');

        // Listed newest first: the raise still to come, today's, then the earlier one.
        $list = $this->as('admin')->getJson($this->api('employees/4/salary-structures'))->assertOk()->json('data');
        $this->assertSame(['Upcoming', 'Current', 'Previous'], array_column($list, 'state'));
        $this->assertSame(['2026-10-16', '2026-10-09'], array_slice(array_column($list, 'effectiveFrom'), 0, 2));
        $this->as('aisha')->getJson($this->api('employees/4/salary-structures'))->assertForbidden();
    }

    public function test_an_approved_payroll_keeps_what_it_was_approved_on(): void
    {
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->assertNull($this->month('accounts')['snapshot']);
        $approved = $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk()->json('data');

        $this->assertTrue($approved['snapshot']['intact']);
        $this->assertSame(\App\Services\Payroll\PayrollCalculator::RULES_VERSION, $approved['snapshot']['rules']['version']);
        $this->assertEqualsWithDelta($approved['totals']['net'], $approved['snapshot']['totals']['net'], 0.0005);

        // The employee as they stood, kept whatever changes on the record later.
        $employee = Employee::find(2);
        $iban = $employee->iban;
        $employee->update(['iban' => 'OM810180000001299123456', 'department' => 'Somewhere Else']);
        $line = \App\Models\PayrollLine::whereHas('payroll', fn ($q) => $q->where('month', '2026-10'))->where('employee_id', 2)->firstOrFail();
        $this->assertSame($iban, $line->employee_snapshot['iban']);
        $this->assertNotSame('Somewhere Else', $line->employee_snapshot['department']);
        $this->assertNotEmpty($line->employee_snapshot['structures']);

        // A figure changed behind the payroll's back shows.
        \DB::table('payroll_lines')->where('id', $line->id)->update(['net' => (float) $line->net + 1]);
        $this->assertFalse($this->month('accounts')['snapshot']['intact']);
    }
}
