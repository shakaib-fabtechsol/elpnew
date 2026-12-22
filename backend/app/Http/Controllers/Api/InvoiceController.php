<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ClientInvoice;
use App\Models\FirmBankAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * Finance > Invoices: the firm's invoices to its clients.
 *
 *   GET  /invoices                every invoice, with where it stands
 *   POST /invoices/{id}/cancel    reason (+ note for Other) - management only
 *
 * Where an invoice stands is worked out, not stored: Cancelled once
 * cancelled, Paid once nothing is owed, Partially Paid once something is
 * paid, Unpaid otherwise; its due date is counted from the client's Invoice
 * Payment Terms (Days), so the overdue days move every day by themselves.
 */
class InvoiceController extends Controller
{
    public function index(): JsonResponse
    {
        // The branch an invoice belongs to, as the Firm Dashboard counts it:
        // that of the firm account its client pays into, so a branch's
        // figures open on the same invoices here (Part III 10.2).
        $branchOf = FirmBankAccount::pluck('branch_id', 'id');
        $rows = ClientInvoice::query()
            ->with('client')
            // Part IV 13.6: by issue date, oldest first.
            ->orderBy('invoice_date')
            ->orderBy('id')
            ->get()
            ->map(function (ClientInvoice $invoice) use ($branchOf) {
                $account = $invoice->paid_into_account_id ?? $invoice->client?->firm_bank_account_id;

                return [...$invoice->toListRow(), 'branchId' => $account ? ($branchOf[$account] ?? null) : null];
            });

        return response()->json(['data' => $rows->all(), 'meta' => ['reasons' => ClientInvoice::CANCELLATION_REASONS]]);
    }

    public function cancel(Request $request, ClientInvoice $invoice): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'reason' => ['required', Rule::in(ClientInvoice::CANCELLATION_REASONS)],
            'note' => [Rule::requiredIf($request->input('reason') === 'Other'), 'nullable', 'string', 'max:160'],
        ]);
        abort_if($invoice->cancelled_at !== null, 422, 'This invoice is already cancelled.');
        abort_if((float) $invoice->paid_amount > 0, 422, 'An invoice with a payment on it cannot be cancelled.');

        $user = $request->user();
        $invoice->update([
            'cancelled_at' => now(),
            'cancelled_by' => $user->name,
            'cancelled_by_role' => $user->employee?->position ?: $user->role->label(),
            'cancellation_reason' => $data['reason'] === 'Other' && ! empty($data['note'])
                ? 'Other ('.$data['note'].')'
                : $data['reason'],
        ]);

        return response()->json(['data' => $invoice->load('client')->toListRow()]);
    }
}
