<?php

namespace Tests\Feature;

use App\Services\Documents\Standard\TextExtractor;
use App\Services\Invoices\StandardInvoiceReader;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;

/**
 * Invoices read without AI, in English and Arabic, on any request: the
 * details the client's design shows, and a duplicate told at once.
 *
 * The texts are the OCR of the client's training samples (December 2026),
 * as Tesseract gave them.
 */
class StandardInvoiceReaderTest extends ApiTestCase
{
    /** A garage's invoice in Arabic; its large printed total did not come through OCR. */
    public const GARAGE = "فاتورة إصلاح مركبة\n"
        ."بيانات الورشة\n"
        ."اسم الكراج / الورشة: ورشة المعبيلة الحديثة لإصلاح المركبات رقم الهاتف: 9000 1122\n"
        ."رقم السجل التجاري: 1498765 الرقم الضريبي: OM1100123456\n"
        ."العنوان: صناعية المعبيلة. السيبء محافظة مسقغقط. سلطنة عُمان\n"
        ."بيانات الفاتورة والمركبة\n"
        ."رقم الفانورة: \u{200E}INV-TRN-2026-1201\u{200F} تاريخ الفاتورة: 1 ديسصبر 2026\n"
        ."محررة إلى: \u{200E}wail\u{200F} رقم المركبة: 45821\n"
        ."رمز المركبة: غ م نوع الخدمة: إصلاح وصيانة \u{200E}aS po\u{200F}\n"
        ."تفاصيل الأعمال\n"
        ."البيان الكمبة السعر (ر.ع) الإجمالي (ر.ع)\n"
        ."فحص وتشخيص \u{200E}aS pall\u{200F} 1 12.000 12.000\n"
        ."إصلاح نظام المكابح 1 45.000 45.000\n"
        ."قطع غيار وصيانة 1 63.000 63.000\n"
        ."الإجمالي قبل \u{200E}au pol!\u{200F} 120.000\n"
        ."ضريبة القيمة المضافة %5 6.000\n"
        ."الإجمالي المستحق 0 رر.ع\n";

    private const HOSPITAL = "MEDICAL INVOICE\nSADEED TRAINING SAMPLE\n"
        ."Al Noor Training Medical Center Invoice No. TRN-MED-001\n"
        ."invoice Date 01 Dec 2026\nCurrency OomMR\n"
        ."PATIENT / CLAIM INFORMATION\nPatient Name: Ahmed Salem Al Rashd\nVisit Type: Outpatient\n"
        ."a Service / Treatment Qty Unit (OMR) Amount (OMR)\n"
        ."1 Medical consultation 1 15.000 15.000\n"
        ."2 Blood test panel 1 22.500 22.500\n"
        ."3 Prescription medication 1 12.750 12.750\n"
        ."Subtota 50.250\nDiscount 0.000\nTOTAL DUE OMR 50.250\n";

    private function reader(): StandardInvoiceReader
    {
        return app(StandardInvoiceReader::class);
    }

    public function test_an_arabic_invoice_is_read_and_a_total_ocr_lost_is_worked_out(): void
    {
        $invoice = $this->reader()->readText(self::GARAGE);

        $this->assertSame('فاتورة إصلاح مركبة', $invoice['title']);
        $this->assertSame('INV-TRN-2026-1201', $invoice['invoiceNo']);
        // "ديسصبر": December, misread.
        $this->assertSame('2026-12-01', $invoice['invoiceDate']);
        $this->assertSame('ورشة المعبيلة الحديثة لإصلاح المركبات', $invoice['supplierName']);
        $this->assertSame('OM1100123456', $invoice['supplierVat']);
        $this->assertSame('1498765', $invoice['supplierCr']);
        $this->assertSame('إصلاح وصيانة', $invoice['purpose']);
        $this->assertCount(3, $invoice['items']);
        $this->assertSame('فحص وتشخيص', $invoice['items'][0]['name']);
        $this->assertSame(120.0, $invoice['subtotal']);
        // "%5" is the rate, 6.000 the VAT.
        $this->assertSame(6.0, $invoice['vat']);
        $this->assertSame(126.0, $invoice['total']);
        $this->assertLessThan(80, $invoice['confidence']['total']);
    }

    public function test_an_english_invoice_is_read_with_its_issuer_beside_the_number(): void
    {
        $invoice = $this->reader()->readText(self::HOSPITAL);

        $this->assertSame('Medical Invoice', $invoice['title']);
        $this->assertSame('TRN-MED-001', $invoice['invoiceNo']);
        $this->assertSame('2026-12-01', $invoice['invoiceDate']);
        $this->assertSame('Al Noor Training Medical Center', $invoice['supplierName']);
        $this->assertSame(['Medical consultation', 'Blood test panel', 'Prescription medication'], array_column($invoice['items'], 'name'));
        $this->assertSame(50.25, $invoice['subtotal']);
        $this->assertSame(0.0, $invoice['vat']);
        $this->assertSame(50.25, $invoice['total']);
    }

    public function test_a_paper_that_is_not_an_invoice_is_not_taken_for_one(): void
    {
        $this->assertNull($this->reader()->readText("CURRICULUM VITAE\nSalim Al Busaidi\nEducation\nBachelor of Law 2010\n"));
    }

    public function test_an_invoice_on_any_request_is_shown_and_a_duplicate_is_told_at_once(): void
    {
        Http::fake();
        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => StandardInvoiceReaderTest::GARAGE, 'mrzText' => '', 'method' => 'ocr'];
            }
        });

        // A salary advance, with an invoice attached: its details come back.
        $draft = $this->as('aisha')->post($this->api('requests/interpret'), [
            'text' => 'I need a salary advance of 126 OMR from my December salary for my car repair',
            'file' => UploadedFile::fake()->create('garage.pdf', 80, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertOk()->json('data');

        $this->assertSame('salaryAdvance', $draft['type']);
        $this->assertSame('INV-TRN-2026-1201', $draft['invoice']['invoiceNo']);
        $this->assertSame('فاتورة إصلاح مركبة', $draft['invoice']['title']);
        $this->assertSame(126.0, (float) $draft['invoice']['total']);
        $this->assertNull($draft['risk']['duplicate']);

        // The same invoice claimed already: the duplicate, with the earlier claim's details.
        $this->as('aisha')->postJson($this->api('entitlements'), [
            'kind' => 'transport', 'confirmed' => true,
            'invoice' => [...$draft['invoice'], 'invoiceDate' => now()->subDays(3)->format('Y-m-d')],
        ])->assertCreated();

        $again = $this->as('aisha')->post($this->api('requests/interpret'), [
            'text' => 'salary advance of 126 OMR from December salary',
            'file' => UploadedFile::fake()->create('garage-again.pdf', 80, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertOk()->json('data');

        $this->assertSame('high', $again['risk']['level']);
        $this->assertSame('INV-TRN-2026-1201', $again['risk']['duplicate']['invoiceNo']);
        $this->assertSame('ورشة المعبيلة الحديثة لإصلاح المركبات', $again['risk']['duplicate']['supplierName']);
        $this->assertNotEmpty($again['risk']['duplicate']['submittedOn']);
        $this->assertNotEmpty($again['risk']['duplicate']['requestNo']);
    }

    public function test_an_invoice_alone_says_which_claim_it_is(): void
    {
        Http::fake();
        $this->app->instance(TextExtractor::class, new class extends TextExtractor
        {
            public function extract(UploadedFile $file, bool $quick = false): array
            {
                return ['text' => "MEDICAL INVOICE\nAl Noor Medical Center Invoice No. MED-778\nInvoice Date 01/11/2026\n1 Medical consultation 1 15.000 15.000\nTotal 15.000\n", 'mrzText' => '', 'method' => 'pdf-text'];
            }
        });

        $draft = $this->as('aisha')->post($this->api('requests/interpret'), [
            'file' => UploadedFile::fake()->create('clinic.pdf', 40, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertOk()->json('data');

        $this->assertSame('medical', $draft['type']);
        $this->assertSame('MED-778', $draft['invoice']['invoiceNo']);
    }
}
