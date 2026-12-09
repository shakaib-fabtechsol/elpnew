<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;

/** Business Partner > Add Expense Request: the partner's invoice is read first. */
class ExpenseInvoiceAnalysisTest extends ApiTestCase
{
    public function test_a_business_partners_invoice_is_read_without_an_employee_record(): void
    {
        $this->as('admin')->post($this->api('invoices/analyze'), [
            'file' => UploadedFile::fake()->create('omantel-october.pdf', 80, 'application/pdf'),
            'kind' => 'expense',
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.demo', true)
            ->assertJsonPath('data.invoice.fileName', 'omantel-october.pdf')
            ->assertJsonStructure(['data' => [
                'invoice' => ['invoiceNo', 'invoiceDate', 'supplierName', 'supplierVat', 'purpose', 'items', 'subtotal', 'vat', 'total', 'confidence'],
                'risk' => ['level', 'reasons', 'notes', 'duplicate'],
            ]])
            // The partner is the page's own: nothing is registered from the invoice.
            ->assertJsonPath('data.risk.notes', []);
    }

    public function test_the_expense_reading_adds_up(): void
    {
        $invoice = $this->as('accounts')->post($this->api('invoices/analyze'), [
            'file' => UploadedFile::fake()->create('scan.png', 40, 'image/png'),
            'kind' => 'expense',
        ], ['Accept' => 'application/json'])->assertOk()->json('data.invoice');

        $this->assertEqualsWithDelta($invoice['subtotal'] + $invoice['vat'], $invoice['total'], 0.001);
        $this->assertNotEmpty($invoice['items']);
    }

    public function test_an_unknown_kind_is_refused(): void
    {
        $this->as('admin')->post($this->api('invoices/analyze'), [
            'file' => UploadedFile::fake()->create('scan.pdf', 40, 'application/pdf'),
            'kind' => 'salary',
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('kind');
    }
}
