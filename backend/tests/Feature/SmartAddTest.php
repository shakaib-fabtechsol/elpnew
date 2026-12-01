<?php

namespace Tests\Feature;

use App\Services\Documents\Standard\TextExtractor;
use Illuminate\Http\UploadedFile;

/** Smart Add: all the papers dropped in at once, and the record they are for. */
class SmartAddTest extends ApiTestCase
{
    /** Each fake file reads as the text named by its file name. */
    public const TEXTS = [
        'cv.pdf' => "CURRICULUM VITAE\nSalim Al Busaidi\nEducation\nBachelor of Law\nExperience\nLawyer 2015 - 2026\n",
        'id.jpg' => "SULTANATE OF OMAN\nCIVIL ID CARD\nName\nSalim Hamad Al Busaidi\nCivil ID No. 1234567\nDate of Birth 01/01/1990\nExpiry Date 01/01/2030\n",
        'cr.pdf' => "Commercial Registration Certificate\nRegistration Number 1036920\nRegistration Name\nAL NOOR TRADING\n",
        'poa.pdf' => "وكالة محاماة\nتاريخ إنتهاء الوكالة\n250301009718\n2030/1/12\nسجل تجاري رقم1036920\n",
        'bill.pdf' => "MEDICAL INVOICE\nAl Noor Medical Center Invoice No. MED-778\nInvoice Date 01/11/2026\n1 Medical consultation 1 15.000 15.000\nTotal 15.000\n",
    ];

    private function classify(array $names): array
    {
        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => SmartAddTest::TEXTS[$file->getClientOriginalName()], 'mrzText' => '', 'method' => 'pdf-text'];
            }
        });
        $files = array_map(fn ($name) => UploadedFile::fake()->create($name, 20, str_ends_with($name, '.jpg') ? 'image/jpeg' : 'application/pdf'), $names);

        return $this->as('admin')->post($this->api('smart-add/classify'), ['files' => $files], ['Accept' => 'application/json'])->assertOk()->json('data');
    }

    public function test_an_employees_papers_open_add_employee(): void
    {
        $read = $this->classify(['id.jpg', 'cv.pdf']);
        $this->assertSame('employee', $read['record']);
        $this->assertSame(['civilId', 'cv'], array_column($read['files'], 'kind'));
    }

    public function test_a_companys_papers_open_add_client(): void
    {
        $this->assertSame('client', $this->classify(['cr.pdf', 'poa.pdf'])['record']);
    }

    public function test_an_id_card_alone_is_for_the_person_to_decide(): void
    {
        $this->assertSame('either', $this->classify(['id.jpg'])['record']);
    }

    public function test_papers_for_different_records_are_for_the_person_to_choose(): void
    {
        $this->assertNull($this->classify(['cv.pdf', 'poa.pdf'])['record']);
    }

    public function test_an_invoice_opens_add_business_partner(): void
    {
        $this->assertSame('partner', $this->classify(['bill.pdf'])['record']);
    }
}
