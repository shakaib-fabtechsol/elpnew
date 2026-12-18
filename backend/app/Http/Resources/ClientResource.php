<?php

namespace App\Http\Resources;

use App\Models\Client;
use App\Models\ClientInvoice;
use Illuminate\Http\Request;

/** @mixin Client */
class ClientResource extends ApiResource
{
    protected function extra(Request $request): array
    {
        $extra = [
            'name' => $this->displayName(),
            'documentState' => $this->documentState(),
            'requiredDocuments' => $this->requiredDocuments(),
            'hasContract' => $this->hasContract(),
            'hasPoa' => $this->hasPoa(),
            // Missing, Expired, Expiring Soon or Valid, for the cards and filters (Part II 6).
            'contractState' => $this->contractState(),
            'poaState' => $this->poaState(),
            'cancelledAt' => $this->deleted_at?->format('Y-m-d'),
            // Counted from the Cases module once it keeps its records in
            // SADEED; none until then.
            'caseTotals' => ['total' => 0, 'active' => 0],
            'invoiceTotals' => $this->invoiceTotals(),
        ];
        if ($this->relationLoaded('contracts')) {
            $extra['contracts'] = ClientContractResource::collection($this->contracts->sortByDesc('effective_date')->values())->toArray($request);
        }
        if ($this->relationLoaded('documents')) {
            $extra['documents'] = ClientDocumentResource::collection($this->documents->sortByDesc('uploaded_at')->values())->toArray($request);
        }
        if ($this->relationLoaded('firmBankAccount') && $this->firmBankAccount) {
            $account = $this->firmBankAccount;
            $extra['firmBank'] = [
                'id' => $account->id,
                'bankName' => $account->bank_name,
                'accountNumber' => $account->account_number,
                'iban' => $account->iban,
                'swift' => $account->swift,
            ];
        }

        return $extra;
    }

    /**
     * Paid and unpaid, as the Invoices column shows them. The paid count is
     * the invoices settled in full; the paid amount is every payment actually
     * collected, part payments on unpaid invoices included. A part-paid
     * invoice counts as unpaid, for its balance.
     */
    private function invoiceTotals(): array
    {
        $invoices = $this->relationLoaded('invoices') ? $this->invoices : $this->invoices()->get();
        $unpaid = $invoices->filter(fn (ClientInvoice $invoice) => $invoice->unpaid() > 0);
        $paid = $invoices->reject(fn (ClientInvoice $invoice) => $invoice->unpaid() > 0);

        return [
            'paidCount' => $paid->count(),
            'paidAmount' => round($invoices->sum(fn (ClientInvoice $invoice) => min((float) $invoice->paid_amount, (float) $invoice->amount)), 3),
            'unpaidCount' => $unpaid->count(),
            'unpaidAmount' => round($unpaid->sum(fn (ClientInvoice $invoice) => $invoice->unpaid()), 3),
        ];
    }
}
