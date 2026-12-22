<?php

namespace Tests\Feature;

use App\Models\EmployeePermission;
use App\Models\FirmBankAccount;
use App\Models\PayrollAccessEvent;
use App\Models\PayrollLine;
use App\Models\User;
use App\Services\Permissions\PermissionCatalog;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Payroll security and audit (Part V 19.17): correcting and exporting are
 * permissions of their own, payment papers are kept encrypted, and every
 * export and download is on the payroll's record.
 */
class PayrollSecurityTest extends ApiTestCase
{
    private function approved(): void
    {
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();
    }

    /** Aisha (a lawyer) given exactly these grants. */
    private function aishaWith(array $grants): void
    {
        $aisha = User::where('email', 'aisha@sadeed.om')->firstOrFail();
        EmployeePermission::updateOrCreate(['employee_id' => $aisha->employee_id], ['template' => 'staff', 'grants' => $grants, 'scope' => 'all', 'departments' => []]);
    }

    public function test_correcting_and_exporting_are_permissions_of_their_own(): void
    {
        $modules = PermissionCatalog::modules();
        $this->assertSame(['edit'], $modules['payrollCorrections'][2]);
        $this->assertSame(['view'], $modules['payrollExports'][2]);
        $accounting = PermissionCatalog::template('accounting')['grants'];
        $this->assertContains('payrollExports.view', $accounting);
        $this->assertNotContains('payrollCorrections.edit', $accounting);

        $this->approved();
        // Approving does not carry correcting with it.
        $this->aishaWith(['salaries.view', 'salaries.approve']);
        $this->as('aisha')->postJson($this->api('payroll/reopen'), ['month' => '2026-10', 'reason' => 'Wrong allowance'])->assertForbidden();
        $this->as('accounts')->postJson($this->api('payroll/reopen'), ['month' => '2026-10', 'reason' => 'Wrong allowance'])->assertForbidden();

        $this->aishaWith(['salaries.view', 'payrollCorrections.edit']);
        $this->as('aisha')->postJson($this->api('payroll/reopen'), ['month' => '2026-10', 'reason' => 'Wrong allowance'])->assertOk()
            ->assertJsonPath('data.status', 'Draft');

        // Viewing does not carry exporting with it.
        $this->as('aisha')->postJson($this->api('payroll/exported'), ['month' => '2026-10', 'scope' => 'all', 'rows' => 5])->assertForbidden();
        $this->assertSame(0, PayrollAccessEvent::count());
    }

    public function test_every_export_is_on_the_payrolls_record(): void
    {
        $this->approved();
        $this->as('accounts')->postJson($this->api('payroll/exported'), ['month' => '2026-10', 'scope' => 'view', 'rows' => 3])->assertOk();

        $history = collect($this->as('accounts')->getJson($this->api('payroll?month=2026-10'))->assertOk()->json('data.history'));
        $export = $history->firstWhere('action', 'Exported to Excel');
        $this->assertSame('Current view · 3 rows', $export['note']);
        $this->assertSame(User::where('email', 'accounts@sadeed.om')->value('name'), $export['by']);
        // Newest first, beside what was done to the payroll.
        $this->assertSame($history->pluck('at')->sortDesc()->values()->all(), $history->pluck('at')->all());
        $this->assertNotNull($history->firstWhere('action', 'Approved - figures locked'));
    }

    public function test_a_payment_document_is_kept_encrypted_and_each_download_recorded(): void
    {
        Storage::fake('local');
        $this->approved();
        $account = FirmBankAccount::create(['bank_name' => 'Bank Dhofar', 'account_name' => 'The Firm Payroll', 'account_number' => '0200555444321']);
        $pdf = '%PDF-1.4 salary transfer letter';
        $this->as('accounts')->post($this->api('payroll/pay'), [
            'month' => '2026-10', 'paidOn' => '2026-10-09', 'bankAccountId' => $account->id, 'reference' => 'TRF-001',
            'document' => UploadedFile::fake()->createWithContent('letter.pdf', $pdf),
        ], ['Accept' => 'application/json'])->assertOk();

        $line = PayrollLine::whereNotNull('payment_document')->firstOrFail();
        $this->assertStringEndsWith('.enc', $line->payment_document);
        $this->assertStringNotContainsString('salary transfer letter', Storage::disk('local')->get($line->payment_document));

        $download = $this->as('accounts')->get($this->api('payroll/lines/'.$line->id.'/document'))->assertOk();
        $this->assertSame($pdf, $download->streamedContent());
        $this->assertStringContainsString('payroll-2026-10-payment.pdf', $download->headers->get('content-disposition'));
        $event = PayrollAccessEvent::firstOrFail();
        $this->assertSame(['2026-10', 'Downloaded'], [$event->month, $event->action]);

        // Without the export permission, no download.
        $this->aishaWith(['salaries.view']);
        $this->as('aisha')->get($this->api('payroll/lines/'.$line->id.'/document'))->assertForbidden();
        $this->assertSame(1, PayrollAccessEvent::count());
    }
}
