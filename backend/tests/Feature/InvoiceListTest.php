<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\ClientInvoice;

/** Finance > Invoices, the list itself. */
class InvoiceListTest extends ApiTestCase
{
    public function test_invoices_come_by_issue_date_oldest_first(): void
    {
        // Part IV 13.6.
        $client = Client::create(['client_no' => 'CL-9901', 'type' => 'Company', 'name_en' => 'Order Test LLC', 'status' => 'Active']);
        foreach (['2026-03-01', '2025-11-15', '2026-01-10'] as $i => $day) {
            ClientInvoice::create(['client_id' => $client->id, 'invoice_no' => 'INV-O'.$i, 'description' => 'Legal Fees', 'invoice_date' => $day, 'due_date' => $day, 'amount' => 100, 'paid_amount' => 0]);
        }

        $dates = array_column($this->as('admin')->getJson($this->api('invoices'))->assertOk()->json('data'), 'invoiceDate');

        $this->assertCount(3, $dates);
        $sorted = $dates;
        sort($sorted);
        $this->assertSame($sorted, $dates);
    }

    public function test_a_cancelled_invoice_is_kept_with_its_audit_history(): void
    {
        // Part IV 13.6: the original stays; the cancellation says when, who and why.
        $client = Client::create(['client_no' => 'CL-9902', 'type' => 'Company', 'name_en' => 'Audit Test LLC', 'status' => 'Active']);
        $invoice = ClientInvoice::create(['client_id' => $client->id, 'invoice_no' => 'INV-AUD1', 'description' => 'Legal Fees', 'invoice_date' => '2026-01-10', 'due_date' => '2026-02-10', 'amount' => 250, 'paid_amount' => 0]);

        $this->as('admin')->postJson($this->api("invoices/$invoice->id/cancel"), ['reason' => 'Duplicate Invoice'])->assertOk()
            ->assertJsonPath('data.status', 'Cancelled');
        $this->assertSame(250.0, (float) $invoice->fresh()->amount);

        $history = collect($this->as('admin')->getJson($this->api("invoices/$invoice->id/history"))->assertOk()->json('data'));
        $reason = $history->firstWhere('label', 'Cancellation Reason');
        $this->assertSame('Duplicate Invoice', $reason['to']);
        $this->assertNotEmpty($reason['by']);
        $this->assertNotNull($history->firstWhere('label', 'Cancelled On'));
    }
}
