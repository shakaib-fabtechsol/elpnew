<?php

namespace Tests\Feature;

use App\Models\FirmBranch;
use App\Models\FirmDocument;
use App\Models\FirmPartner;
use App\Services\Documents\Standard\TextExtractor;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class FirmProfileTest extends ApiTestCase
{
    private function payload(array $overrides = []): array
    {
        return [
            'companyType' => 'Company',
            'nameEn' => 'Al Yahyaei & Partners Law Firm',
            'tradeName' => 'Y&S Associates',
            'nameAr' => 'اليحيائي وشركاؤه للمحاماة',
            'mojLicenseNo' => 'MOJ-2010-0447',
            'mojLicenseExpiry' => '2027-04-03',
            'mainPhone' => '+968 24 567 890',
            'mainEmail' => 'info@alyahyaei.com',
            'crNumber' => '1234567',
            'crExpiry' => '2027-04-03',
            'taxRegistrationNo' => 'TAX-987654',
            'taxExpiry' => '2027-08-15',
            'vatRegistrationNo' => 'VAT-1002345678',
            'vatExpiry' => '2027-08-15',
            'chamberNo' => 'CH-556677',
            'chamberExpiry' => '2027-12-31',
            'partners' => [
                ['name' => 'Mohammed Al Yahyaei', 'nationality' => 'Omani', 'idNumber' => '01234567', 'ownershipPercent' => 60, 'active' => true],
                ['name' => 'Ahmed Al Balushi', 'nationality' => 'Omani', 'idNumber' => '07654321', 'ownershipPercent' => 40, 'active' => true],
            ],
            'branches' => [
                ['id' => 1, 'name' => 'Muscat Branch', 'manager' => 'Salim Al Saadi', 'location' => 'Muscat', 'phone' => '+968 24 111 222', 'email' => 'muscat@alyahyaei.com', 'active' => true],
                ['name' => 'Nizwa Branch', 'manager' => 'Said Al Hinai', 'location' => 'Nizwa', 'phone' => '+968 25 444 555', 'email' => 'nizwa@alyahyaei.com', 'active' => true],
            ],
            ...$overrides,
        ];
    }

    public function test_everyone_reads_the_firm_with_its_branches(): void
    {
        $this->as('aisha')->getJson($this->api('firm'))
            ->assertOk()
            ->assertJsonPath('data.nameEn', 'YANDS')
            ->assertJsonPath('data.companyType', 'Law Firm')
            ->assertJsonCount(3, 'data.branches')
            ->assertJsonPath('data.branches.0.branchNumber', 1)
            ->assertJsonPath('data.branches.1.name', 'Salalah')
            ->assertJsonPath('data.partners', []);
    }

    public function test_management_saves_the_three_steps_together(): void
    {
        $this->as('admin')->putJson($this->api('firm'), $this->payload())
            ->assertOk()
            ->assertJsonPath('data.companyType', 'Company')
            ->assertJsonPath('data.nameEn', 'Al Yahyaei & Partners Law Firm')
            ->assertJsonPath('data.vatExpiry', '2027-08-15')
            ->assertJsonPath('data.chamberNo', 'CH-556677')
            ->assertJsonCount(2, 'data.partners')
            ->assertJsonPath('data.partners.0.ownershipPercent', 60)
            ->assertJsonPath('data.branches.0.name', 'Muscat Branch')
            ->assertJsonPath('data.branches.0.manager', 'Salim Al Saadi')
            // Added with the next number; the branches left off stay.
            ->assertJsonCount(4, 'data.branches')
            ->assertJsonPath('data.branches.3.branchNumber', 4)
            ->assertJsonPath('data.branches.3.name', 'Nizwa Branch');

        // A partner left off the list is no longer one.
        $first = FirmPartner::orderBy('id')->first();
        $this->as('admin')->putJson($this->api('firm'), $this->payload([
            'partners' => [['id' => $first->id, 'name' => $first->name, 'ownershipPercent' => 100, 'active' => true]],
            'branches' => [],
        ]))->assertOk()->assertJsonCount(1, 'data.partners')->assertJsonPath('data.partners.0.ownershipPercent', 100);
        $this->assertSame(4, FirmBranch::count());
    }

    public function test_required_fields_shares_and_rights_are_checked(): void
    {
        $this->as('admin')->putJson($this->api('firm'), $this->payload(['mainPhone' => null, 'mainEmail' => 'not-an-email', 'companyType' => 'Shop']))
            ->assertUnprocessable()->assertJsonValidationErrors(['mainPhone', 'mainEmail', 'companyType']);

        $this->as('admin')->putJson($this->api('firm'), $this->payload([
            'partners' => [['name' => 'A', 'ownershipPercent' => 70], ['name' => 'B', 'ownershipPercent' => 40]],
        ]))->assertUnprocessable()->assertJsonValidationErrors('partners');

        $this->as('accounts')->putJson($this->api('firm'), $this->payload())->assertForbidden();
    }

    public function test_a_paper_is_filed_on_its_card_and_replaces_the_one_before(): void
    {
        Storage::fake('local');
        $upload = fn (string $name) => $this->as('admin')->post($this->api('firm/documents'), [
            'type' => 'cr', 'file' => UploadedFile::fake()->create($name, 40, 'application/pdf'),
        ], ['Accept' => 'application/json']);

        $old = $upload('cr-old.pdf')->assertCreated()->json('data.id');
        $id = $upload('cr-new.pdf')->assertCreated()->assertJsonPath('data.fileName', 'cr-new.pdf')->json('data.id');
        // Part II 9: the one before is kept, as an earlier version.
        $this->assertSame(1, FirmDocument::where('type', 'cr')->current()->count());
        $this->assertSame($id, FirmDocument::find($old)->replaced_by_id);

        $this->as('aisha')->get($this->api("firm/documents/$id/download"))->assertOk();
        $this->as('aisha')->get($this->api("firm/documents/$old/download"))->assertOk();
        $this->as('aisha')->getJson($this->api('firm'))
            ->assertJsonPath('data.documents.0.replacedById', $id)
            ->assertJsonPath('data.documents.1.downloadPath', "firm/documents/$id/download")
            ->assertJsonPath('data.documents.1.replacedById', null);

        $this->as('admin')->post($this->api('firm/documents'), ['type' => 'logo', 'file' => UploadedFile::fake()->create('logo.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertUnprocessable();
    }

    public function test_a_cr_and_a_vat_certificate_are_read_into_the_fields(): void
    {
        $text = "Commercial Registration Certificate\nRegistration Details\nRegistration Number 1036920 رقم السجل\nRegistration Name اسم السجل\nAL YAHYAEI LAW FIRM\nRegister Status Active Expiry Date 14/07/2027 انتهاء الصلاحية\ninfo@alyahyaei.com\n";
        $this->app->instance(TextExtractor::class, new class($text) extends TextExtractor
        {
            public function __construct(private string $text) {}

            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => $this->text, 'mrzText' => '', 'method' => 'pdf-text'];
            }
        });

        $this->as('admin')->post($this->api('firm/papers/read'), ['file' => UploadedFile::fake()->create('cr.pdf', 60, 'application/pdf'), 'typeKey' => 'cr'], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.typeKey', 'cr')
            ->assertJsonPath('data.fields.crNumber.value', '1036920')
            ->assertJsonPath('data.fields.nameEn.value', 'AL YAHYAEI LAW FIRM')
            ->assertJsonPath('data.fields.crExpiry.value', '2027-07-14')
            ->assertJsonPath('data.fields.mainEmail.value', 'info@alyahyaei.com');

        $vat = "Tax Authority\nValue Added Tax Registration Certificate\nVAT Registration Number: OM1100012345\nExpiry Date: 15/08/2027\n";
        $this->app->instance(TextExtractor::class, new class($vat) extends TextExtractor
        {
            public function __construct(private string $text) {}

            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => $this->text, 'mrzText' => '', 'method' => 'pdf-text'];
            }
        });

        $this->as('admin')->post($this->api('firm/papers/read'), ['file' => UploadedFile::fake()->create('vat.pdf', 60, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.typeKey', 'vat')
            ->assertJsonPath('data.fields.vatRegistrationNo.value', 'OM1100012345')
            ->assertJsonPath('data.fields.vatExpiry.value', '2027-08-15');
    }

    /** Part II 11: the display name is the firm's own choice, kept apart from the legal name. */
    public function test_firm_branding_display_names_are_kept_apart_from_the_legal_name(): void
    {
        $this->as('admin')->putJson($this->api('firm'), $this->payload(['displayNameEn' => 'Al Yahyaei Law', 'displayNameAr' => 'اليحيائي للمحاماة']))
            ->assertOk()
            ->assertJsonPath('data.nameEn', 'Al Yahyaei & Partners Law Firm')
            ->assertJsonPath('data.displayNameEn', 'Al Yahyaei Law')
            ->assertJsonPath('data.displayNameAr', 'اليحيائي للمحاماة');

        // Everyone signed in reads it: it heads every page of the workspace.
        $this->as('aisha')->getJson($this->api('firm'))->assertOk()->assertJsonPath('data.displayNameEn', 'Al Yahyaei Law');

        // Cleared, the header falls back to the legal name.
        $this->as('admin')->putJson($this->api('firm'), $this->payload(['displayNameEn' => null, 'displayNameAr' => null]))
            ->assertOk()->assertJsonPath('data.displayNameEn', null);

        $this->as('admin')->putJson($this->api('firm'), $this->payload(['displayNameEn' => str_repeat('x', 161)]))
            ->assertUnprocessable()->assertJsonValidationErrors('displayNameEn');
    }
}
