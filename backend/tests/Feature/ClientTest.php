<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use App\Models\FirmBankAccount;
use App\Services\Documents\Standard\TextExtractor;
use Database\Seeders\ClientInvoiceSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Clients, as the client's Clients sheets lay them out: Add New Client's six steps, the list and its cards. */
class ClientTest extends ApiTestCase
{
    private function bank(): FirmBankAccount
    {
        return FirmBankAccount::firstOrCreate(['account_number' => '0301-123456-001'], ['bank_name' => 'Bank Muscat', 'account_name' => 'Y & S Associates', 'iban' => 'OM810270301123456001', 'swift' => 'BMUSOMRX']);
    }

    private function company(array $overrides = []): array
    {
        return [
            'type' => 'Company', 'nameAr' => 'شركة النور للمقاولات', 'nameEn' => 'Al Noor Contracting LLC',
            'referenceNo' => '1010847265', 'referenceExpiry' => now()->addYear()->format('Y-m-d'),
            'languages' => ['Arabic', 'English'], 'emails' => ['client@alnoor.com'], 'phones' => ['+968 9123 4567'],
            'notifyEmail' => true, 'notifyWhatsapp' => true,
            'vatRegistered' => true, 'vatNo' => 'OM1100123456', 'vatExpiry' => now()->addYear()->format('Y-m-d'),
            'tin' => '201875421', 'tinExpiry' => now()->addYear()->format('Y-m-d'),
            'firmBankAccountId' => $this->bank()->id,
            'bankName' => 'Bank Dhofar', 'accountNo' => '0123456', 'iban' => 'OM0123', 'accountWithIban' => 'OM0123-0123456', 'swift' => 'BDOFOMRU',
            'contractType' => 'Standing Agreement',
            'contract' => ['name' => 'General Legal Services Agreement', 'contractNo' => 'CNT-001', 'effectiveDate' => '2026-01-01', 'expiryDate' => '2027-12-31'],
            'poaStatus' => 'Available', 'poaNo' => 'POA-2026-006', 'poaExpiry' => now()->addYears(2)->format('Y-m-d'), 'poaBranch' => 'All Branches',
            'conflictCheck' => ['result' => 'none'],
            ...$overrides,
        ];
    }

    public function test_finish_creates_the_client_with_its_contract_and_power_of_attorney(): void
    {
        $client = $this->as('admin')->postJson($this->api('clients'), $this->company())
            ->assertCreated()
            ->assertJsonPath('data.clientNo', 'CL-0001')
            ->assertJsonPath('data.name', 'Al Noor Contracting LLC')
            ->assertJsonPath('data.hasContract', true)
            ->assertJsonPath('data.hasPoa', true)
            ->assertJsonPath('data.firmBank.bankName', 'Bank Muscat')
            ->assertJsonPath('data.contracts.0.status', 'Active')
            ->json('data');

        // A company owes seven papers, none filed yet.
        $this->assertSame(7, $client['documentState']['required']);
        $this->assertSame('Incomplete', $client['documentState']['state']);
    }

    public function test_the_sheets_required_fields_are_asked_for(): void
    {
        $this->as('admin')->postJson($this->api('clients'), $this->company([
            'nameAr' => '', 'languages' => [], 'vatNo' => null, 'poaNo' => null,
        ]))->assertStatus(422)->assertJsonValidationErrors(['nameAr', 'languages', 'vatNo', 'poaNo']);

        // No VAT registration, no power of attorney, no contract: none of their details are asked.
        $this->as('admin')->postJson($this->api('clients'), $this->company([
            'vatRegistered' => false, 'vatNo' => null, 'vatExpiry' => null,
            'poaStatus' => 'Not Available', 'poaNo' => null, 'poaExpiry' => null, 'poaBranch' => null,
            'contractType' => 'No Contract Currently', 'contract' => null,
        ]))->assertCreated()->assertJsonPath('data.hasPoa', false)->assertJsonPath('data.hasContract', false);
    }

    public function test_only_management_adds_clients(): void
    {
        $this->as('aisha')->postJson($this->api('clients'), $this->company())->assertForbidden();
    }

    public function test_the_conflict_check_finds_a_client_on_record_even_cancelled(): void
    {
        $this->as('admin')->postJson($this->api('clients/conflict-check'), ['nameEn' => 'Al Noor Contracting', 'reference' => '1010847265'])
            ->assertOk()->assertJsonPath('data.result', 'none');

        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())->json('data.id');

        // Same CR number.
        $this->as('admin')->postJson($this->api('clients/conflict-check'), ['reference' => '1010847265'])
            ->assertJsonPath('data.result', 'previous')
            ->assertJsonPath('data.client.clientNo', 'CL-0001');
        // Same name, without "LLC".
        $this->as('admin')->postJson($this->api('clients/conflict-check'), ['nameEn' => 'AL NOOR CONTRACTING'])
            ->assertJsonPath('data.result', 'previous');

        $this->as('admin')->deleteJson($this->api('clients/'.$id))->assertNoContent();
        $this->as('admin')->postJson($this->api('clients/conflict-check'), ['nameAr' => 'شركة النور للمقاولات'])
            ->assertJsonPath('data.result', 'previous')
            ->assertJsonPath('data.client.status', 'Cancelled')
            ->assertJsonPath('data.client.cancelledAt', now()->format('Y-m-d'));
    }

    public function test_papers_are_filed_and_count_towards_the_documents_status(): void
    {
        Storage::fake('local');
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company(['type' => 'Other Entity']))->json('data.id');

        foreach (['Commercial Registration', 'Power of Attorney', 'Contract'] as $type) {
            $this->as('admin')->post($this->api('clients/'.$id.'/documents'), ['type' => $type, 'file' => UploadedFile::fake()->create('paper.pdf', 50, 'application/pdf')], ['Accept' => 'application/json'])
                ->assertCreated();
        }
        $this->as('admin')->getJson($this->api('clients/'.$id))
            ->assertJsonPath('data.documentState.filed', 3)
            ->assertJsonPath('data.documentState.missing', ['Bank Account Confirmation Letter'])
            ->assertJsonPath('data.documentState.state', 'Incomplete');

        $this->as('admin')->post($this->api('clients/'.$id.'/documents'), [
            'type' => 'Bank Account Confirmation Letter', 'expiry' => now()->addDays(10)->format('Y-m-d'),
            'file' => UploadedFile::fake()->create('bank.pdf', 50, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated();
        $this->as('admin')->getJson($this->api('clients/'.$id))->assertJsonPath('data.documentState.state', 'Expiring Soon');
    }

    public function test_contracts_are_general_or_case_specific_with_their_copy_and_status(): void
    {
        Storage::fake('local');
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())
            ->assertJsonPath('data.contracts.0.kind', 'General')
            ->json('data.id');

        // The contract's copy filed afterwards becomes the copy of the contract.
        $this->as('admin')->post($this->api('clients/'.$id.'/documents'), ['type' => 'Contract', 'file' => UploadedFile::fake()->create('contract.pdf', 50, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertCreated();
        $general = $this->as('admin')->getJson($this->api('clients/'.$id))->json('data.contracts.0');
        $this->assertStringEndsWith('/download', $general['document']['downloadPath']);
        $this->as('admin')->get($this->api($general['document']['downloadPath']))->assertOk();

        // A case-specific contract, filed with its copy; closed with its case.
        $case = $this->as('admin')->post($this->api('clients/'.$id.'/contracts'), [
            'kind' => 'Case-Specific', 'fileNo' => 'M6549', 'party' => 'Ahmed Said Al Balushi', 'name' => 'Engagement - M6549',
            'signingDate' => '2026-12-03', 'file' => UploadedFile::fake()->create('m6549.pdf', 50, 'application/pdf'),
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.kind', 'Case-Specific')
            ->assertJsonPath('data.registrationDate', '2026-12-03')
            ->assertJsonPath('data.status', 'Active')
            ->json('data');
        $this->assertNotNull($case['document']['downloadPath']);

        $this->as('admin')->patchJson($this->api('clients/'.$id.'/contracts/'.$case['id']), [
            'kind' => 'Case-Specific', 'fileNo' => 'M6549', 'name' => 'Engagement - M6549', 'caseClosedAt' => '2026-12-04',
        ])->assertOk()->assertJsonPath('data.status', 'Closed');

        $this->as('admin')->postJson($this->api('clients/'.$id.'/contracts'), ['name' => 'Old retainer', 'expiryDate' => '2025-12-01'])
            ->assertJsonPath('data.kind', 'General')
            ->assertJsonPath('data.status', 'Expired');
    }

    public function test_cases_are_empty_until_their_module_keeps_them(): void
    {
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())
            ->assertJsonPath('data.invoiceTotals.unpaidCount', 0)
            ->assertJsonPath('data.caseTotals.total', 0)
            ->json('data.id');
        $this->as('admin')->getJson($this->api('clients/'.$id.'/cases'))->assertOk()->assertJsonPath('data', [])->assertJsonPath('meta.executionOrders', 0);
        $this->as('admin')->getJson($this->api('clients/'.$id.'/invoices'))->assertOk()->assertJsonPath('data', []);
    }

    public function test_invoices_are_paid_or_unpaid_with_a_part_paid_one_unpaid_for_its_balance(): void
    {
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())->json('data.id');
        $this->seed(ClientInvoiceSeeder::class);

        $rows = $this->as('admin')->getJson($this->api('clients/'.$id.'/invoices'))->assertOk()->json('data');
        $this->assertCount(8, $rows);
        $partPaid = collect($rows)->firstWhere('amount', '2500.000');
        $this->assertSame('650.000', $partPaid['unpaid']);
        $this->assertNotEmpty($partPaid['fileNo']);

        $this->as('admin')->getJson($this->api('clients/'.$id))
            ->assertJsonPath('data.invoiceTotals.paidCount', 3)
            // Collected: the three settled (2,850) and the 1,850 paid on the part-paid one.
            ->assertJsonPath('data.invoiceTotals.paidAmount', 4700)
            ->assertJsonPath('data.invoiceTotals.unpaidCount', 5)
            ->assertJsonPath('data.invoiceTotals.unpaidAmount', 4200);
    }

    public function test_a_client_can_be_made_inactive_only_with_a_reason_kept_in_its_history(): void
    {
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())->json('data.id');

        // Part II 7.1: no reason, no change.
        $this->as('admin')->patchJson($this->api('clients/'.$id), ['status' => 'Inactive'])
            ->assertUnprocessable()->assertJsonValidationErrors('statusReason');

        $this->as('admin')->patchJson($this->api('clients/'.$id), ['status' => 'Inactive', 'statusReason' => 'Engagement ended'])
            ->assertOk()
            ->assertJsonPath('data.status', 'Inactive')
            ->assertJsonPath('data.inactiveSince', now()->format('Y-m-d'));
        $this->assertSame(1, Client::where('status', 'Inactive')->count());

        $this->as('admin')->patchJson($this->api('clients/'.$id), ['status' => 'Active', 'statusReason' => 'New matter'])->assertOk();

        // Part II 7.2: both changes kept - why, by whom, when - newest first.
        $this->as('admin')->getJson($this->api('clients/'.$id.'/status-check'))
            ->assertOk()
            ->assertJsonCount(2, 'data.history')
            ->assertJsonPath('data.history.0.to', 'Active')
            ->assertJsonPath('data.history.0.reason', 'New matter')
            ->assertJsonPath('data.history.1.to', 'Inactive')
            ->assertJsonPath('data.history.1.reason', 'Engagement ended')
            ->assertJsonPath('data.history.1.by', User::where('email', 'admin@sadeed.om')->value('name'));
    }

    public function test_the_status_check_warns_of_unpaid_invoices_and_valid_contracts(): void
    {
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())->json('data.id');
        $this->seed(ClientInvoiceSeeder::class);
        $this->as('admin')->postJson($this->api('clients/'.$id.'/contracts'), ['name' => 'Retainer', 'expiryDate' => '2027-12-01'])->assertCreated();
        $this->as('admin')->postJson($this->api('clients/'.$id.'/contracts'), ['name' => 'Old retainer', 'expiryDate' => '2025-12-01'])->assertCreated();

        $open = collect($this->as('admin')->getJson($this->api('clients/'.$id.'/status-check'))->assertOk()->json('data.open'));
        // The seed's five unpaid invoices (4,200 OMR), and the contracts still
        // in force - the expired retainer not among them.
        $this->assertSame(5, $open->firstWhere('key', 'invoices')['count']);
        $this->assertSame('4,200.000 OMR unpaid', $open->firstWhere('key', 'invoices')['detail']);
        $inForce = Client::find($id)->contracts()->where(fn ($q) => $q->whereNull('expiry_date')->orWhere('expiry_date', '>=', now()->toDateString()))->count();
        $this->assertSame(Client::find($id)->contracts()->count() - 1, $inForce);
        $this->assertSame($inForce, $open->firstWhere('key', 'contracts')['count']);
    }

    public function test_a_commercial_registration_is_read_into_the_fields(): void
    {
        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => "Commercial Registration Certificate\nRegistration Details\nRegistration Number 1036920 رقم السجل\n( فرع عمان الرئيسي )فرع عمان- بنك ابوظبي الأول\nRegistration Name اسم السجل\nFIRST ABU DHABI BANK (Oman Branch)\nLegal Type Foreign Company Branch فرع شركة أجنبية الشكل القانوني\nE-mail - بريد إلكتروني Mobile - هاتف نقال\ncustomersupport.oman@bankfab.com 968 92136151 100 303\nFiscal Year End Registration Date 28/07/1976 تاريخ التسجيل\nRegister Status Active Expiry Date 14/07/2026 انتهاء الصلاحية\n", 'mrzText' => '', 'method' => 'pdf-text'];
            }
        });

        $this->as('admin')->post($this->api('clients/papers/read'), ['file' => UploadedFile::fake()->create('cr.pdf', 60, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.typeKey', 'cr')
            ->assertJsonPath('data.fields.referenceNo.value', '1036920')
            ->assertJsonPath('data.fields.nameEn.value', 'FIRST ABU DHABI BANK (Oman Branch)')
            ->assertJsonPath('data.fields.nameAr.value', 'بنك ابوظبي الأول - فرع عمان (فرع عمان الرئيسي)')
            ->assertJsonPath('data.fields.type.value', 'Company')
            ->assertJsonPath('data.fields.referenceExpiry.value', '2026-07-14')
            ->assertJsonPath('data.fields.phones.value', ['+968 9213 6151']);
    }

    public function test_a_power_of_attorney_is_read_into_the_fields(): void
    {
        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => "التاريخ1446 / 7 / 14 :\nالموافق2025/01/14 :\nتاريخ إنتهاء الوكالة\n250301009718\n2030/1/12\nوكالة محاماة\n8336718 الرقم المدني الجنسية عمان علي بن قاسم بن محمد اللواتي الطرف الأول\nمدير مفوض بنك ابوظبي الأول -فرع شركة أجنبية سجل تجاري رقم1036920 / الصفة\nويسري العمل بهذه الوكالة داخل سلطنة عمان حتى تاريخ .2030/1/12\n", 'mrzText' => '', 'method' => 'pdf-text'];
            }
        });

        $this->as('admin')->post($this->api('clients/papers/read'), ['file' => UploadedFile::fake()->create('poa.pdf', 60, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.typeKey', 'poa')
            ->assertJsonPath('data.fields.poaNo.value', '250301009718')
            ->assertJsonPath('data.fields.poaExpiry.value', '2030-01-12')
            ->assertJsonPath('data.fields.poaBranch.value', 'All Branches')
            ->assertJsonPath('data.fields.referenceNo.value', '1036920');
    }
}
