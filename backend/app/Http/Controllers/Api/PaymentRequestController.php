<?php

namespace App\Http\Controllers\Api;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\FirmBankAccount;
use App\Models\PaymentRequest;
use App\Models\PaymentRequestPayment;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Duplicates\DuplicateDocuments;
use App\Services\Permissions\Access;
use App\Support\Numbering;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Payment Requests: a business partner's invoice raised for payment, and the
 * route it travels (System Permissions > Finance > Payment Requests).
 *
 *   GET  /payment-requests                     ?status= ?supplier= ?search=
 *   GET  /payment-requests/{id}
 *   POST /payment-requests                     raise one (with the invoice copy)
 *   POST /payment-requests/{id}/approve        accountant -> finance, finance -> approved
 *   POST /payment-requests/{id}/return         back to whoever raised it (reason)
 *   POST /payment-requests/{id}/reject         refused (reason)
 *   POST /payment-requests/{id}/pay            finance manager: approve and pay the rest in one
 *   POST /payment-requests/{id}/payments       record a payment on an approved request
 *   POST /payment-requests/{id}/resubmit       a returned request goes back to its first review
 *   GET  /payment-requests/{id}/invoice        the invoice copy
 *   GET  /payment-requests/{id}/payments/{p}/document
 *
 * Who may act at each step:
 *   accountant review   paymentRequests.approve, or .pay (the financial department)
 *                       - a return or rejection: .reject or .pay
 *   finance manager     approve: .approve; return / reject: .reject;
 *                       approve & pay: .approve and .pay
 *   recording payment   .pay
 *   resubmitting        whoever raised it, or anyone holding .approve
 * Approvals and payments are held to the person's approval and payment limits.
 */
class PaymentRequestController extends Controller
{
    public const PAYMENT_METHODS = ['Bank Transfer', 'Cheque', 'Cash', 'Card', 'Direct Debit'];

    /** Expense types (src/lib/expenses/taxonomy.js). */
    public const TYPE_KEYS = ['office', 'admin-financial', 'marketing', 'donations', 'other', 'court-case', 'employee', 'advances-loans', 'partner', 'fixed-assets'];

    private const WITH = ['lines', 'payments', 'events', 'supplier'];

    public function index(Request $request): JsonResponse
    {
        $this->allow($request->user(), 'paymentRequests.view');

        $query = PaymentRequest::query()->visibleTo($request->user())->with(self::WITH)->orderByDesc('id');
        if ($status = $request->string('status')->toString()) {
            $query->whereIn('status', explode(',', $status));
        }
        if ($supplier = $request->string('supplier')->toString()) {
            $query->where('supplier_name', $supplier);
        }
        if ($term = trim($request->string('search')->toString())) {
            $query->where(fn ($q) => $q->where('reference', 'like', "%$term%")
                ->orWhere('request_no', 'like', "%$term%")
                ->orWhere('invoice_number', 'like', "%$term%")
                ->orWhere('supplier_name', 'like', "%$term%")
                ->orWhere('created_by_name', 'like', "%$term%"));
        }

        return response()->json(['data' => $query->get()->map(fn (PaymentRequest $one) => self::shape($one))->all()]);
    }

    public function show(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        $this->allow($request->user(), 'paymentRequests.view');
        $this->mayRead($request->user(), $paymentRequest);

        return $this->answer($paymentRequest);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->allow($user, 'paymentRequests.create');

        $data = $request->validate([
            'invoiceDate' => ['required', 'date_format:Y-m-d'],
            'invoiceNumber' => ['required', 'string', 'max:80'],
            'supplierId' => ['nullable', 'integer', 'exists:suppliers,id'],
            'supplier' => ['required_without:supplierId', 'nullable', 'string', 'max:255'],
            'branch' => ['nullable', 'string', 'max:60'],
            'noInvoice' => ['boolean'],
            'invoiceFile' => [Rule::requiredIf(! $request->boolean('noInvoice')), 'nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'lines' => ['required', 'array', 'min:1', 'max:50'],
            'lines.*.typeKey' => ['required', Rule::in(self::TYPE_KEYS)],
            'lines.*.path' => ['required', 'array', 'min:1', 'max:3'],
            'lines.*.path.*' => ['required', 'string', 'max:120'],
            'lines.*.linkKind' => ['nullable', 'string', 'max:20'],
            'lines.*.linkId' => ['nullable', 'integer'],
            'lines.*.description' => ['nullable', 'string', 'max:500'],
            'lines.*.amountBeforeTax' => ['required', 'numeric', 'gt:0', 'max:999999999'],
            'lines.*.taxAmount' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
        ], [
            'invoiceFile.required' => 'Upload the invoice copy, or mark it as no invoice.',
        ]);

        foreach ($data['lines'] as $i => $line) {
            if ($line['typeKey'] === 'other' && trim((string) ($line['description'] ?? '')) === '') {
                throw ValidationException::withMessages(["lines.$i.description" => 'Other Expenses needs a description.']);
            }
        }

        $supplier = isset($data['supplierId'])
            ? Supplier::find($data['supplierId'])
            : Supplier::where('name', $data['supplier'])->first();
        if (! $supplier) {
            throw ValidationException::withMessages(['supplier' => 'Select a business partner on file.']);
        }

        $creatorRole = $user->role === Role::Admin ? 'admin' : 'employee';
        $file = $request->boolean('noInvoice') ? null : $request->file('invoiceFile');

        $paymentRequest = DB::transaction(function () use ($data, $supplier, $creatorRole, $file, $user) {
            $year = (int) now()->format('Y');
            $one = PaymentRequest::create([
                'reference' => Numbering::yearly('GIN', 3, $year),
                'request_no' => self::requestNo($year),
                'invoice_date' => $data['invoiceDate'],
                'invoice_number' => trim($data['invoiceNumber']),
                'supplier_id' => $supplier->id,
                'supplier_name' => $supplier->name,
                'branch' => $data['branch'] ?? null,
                'no_invoice' => ! $file,
                'invoice_file_path' => $file?->store('payment-requests/invoices', 'local'),
                'invoice_file_name' => $file?->getClientOriginalName(),
                'creator_role' => $creatorRole,
                'status' => PaymentRequest::firstReviewFor($creatorRole),
                'created_by' => $user->id,
                'created_by_name' => $user->name,
            ]);

            foreach (array_values($data['lines']) as $position => $line) {
                $one->lines()->create([
                    'position' => $position,
                    'type_key' => $line['typeKey'],
                    'path' => array_values($line['path']),
                    'link_kind' => $line['linkKind'] ?? null,
                    'link_id' => $line['linkId'] ?? null,
                    'description' => trim((string) ($line['description'] ?? '')) ?: null,
                    'amount_before_tax' => $line['amountBeforeTax'],
                    'tax_amount' => $line['taxAmount'] ?? 0,
                ]);
            }

            $this->log($one, $user, $creatorRole === 'admin' ? 'Submitted by Admin - accountant step skipped' : 'Submitted', null, $one->status);
            $this->checkDuplicates($one);

            return $one;
        });

        return $this->answer($paymentRequest, 201);
    }

    /** The accountant passes it on; the finance manager approves it for payment. */
    /**
     * Whether the request's VAT can be recovered (Part IV 13.14): answered by
     * whoever approves it at the accountant's or the finance manager's step -
     * never by the requester, whose form does not carry it. Left as it was
     * when the approver does not answer.
     */
    private function decideVat(Request $request, PaymentRequest $paymentRequest, $user): void
    {
        $data = $request->validate(['vatRecoverable' => ['nullable', 'boolean']]);
        if (! array_key_exists('vatRecoverable', $data) || $data['vatRecoverable'] === null) {
            return;
        }
        $paymentRequest->update([
            'vat_recoverable' => (bool) $data['vatRecoverable'],
            'vat_decided_by' => $user->name,
        ]);
    }

    public function approve(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        $user = $request->user();
        $this->mayRead($user, $paymentRequest);

        if ($paymentRequest->status === 'accountant') {
            $this->allow($user, 'paymentRequests.approve', 'paymentRequests.pay');
            $this->decideVat($request, $paymentRequest, $user);
            $this->move($paymentRequest, $user, 'finance', 'Approved by Accountant');
        } elseif ($paymentRequest->status === 'finance') {
            $this->allow($user, 'paymentRequests.approve');
            // Less than was asked may be approved, with the reason kept (Part IV 13.12).
            $total = $paymentRequest->loadMissing('lines')->total();
            $data = $request->validate([
                'approvedAmount' => ['nullable', 'numeric', 'gt:0', 'max:'.($total + 0.0005)],
                'reason' => ['nullable', 'string', 'max:500'],
            ], [
                'approvedAmount.max' => 'The approved amount cannot be more than the '.number_format($total, 3).' OMR requested.',
                'approvedAmount.gt' => 'Enter the amount approved for payment.',
            ]);
            $approved = isset($data['approvedAmount']) ? round((float) $data['approvedAmount'], 3) : $total;
            $lower = $approved < $total - 0.0005;
            if ($lower && trim((string) ($data['reason'] ?? '')) === '') {
                throw ValidationException::withMessages(['reason' => 'Give the reason for approving less than was requested.']);
            }
            Access::withinLimit($user, 'approval', $approved);
            DB::transaction(function () use ($request, $paymentRequest, $user, $lower, $approved, $data, $total) {
                $this->lockAt($paymentRequest, ['finance']);
                $this->decideVat($request, $paymentRequest, $user);
                $paymentRequest->update([
                    'approved_amount' => $lower ? $approved : null,
                    'approval_note' => $lower ? trim((string) $data['reason']) : null,
                ]);
                $this->move(
                    $paymentRequest,
                    $user,
                    'approved',
                    $lower ? 'Approved for Payment: '.number_format($approved, 3).' of '.number_format($total, 3).' OMR' : 'Approved for Payment',
                    $lower ? trim((string) $data['reason']) : null,
                );
            });
        } else {
            $this->notAt($paymentRequest);
        }

        return $this->answer($paymentRequest);
    }

    public function returnForCorrection(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        return $this->stop($request, $paymentRequest, 'returned', 'Returned for Correction');
    }

    public function reject(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        return $this->stop($request, $paymentRequest, 'rejected', 'Rejected');
    }

    /**
     * The finance manager's Approve & Process Payment: the outstanding amount
     * goes out by bank transfer, and the transfer is filed against it in the
     * same write.
     */
    public function pay(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        $user = $request->user();
        $this->mayRead($user, $paymentRequest);
        if ($paymentRequest->status !== 'finance') {
            $this->notAt($paymentRequest);
        }
        abort_unless(Access::allows($user, 'paymentRequests.approve') && Access::allows($user, 'paymentRequests.pay'), 403, 'Approving and paying needs both the approve and the pay permission for Payment Requests.');

        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'accountId' => ['required', 'integer', 'exists:firm_bank_accounts,id'],
            'reference' => ['nullable', 'string', 'max:80'],
            'document' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);

        $paymentRequest->loadMissing(['lines', 'payments']);
        $outstanding = $paymentRequest->outstanding();
        Access::withinLimit($user, 'approval', $paymentRequest->total());
        Access::withinLimit($user, 'payment', $outstanding);

        $account = FirmBankAccount::findOrFail($data['accountId']);
        $reference = trim((string) ($data['reference'] ?? '')) ?: null;

        DB::transaction(function () use ($paymentRequest, $user, $data, $account, $reference, $request) {
            // A second click finds the request already paid and stops here.
            $this->lockAt($paymentRequest, ['finance']);
            $this->decideVat($request, $paymentRequest, $user);
            $this->addPayment($paymentRequest, $user, [
                'paid_on' => $data['date'],
                'amount' => $paymentRequest->load('payments')->outstanding(),
                'method' => 'Bank Transfer',
                'reference' => $reference,
                'account_id' => $account->id,
                'from_account' => $account->bank_name.' - '.$account->account_number,
            ], $request->file('document'));

            $this->settle($paymentRequest, $user, 'Approved for Payment - payment processed', $data['date'], $reference ? 'Transaction '.$reference : null);
        });

        return $this->answer($paymentRequest);
    }

    /** A payment against a request that has cleared approval. */
    public function recordPayment(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        $user = $request->user();
        $this->mayRead($user, $paymentRequest);
        $this->allow($user, 'paymentRequests.pay');
        if (! in_array($paymentRequest->status, ['approved', 'partiallyPaid'], true)) {
            $this->notAt($paymentRequest);
        }

        $paymentRequest->loadMissing(['lines', 'payments']);
        $outstanding = $paymentRequest->outstanding();

        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:'.($outstanding + 0.0005)],
            'method' => ['required', Rule::in(self::PAYMENT_METHODS)],
            'reference' => ['nullable', 'string', 'max:80'],
            'accountId' => ['nullable', 'integer', 'exists:firm_bank_accounts,id'],
        ], [
            'amount.max' => 'The amount is more than the '.number_format($outstanding, 3).' OMR still outstanding.',
        ]);
        Access::withinLimit($user, 'payment', (float) $data['amount']);

        $account = isset($data['accountId']) ? FirmBankAccount::find($data['accountId']) : null;

        DB::transaction(function () use ($paymentRequest, $user, $data, $account) {
            // What is still owed is read under the lock: two payments at once
            // can never pay more than the request.
            $this->lockAt($paymentRequest, ['approved', 'partiallyPaid']);
            $this->addPayment($paymentRequest, $user, [
                'paid_on' => $data['date'],
                'amount' => min((float) $data['amount'], $paymentRequest->load('payments')->outstanding()),
                'method' => $data['method'],
                'reference' => trim((string) ($data['reference'] ?? '')) ?: null,
                'account_id' => $account?->id,
                'from_account' => $account ? $account->bank_name.' - '.$account->account_number : null,
            ]);
            $full = $paymentRequest->load('payments')->outstanding() <= 0.0005;
            $this->settle($paymentRequest, $user, $full ? 'Payment recorded in full' : 'Part payment recorded', $data['date']);
        });

        return $this->answer($paymentRequest);
    }

    /** Corrected and sent back to the step it first went to. */
    public function resubmit(Request $request, PaymentRequest $paymentRequest): JsonResponse
    {
        $user = $request->user();
        $this->mayRead($user, $paymentRequest);
        if ($paymentRequest->status !== 'returned') {
            $this->notAt($paymentRequest);
        }
        abort_unless($paymentRequest->created_by === $user->id || Access::allows($user, 'paymentRequests.approve'), 403, 'Only whoever raised this request can resubmit it.');

        $this->move($paymentRequest, $user, PaymentRequest::firstReviewFor($paymentRequest->creator_role), 'Resubmitted after correction');
        $this->checkDuplicates($paymentRequest);

        return $this->answer($paymentRequest);
    }

    public function invoice(Request $request, PaymentRequest $paymentRequest): StreamedResponse
    {
        $this->allow($request->user(), 'paymentRequests.view');
        $this->mayRead($request->user(), $paymentRequest);
        abort_unless($paymentRequest->invoice_file_path && Storage::disk('local')->exists($paymentRequest->invoice_file_path), 404);

        return Storage::disk('local')->download($paymentRequest->invoice_file_path, $paymentRequest->invoice_file_name);
    }

    public function paymentDocument(Request $request, PaymentRequest $paymentRequest, PaymentRequestPayment $payment): StreamedResponse
    {
        $this->allow($request->user(), 'paymentRequests.view');
        $this->mayRead($request->user(), $paymentRequest);
        abort_unless($payment->payment_request_id === $paymentRequest->id && $payment->document_path && Storage::disk('local')->exists($payment->document_path), 404);

        return Storage::disk('local')->download($payment->document_path, $payment->document_name);
    }

    /* ------------------------------------------------------------ helpers */

    /** "REQ 4/2026": the number a request is chased by, restarting each year. */
    public static function requestNo(int $year): string
    {
        return 'REQ '.Numbering::next('REQ-'.$year).'/'.$year;
    }

    /** A return or a rejection: the reason is compulsory and shown to whoever raised it. */
    private function stop(Request $request, PaymentRequest $paymentRequest, string $status, string $action): JsonResponse
    {
        $user = $request->user();
        $this->mayRead($user, $paymentRequest);
        $data = $request->validate(['reason' => ['required', 'string', 'max:2000']], [
            'reason.required' => 'Explain what needs correcting, or why this is rejected.',
        ]);

        match ($paymentRequest->status) {
            'accountant' => $this->allow($user, 'paymentRequests.reject', 'paymentRequests.pay'),
            'finance' => $this->allow($user, 'paymentRequests.reject'),
            default => $this->notAt($paymentRequest),
        };

        $this->move($paymentRequest, $user, $status, $action, trim($data['reason']));

        return $this->answer($paymentRequest);
    }

    /**
     * The earlier claims this request may repeat (Part IV 13.13), kept on it
     * for whoever reviews it. Flagged, never refused on this alone.
     */
    private function checkDuplicates(PaymentRequest $paymentRequest): void
    {
        $paymentRequest->load('lines');
        $matches = app(DuplicateDocuments::class)->find([
            'invoiceNo' => $paymentRequest->no_invoice ? null : $paymentRequest->invoice_number,
            'supplierId' => $paymentRequest->supplier_id,
            'supplierName' => $paymentRequest->supplier_name,
            'invoiceDate' => $paymentRequest->invoice_date?->format('Y-m-d'),
            'total' => $paymentRequest->total(),
        ], ['payment' => $paymentRequest->id]);
        $paymentRequest->update(['duplicates' => $matches ?: null]);
    }

    private function move(PaymentRequest $paymentRequest, User $user, string $status, string $action, ?string $reason = null): void
    {
        $checked = $paymentRequest->status;
        DB::transaction(function () use ($paymentRequest, $user, $status, $action, $reason, $checked) {
            // Still at the step it was checked at, or someone else moved it first.
            $this->lockAt($paymentRequest, [$checked]);
            $from = $paymentRequest->status;
            $paymentRequest->update(['status' => $status]);
            $this->log($paymentRequest, $user, $action, $from, $status, $reason);
        });
    }

    /** Status follows what has been paid; a request paid in full gives up its request number. */
    private function settle(PaymentRequest $paymentRequest, User $user, string $action, string $date, ?string $reason = null): void
    {
        $paymentRequest->load('payments');
        $from = $paymentRequest->status;
        $status = $paymentRequest->outstanding() <= 0.0005 ? 'paid' : 'partiallyPaid';
        $paymentRequest->update([
            'status' => $status,
            'request_no' => $status === 'paid' ? null : $paymentRequest->request_no,
        ]);
        $this->log($paymentRequest, $user, $action, $from, $status, $reason, $date);
    }

    private function addPayment(PaymentRequest $paymentRequest, User $user, array $fields, ?UploadedFile $document = null): void
    {
        $paymentRequest->payments()->create([
            ...$fields,
            'document_path' => $document?->store('payment-requests/payments', 'local'),
            'document_name' => $document?->getClientOriginalName(),
            'recorded_by' => $user->id,
        ]);
    }

    private function log(PaymentRequest $paymentRequest, User $user, string $action, ?string $from, ?string $to, ?string $reason = null, ?string $date = null): void
    {
        $paymentRequest->events()->create([
            'happened_on' => $date ?? now()->toDateString(),
            'action' => $action,
            'reason' => $reason,
            'from_status' => $from,
            'to_status' => $to,
            'user_id' => $user->id,
            'by_name' => $user->name,
        ]);
    }

    private function allow(User $user, string ...$keys): void
    {
        abort_unless(Access::allows($user, ...$keys), 403, 'You do not have permission to do this.');
    }

    private function mayRead(User $user, PaymentRequest $paymentRequest): void
    {
        abort_unless(PaymentRequest::query()->visibleTo($user)->whereKey($paymentRequest->id)->exists(), 404);
    }

    /**
     * Holds the request's row until the transaction ends and stops unless it
     * is still at one of these steps: another click may have moved it since
     * it was loaded.
     */
    private function lockAt(PaymentRequest $paymentRequest, array $statuses): void
    {
        $status = PaymentRequest::whereKey($paymentRequest->id)->lockForUpdate()->value('status');
        $paymentRequest->forceFill(['status' => $status])->syncOriginalAttribute('status');
        if (! in_array($status, $statuses, true)) {
            $this->notAt($paymentRequest);
        }
    }

    private function notAt(PaymentRequest $paymentRequest): never
    {
        abort(422, 'This request is '.strtolower(PaymentRequest::STATUS_LABELS[$paymentRequest->status] ?? $paymentRequest->status).' and cannot take that step now.');
    }

    private function answer(PaymentRequest $paymentRequest, int $status = 200): JsonResponse
    {
        return response()->json(['data' => self::shape($paymentRequest->fresh(self::WITH))], $status);
    }

    /** A request as the screens read it (the browser's invoice record). */
    public static function shape(PaymentRequest $one): array
    {
        return [
            'id' => $one->id,
            'reference' => $one->reference,
            'requestNo' => $one->request_no,
            'invoiceDate' => $one->invoice_date?->format('Y-m-d'),
            'invoiceNumber' => $one->invoice_number,
            'supplierId' => $one->supplier_id,
            'supplier' => $one->supplier_name,
            'branch' => $one->branch,
            'noInvoice' => (bool) $one->no_invoice,
            'invoiceFile' => $one->invoice_file_name,
            'invoiceFilePath' => $one->invoice_file_path ? 'payment-requests/'.$one->id.'/invoice' : null,
            'creatorRole' => $one->creator_role,
            'createdById' => $one->created_by,
            'createdBy' => $one->created_by_name,
            'createdAt' => $one->created_at?->toIso8601String(),
            'status' => $one->status,
            'statusLabel' => PaymentRequest::STATUS_LABELS[$one->status] ?? $one->status,
            'skipsAccountant' => $one->skipsAccountant(),
            'net' => $one->net(),
            'tax' => $one->tax(),
            'total' => $one->total(),
            'paid' => $one->paid(),
            // Requested | Approved | Paid, and what is left of the approved (Part IV 13.12).
            'approvedAmount' => in_array($one->status, ['approved', 'partiallyPaid', 'paid'], true) ? $one->approvedAmount() : null,
            'approvalNote' => $one->approval_note,
            // Earlier claims it may repeat, for the reviewer to judge (Part IV 13.13).
            'possibleDuplicates' => $one->duplicates ?? [],
            'vatRecoverable' => $one->vat_recoverable,
            'vatDecidedBy' => $one->vat_decided_by,
            'remaining' => in_array($one->status, ['approved', 'partiallyPaid'], true) ? $one->outstanding() : null,
            'lines' => $one->lines->map(fn ($line) => [
                'id' => $line->id,
                'typeKey' => $line->type_key,
                'path' => $line->path ?? [],
                'linkKind' => $line->link_kind,
                'linkId' => $line->link_id,
                'description' => $line->description ?? '',
                'amountBeforeTax' => $line->amount_before_tax,
                'taxAmount' => $line->tax_amount ?? 0,
            ])->all(),
            'payments' => $one->payments->map(fn (PaymentRequestPayment $payment) => [
                'id' => $payment->id,
                'date' => $payment->paid_on?->format('Y-m-d'),
                'amount' => $payment->amount,
                'method' => $payment->method,
                'reference' => $payment->reference ?? '',
                'accountId' => $payment->account_id,
                'fromAccount' => $payment->from_account ?? '',
                'document' => $payment->document_name ?? '',
                'documentPath' => $payment->document_path ? 'payment-requests/'.$one->id.'/payments/'.$payment->id.'/document' : null,
            ])->all(),
            'history' => $one->events->map(fn ($event) => [
                'at' => $event->happened_on?->format('Y-m-d'),
                'by' => $event->by_name ?? '',
                'action' => $event->action,
                'reason' => $event->reason ?? '',
                'recordedAt' => $event->created_at?->toIso8601String(),
            ])->all(),
        ];
    }
}
