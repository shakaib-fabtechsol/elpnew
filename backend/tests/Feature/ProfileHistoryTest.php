<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\Employee;
use App\Models\FirmBankAccount;
use App\Models\SalaryPayment;
use App\Models\Supplier;

/**
 * Part II 8: a change to a profile never rewrites what was already issued,
 * approved or paid, and every change is kept with who made it and when.
 */
class ProfileHistoryTest extends ApiTestCase
{
    private function payrollLine(int $employeeId): array
    {
        $lines = $this->as('admin')->getJson($this->api('payroll?month=2026-10'))->assertOk()->json('data.lines');

        return collect($lines)->firstWhere('employeeId', $employeeId);
    }

    /** A client, added the way Add New Client adds one. */
    private function client(): Client
    {
        $bank = FirmBankAccount::query()->create(['account_number' => '0100555444333', 'bank_name' => 'Bank Muscat', 'account_name' => 'The Firm']);
        $id = $this->as('admin')->postJson($this->api('clients'), [
            'type' => 'Company', 'nameAr' => 'شركة النور للمقاولات', 'nameEn' => 'Al Noor Contracting LLC',
            'referenceNo' => '1010847265', 'referenceExpiry' => '2027-10-01', 'languages' => ['Arabic', 'English'],
            'vatRegistered' => false, 'tin' => '201875421', 'tinExpiry' => '2027-10-01',
            'firmBankAccountId' => $bank->id, 'bankName' => 'Bank Dhofar', 'accountNo' => '0123456', 'iban' => 'OM0123',
            'accountWithIban' => 'OM0123-0123456', 'swift' => 'BDOFOMRU', 'paymentTermsDays' => 30,
            'contractType' => 'No Contract Currently', 'poaStatus' => 'Not Available',
        ])->assertCreated()->json('data.id');

        return Client::findOrFail($id);
    }

    public function test_an_approved_payroll_and_a_paid_salary_keep_what_they_said(): void
    {
        $this->as('admin')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();
        $before = $this->payrollLine(4);
        $employee = Employee::findOrFail(4);

        $this->as('admin')->patchJson($this->api('employees/4'), [
            'employeeName' => 'Renamed Employee', 'department' => 'Financial / Accounting', 'salary' => 9999,
        ])->assertOk();

        $after = $this->payrollLine(4);
        foreach (['name', 'department', 'basic', 'gross', 'net'] as $field) {
            $this->assertSame($before[$field], $after[$field], $field.' changed on the approved payroll');
        }

        // Paid, then the bank account changes: the salary still says where it went.
        $account = FirmBankAccount::query()->firstOrCreate(['account_number' => '0100123456789'], ['bank_name' => 'Bank Muscat', 'account_name' => 'The Firm']);
        $this->as('admin')->postJson($this->api('payroll/pay'), ['month' => '2026-10', 'paidOn' => '2026-10-09', 'bankAccountId' => $account->id, 'reference' => 'TRF-001'])->assertOk();
        $salary = SalaryPayment::where('employee_id', 4)->where('month', 10)->where('year', 2026)->firstOrFail();
        $paidAccount = $employee->fresh()->account_number;

        $this->as('admin')->patchJson($this->api('employees/4'), ['bankName' => 'Other Bank', 'accountNumber' => '99887766'])->assertOk();

        $this->as('admin')->getJson($this->api('salaries/'.$salary->id))->assertOk()
            ->assertJsonPath('data.employee.accountNumber', $paidAccount)
            ->assertJsonPath('data.paidTo.name', $before['name'])
            ->assertJsonPath('data.paidTo.accountNumber', $paidAccount);
    }

    public function test_an_issued_invoice_keeps_the_client_it_was_raised_to(): void
    {
        $client = $this->client();
        $first = $client->firm_bank_account_id;
        $invoice = ClientInvoice::query()->create([
            'client_id' => $client->id, 'invoice_no' => 'INV-TEST-1', 'description' => 'Legal fees',
            'invoice_date' => '2026-08-01', 'amount' => 1500, 'paid_amount' => 1500,
        ]);
        $row = fn () => collect($this->as('admin')->getJson($this->api('invoices'))->assertOk()->json('data'))->firstWhere('id', $invoice->id);
        $before = $row();
        $other = FirmBankAccount::query()->create(['account_number' => '0200999888777', 'bank_name' => 'Bank Dhofar', 'account_name' => 'The Firm']);

        $this->as('admin')->patchJson($this->api('clients/'.$client->id), [
            'nameEn' => 'Renamed Client LLC', 'paymentTermsDays' => 90, 'firmBankAccountId' => $other->id,
        ])->assertOk();

        $after = $row();
        $this->assertSame($before['clientName'], $after['clientName']);
        $this->assertSame($before['dueDate'], $after['dueDate']);
        $this->assertSame($before['amount'], $after['amount']);
        // The payment stays in the account it went into.
        $this->assertSame($first, $invoice->fresh()->paid_into_account_id);
        $this->assertSame('Renamed Client LLC', $client->fresh()->displayName());
    }

    public function test_an_open_invoice_keeps_the_payment_terms_it_was_issued_with(): void
    {
        // Part IV 13-a: changing the client's terms leaves existing invoices alone.
        $client = $this->client();
        $this->as('admin')->patchJson($this->api('clients/'.$client->id), ['paymentTermsDays' => 30])->assertOk();
        $invoice = ClientInvoice::query()->create([
            'client_id' => $client->id, 'invoice_no' => 'INV-TEST-2', 'description' => 'Legal fees',
            'invoice_date' => '2026-08-01', 'amount' => 900, 'paid_amount' => 0,
        ]);
        $row = fn () => collect($this->as('admin')->getJson($this->api('invoices'))->assertOk()->json('data'))->firstWhere('id', $invoice->id);
        $this->assertSame(30, $row()['paymentTerms']);
        $this->assertSame('2026-08-31', $row()['dueDate']);

        $this->as('admin')->patchJson($this->api('clients/'.$client->id), ['paymentTermsDays' => 90])->assertOk();

        $this->assertSame(30, $row()['paymentTerms']);
        $this->assertSame('2026-08-31', $row()['dueDate']);
        // A new invoice takes the new terms.
        $next = ClientInvoice::query()->create([
            'client_id' => $client->id, 'invoice_no' => 'INV-TEST-3', 'description' => 'Legal fees',
            'invoice_date' => '2026-09-01', 'amount' => 900, 'paid_amount' => 0,
        ]);
        $this->assertSame(90, $next->paymentTerms());
    }

    public function test_every_profile_change_is_logged_with_who_and_when(): void
    {
        $employee = Employee::findOrFail(7);
        $this->as('admin')->patchJson($this->api('employees/7'), ['department' => 'Administrative'])->assertOk();
        $this->as('admin')->getJson($this->api('employees/7/history'))->assertOk()
            ->assertJsonPath('data.0.field', 'department')
            ->assertJsonPath('data.0.label', 'Department')
            ->assertJsonPath('data.0.from', $employee->department)
            ->assertJsonPath('data.0.to', 'Administrative')
            ->assertJsonPath('data.0.by', fn ($by) => filled($by))
            ->assertJsonPath('data.0.at', fn ($at) => filled($at));

        $client = $this->client();
        $this->as('admin')->patchJson($this->api('clients/'.$client->id), ['vatNo' => 'OM1100223344', 'vatRegistered' => true, 'vatExpiry' => '2027-12-31'])->assertOk();
        $labels = collect($this->as('admin')->getJson($this->api('clients/'.$client->id.'/history'))->assertOk()->json('data'))->pluck('label');
        $this->assertContains('VAT No.', $labels);

        $supplier = Supplier::where('name', 'Al Maha Properties')->firstOrFail();
        $this->as('admin')->patchJson($this->api("suppliers/$supplier->id"), ['phone' => '+968 2444 0000'])->assertOk();
        $this->as('admin')->getJson($this->api("suppliers/$supplier->id/history"))->assertOk()
            ->assertJsonPath('data.0.field', 'phone')
            ->assertJsonPath('data.0.to', '+968 2444 0000');

        // Saving without a change logs nothing.
        $count = count($this->as('admin')->getJson($this->api("suppliers/$supplier->id/history"))->json('data'));
        $this->as('admin')->patchJson($this->api("suppliers/$supplier->id"), ['phone' => '+968 2444 0000'])->assertOk();
        $this->assertCount($count, $this->as('admin')->getJson($this->api("suppliers/$supplier->id/history"))->json('data'));
    }

    public function test_the_history_is_read_by_whoever_can_open_the_profile(): void
    {
        // Aisha sees her own record, not a colleague's.
        $this->as('aisha')->getJson($this->api('employees/7/history'))->assertOk();
        $this->as('aisha')->getJson($this->api('employees/4/history'))->assertForbidden();
    }
}
