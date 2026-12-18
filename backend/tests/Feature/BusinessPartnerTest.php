<?php

namespace Tests\Feature;

use App\Models\EntitlementRequest;
use App\Models\Supplier;
use App\Services\Documents\Standard\PartnerPaperReader;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Business Partners: suppliers, service providers, CSR partners and government entities, their papers and what was paid to them. */
class BusinessPartnerTest extends ApiTestCase
{
    private function vendor(array $overrides = []): array
    {
        return [
            'partnerType' => 'Supplier', 'category' => 'IT & Technology', 'name' => 'Waleed LLC',
            'commercialRegistration' => '1999001', 'taxIdentificationNumber' => '8001234', 'vatNumber' => 'OM1100999001',
            'bank' => 'Bank Muscat', 'accountNumber' => '0301 2345 6789', 'iban' => 'OM81 0270 0301 2345 6789 000',
            'swift' => 'BMUSOMRX', 'accountHolderName' => 'Waleed LLC', 'communicationLanguage' => 'Arabic, English',
            'phone' => '+968 9123 4567', 'email' => 'info@waleed.om', 'notes' => 'Laptops and support.',
            ...$overrides,
        ];
    }

    public function test_existing_suppliers_are_classed_and_numbered_as_partners(): void
    {
        $this->as('admin')->getJson($this->api('suppliers?perPage=100'))
            ->assertOk()
            ->assertJsonPath('data.0.partnerType', 'Service Provider')
            ->assertJsonPath('data.0.supplierNo', 'BP-0001')
            ->assertJsonStructure(['data' => [['documents', 'paymentsTotal', 'pendingCount', 'pendingAmount']]]);
    }

    public function test_a_vendor_is_added_with_its_bank_and_language(): void
    {
        $this->as('admin')->postJson($this->api('suppliers'), $this->vendor())
            ->assertCreated()
            ->assertJsonPath('data.partnerType', 'Supplier')
            ->assertJsonPath('data.supplierNo', 'BP-0017')
            ->assertJsonPath('data.iban', 'OM81 0270 0301 2345 6789 000')
            ->assertJsonPath('data.swift', 'BMUSOMRX')
            ->assertJsonPath('data.accountHolderName', 'Waleed LLC')
            ->assertJsonPath('data.communicationLanguage', 'Arabic, English')
            ->assertJsonPath('data.notes', 'Laptops and support.')
            ->assertJsonPath('data.documents', []);
    }

    public function test_each_type_asks_for_its_own_details(): void
    {
        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Supplier'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category', 'name', 'bank', 'accountNumber', 'iban', 'accountHolderName', 'communicationLanguage'])
            ->assertJsonMissingValidationErrors(['commercialRegistration', 'swift', 'phone', 'email']);

        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'CSR Partner'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category', 'name', 'bank', 'accountNumber', 'accountHolderName'])
            ->assertJsonMissingValidationErrors(['iban', 'communicationLanguage']);

        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Government'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name'])
            ->assertJsonMissingValidationErrors(['category', 'bank', 'accountNumber', 'iban']);

        // A service provider is asked for what a supplier is.
        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Service Provider'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['category', 'name', 'bank', 'accountNumber', 'iban', 'accountHolderName', 'communicationLanguage']);

        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Vendor'])
            ->assertUnprocessable()->assertJsonValidationErrors(['partnerType']);

        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Partner'])
            ->assertUnprocessable()->assertJsonValidationErrors(['partnerType']);

        $this->as('admin')->postJson($this->api('suppliers'), $this->vendor(['notes' => str_repeat('x', 501)]))
            ->assertUnprocessable()->assertJsonValidationErrors(['notes']);
    }

    public function test_a_csr_partner_and_a_government_entity_keep_only_their_own_fields(): void
    {
        $this->as('admin')->postJson($this->api('suppliers'), [
            'partnerType' => 'CSR Partner', 'category' => 'Charity Organization', 'name' => 'Al Noor Charity Organization',
            'bank' => 'Bank Dhofar', 'accountHolderName' => 'Al Noor Charity', 'accountNumber' => '0101 5555 6666',
            'commercialRegistration' => '1234567', 'communicationLanguage' => 'Arabic',
        ])->assertCreated()
            ->assertJsonPath('data.partnerType', 'CSR Partner')
            ->assertJsonPath('data.category', 'Charity Organization')
            ->assertJsonPath('data.commercialRegistration', null)
            ->assertJsonPath('data.communicationLanguage', null);

        $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Government', 'name' => 'Ministry of Labour'])
            ->assertCreated()
            ->assertJsonPath('data.partnerType', 'Government')
            ->assertJsonPath('data.category', null)
            ->assertJsonPath('data.bank', null);

        $this->as('admin')->getJson($this->api('suppliers?type=Government'))
            ->assertOk()->assertJsonCount(3, 'data') // with the seeded Tax Authority and Ministry of Commerce
            ->assertJsonFragment(['name' => 'Ministry of Labour']);
    }

    public function test_a_change_cannot_empty_a_required_field(): void
    {
        $id = $this->as('admin')->postJson($this->api('suppliers'), $this->vendor())->json('data.id');

        $this->as('admin')->patchJson($this->api("suppliers/$id"), ['partnerType' => 'Supplier', 'iban' => ''])
            ->assertUnprocessable()->assertJsonValidationErrors(['iban']);
        $this->as('admin')->patchJson($this->api("suppliers/$id"), ['partnerType' => 'Supplier', 'email' => 'sales@waleed.om'])
            ->assertOk()->assertJsonPath('data.email', 'sales@waleed.om')->assertJsonPath('data.iban', 'OM81 0270 0301 2345 6789 000');
    }

    public function test_papers_are_filed_by_the_types_the_partner_is_asked_for(): void
    {
        Storage::fake('local');
        $vendor = $this->as('admin')->postJson($this->api('suppliers'), $this->vendor())->json('data.id');
        $government = $this->as('admin')->postJson($this->api('suppliers'), ['partnerType' => 'Government', 'name' => 'Tax Office'])->json('data.id');

        $document = $this->as('admin')->post($this->api("suppliers/$vendor/documents"), [
            'type' => 'Commercial Registration', 'file' => UploadedFile::fake()->create('cr.pdf', 200, 'application/pdf'), 'expiry' => '2027-01-31',
        ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('data.type', 'Commercial Registration')
            ->assertJsonPath('data.expiry', '2027-01-31')
            ->assertJsonPath('data.downloadPath', "suppliers/$vendor/documents/1/download")
            ->assertJsonMissingPath('data.filePath')
            ->json('data');

        $this->as('admin')->get($this->api($document['downloadPath']))->assertOk();
        $this->as('admin')->getJson($this->api('suppliers?search=Waleed'))->assertJsonPath('data.0.documents.0.fileName', 'cr.pdf');

        // A government entity is asked only for its bank letter.
        $this->as('admin')->post($this->api("suppliers/$government/documents"), [
            'type' => 'Commercial Registration', 'file' => UploadedFile::fake()->create('cr.pdf', 10, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors(['type']);

        $this->as('aisha')->post($this->api("suppliers/$vendor/documents"), [
            'type' => 'Passport', 'file' => UploadedFile::fake()->create('p.pdf', 10, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertForbidden();
    }

    public function test_every_kind_of_partner_may_file_its_logo(): void
    {
        Storage::fake('local');
        foreach ([$this->vendor(), [
            'partnerType' => 'CSR Partner', 'category' => 'Charity Organization', 'name' => 'Al Noor Charity Organization',
            'bank' => 'Bank Dhofar', 'accountHolderName' => 'Al Noor Charity', 'accountNumber' => '0101 5555 6666',
        ], ['partnerType' => 'Government', 'name' => 'Tax Office']] as $partner) {
            $id = $this->as('admin')->postJson($this->api('suppliers'), $partner)->json('data.id');
            $this->as('admin')->post($this->api("suppliers/$id/documents"), [
                'type' => 'Logo', 'file' => UploadedFile::fake()->image('logo.png', 300, 120),
            ], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('data.type', 'Logo');
        }
    }

    public function test_payments_and_pending_requests_are_counted_from_the_claims_that_name_it(): void
    {
        $pharmacy = Supplier::where('name', 'Muscat Pharmacy LLC')->firstOrFail();
        $claims = EntitlementRequest::where('supplier_id', $pharmacy->id)->get();
        $paid = $claims->filter(fn ($r) => $r->status->value === 'Paid')->sum(fn ($r) => $r->grantedAmount());
        $pending = $claims->filter(fn ($r) => in_array($r->status, Supplier::PENDING, true));

        $this->as('admin')->getJson($this->api('suppliers?search=Muscat Pharmacy'))
            ->assertOk()
            ->assertJsonPath('data.0.paymentsTotal', round($paid, 3))
            ->assertJsonPath('data.0.pendingCount', $pending->count());

        $this->as('admin')->getJson($this->api("suppliers/$pharmacy->id/transactions"))
            ->assertOk()
            ->assertJsonCount($claims->count(), 'data')
            ->assertJsonStructure(['data' => [['requestNo', 'type', 'employee', 'invoiceNo', 'date', 'amount', 'status']]]);
    }

    public function test_the_papers_are_read_into_the_partner_fields(): void
    {
        $reader = app(PartnerPaperReader::class);

        $vat = $reader->readText("Tax Authority\nVAT Registration Certificate\nVAT Registration Number: OM1100999001\nExpiry Date: 31/12/2027");
        $this->assertSame('VAT Certificate', $vat['type']);
        $this->assertSame('OM1100999001', $vat['fields']['vatNumber']['value']);
        $this->assertSame('2027-12-31', $vat['expiry']);

        $bank = $reader->readText("Bank Muscat\nAccount Confirmation\nAccount Holder: Waleed LLC\nAccount Number: 0301 2345 6789\nIBAN: OM81 0270 0301 2345 6789 000\nSWIFT: BMUSOMRX");
        $this->assertSame('Bank Account Confirmation', $bank['type']);
        $this->assertSame('Bank Muscat', $bank['fields']['bank']['value']);
        $this->assertSame('0301 2345 6789', $bank['fields']['accountNumber']['value']);
        $this->assertSame('BMUSOMRX', $bank['fields']['swift']['value']);
        $this->assertSame('Waleed LLC', $bank['fields']['accountHolderName']['value']);
        $this->assertStringStartsWith('OM81 0270', $bank['fields']['iban']['value']);

        $tax = $reader->readText("Tax Card\nTax Identification Number: 8001234", 'Tax Registration Certificate');
        $this->assertSame('8001234', $tax['fields']['taxIdentificationNumber']['value']);
    }
}
