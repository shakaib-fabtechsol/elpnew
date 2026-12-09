<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\CourtFee;
use App\Models\User;
use App\Services\Permissions\Access;
use App\Support\Numbering;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Court Fee Payments - Judicial Authority Expenses (System Permissions >
 * Clients & Cases > Court Fees).
 *
 *   GET  /court-fees                 ?status= ?expenseType= ?kind=courtFee|litigation ?search=
 *   GET  /court-fees/{id}
 *   POST /court-fees                 courtFees.create - with the payment receipt
 *   POST /court-fees/{id}/approve    courtFees.approve - Pending -> Approved
 *   POST /court-fees/{id}/reject     courtFees.reject  - Pending -> Rejected (reason)
 *   GET  /court-fees/{id}/receipt
 *
 * A court payment is raised Pending and waits on the finance manager.
 */
class CourtFeeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->allow($request->user(), 'courtFees.view');

        $query = CourtFee::query()->visibleTo($request->user())->orderByDesc('id');
        if ($status = $request->string('status')->toString()) {
            $query->whereIn('status', explode(',', $status));
        }
        if ($type = $request->string('expenseType')->toString()) {
            $query->where('expense_type', $type);
        }
        $kind = $request->string('kind')->toString();
        if ($kind === 'litigation') {
            $query->whereIn('expense_type', CourtFee::LITIGATION_TYPES);
        } elseif ($kind === 'courtFee') {
            $query->whereNotIn('expense_type', CourtFee::LITIGATION_TYPES);
        }
        if ($term = trim($request->string('search')->toString())) {
            $query->where(fn ($q) => $q->where('fee_no', 'like', "%$term%")
                ->orWhere('case_no', 'like', "%$term%")
                ->orWhere('client_name', 'like', "%$term%")
                ->orWhere('opponent', 'like', "%$term%")
                ->orWhere('court', 'like', "%$term%"));
        }

        return response()->json(['data' => $query->get()->map(fn (CourtFee $fee) => self::shape($fee))->all()]);
    }

    public function show(Request $request, CourtFee $courtFee): JsonResponse
    {
        $this->allow($request->user(), 'courtFees.view');
        $this->mayRead($request->user(), $courtFee);

        return response()->json(['data' => self::shape($courtFee)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->allow($user, 'courtFees.create');

        $data = $request->validate([
            'branch' => ['required', 'string', 'max:60'],
            'clientId' => ['nullable', 'integer', 'exists:clients,id'],
            'client' => ['required', 'string', 'max:255'],
            'opponent' => ['nullable', 'string', 'max:255'],
            'court' => ['nullable', 'string', 'max:255'],
            'level' => ['nullable', Rule::in(CourtFee::LEVELS)],
            'caseNo' => ['required', 'string', 'max:60'],
            'location' => ['nullable', 'string', 'max:255'],
            'expenseType' => ['required', Rule::in(CourtFee::EXPENSE_TYPES)],
            'subcategory' => ['nullable', Rule::in(CourtFee::CASE_KINDS)],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999'],
            'paymentMethod' => ['nullable', Rule::in(PaymentRequestController::PAYMENT_METHODS)],
            'bank' => ['nullable', 'string', 'max:80'],
            'accountNo' => ['nullable', 'string', 'max:60'],
            'receipt' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ], [
            'client.required' => 'A court payment needs the client.',
            'caseNo.required' => 'A court payment needs the case number.',
        ]);

        // Tied to the client's record where the name is one on file.
        $client = isset($data['clientId'])
            ? Client::find($data['clientId'])
            : Client::where('name_en', trim($data['client']))->orWhere('name_ar', trim($data['client']))->first();

        $file = $request->file('receipt');
        $fee = CourtFee::create([
            'fee_no' => Numbering::yearly('CF', 5),
            'branch' => $data['branch'],
            'client_id' => $client?->id,
            'client_name' => trim($data['client']),
            'opponent' => $data['opponent'] ?? null,
            'court' => $data['court'] ?? null,
            'level' => $data['level'] ?? null,
            'case_no' => trim($data['caseNo']),
            'location' => $data['location'] ?? null,
            'expense_type' => $data['expenseType'],
            'category' => CourtFee::CATEGORY,
            'subcategory' => $data['subcategory'] ?? null,
            'amount' => $data['amount'],
            'payment_method' => $data['paymentMethod'] ?? null,
            'bank' => $data['bank'] ?? null,
            'account_no' => $data['accountNo'] ?? null,
            'receipt_path' => $file?->store('court-fees/receipts', 'local'),
            'receipt_name' => $file?->getClientOriginalName(),
            'status' => 'Pending',
            'submitted_by' => $user->id,
            'submitted_by_name' => $user->name,
            'submitted_at' => now(),
        ]);

        return response()->json(['data' => self::shape($fee)], 201);
    }

    public function approve(Request $request, CourtFee $courtFee): JsonResponse
    {
        $user = $request->user();
        $this->allow($user, 'courtFees.approve');
        $this->mayRead($user, $courtFee);
        $this->pending($courtFee);
        Access::withinLimit($user, 'approval', (float) $courtFee->amount);

        $courtFee->update([
            'status' => 'Approved',
            'finance_approved_by' => $user->id,
            'finance_approved_by_name' => $user->name,
            'finance_approved_at' => now(),
        ]);

        return response()->json(['data' => self::shape($courtFee->fresh())]);
    }

    public function reject(Request $request, CourtFee $courtFee): JsonResponse
    {
        $user = $request->user();
        $this->allow($user, 'courtFees.reject');
        $this->mayRead($user, $courtFee);
        $this->pending($courtFee);
        $data = $request->validate(['reason' => ['required', 'string', 'max:2000']]);

        $courtFee->update([
            'status' => 'Rejected',
            'rejection_reason' => trim($data['reason']),
            'rejected_by' => $user->id,
            'rejected_by_name' => $user->name,
            'rejected_at' => now(),
        ]);

        return response()->json(['data' => self::shape($courtFee->fresh())]);
    }

    public function receipt(Request $request, CourtFee $courtFee): StreamedResponse
    {
        $this->allow($request->user(), 'courtFees.view');
        $this->mayRead($request->user(), $courtFee);
        abort_unless($courtFee->receipt_path && Storage::disk('local')->exists($courtFee->receipt_path), 404);

        return Storage::disk('local')->download($courtFee->receipt_path, $courtFee->receipt_name);
    }

    private function pending(CourtFee $courtFee): void
    {
        abort_unless($courtFee->status === 'Pending', 422, 'This court payment is already '.strtolower($courtFee->status).'.');
    }

    private function allow(User $user, string ...$keys): void
    {
        abort_unless(Access::allows($user, ...$keys), 403, 'You do not have permission to do this.');
    }

    private function mayRead(User $user, CourtFee $courtFee): void
    {
        abort_unless(CourtFee::query()->visibleTo($user)->whereKey($courtFee->id)->exists(), 404);
    }

    private static function day(?CarbonInterface $at): string
    {
        return $at ? $at->copy()->timezone(config('app.timezone'))->format('Y-m-d') : '';
    }

    /** "10:42 AM", the time of day the table stamps beside a date. */
    private static function time(?CarbonInterface $at): string
    {
        return $at ? $at->copy()->timezone(config('app.timezone'))->format('h:i A') : '';
    }

    /** A court payment as the screens read it (the browser's judicial expense record). */
    public static function shape(CourtFee $fee): array
    {
        return [
            'id' => $fee->id,
            'expenseNo' => $fee->fee_no,
            'branch' => $fee->branch,
            'clientId' => $fee->client_id,
            'client' => $fee->client_name,
            'opponent' => $fee->opponent ?? '',
            'court' => $fee->court ?? '',
            'level' => $fee->level ?? '',
            'caseNo' => $fee->case_no,
            'location' => $fee->location ?? '',
            'expenseType' => $fee->expense_type,
            'kind' => $fee->kind(),
            'category' => $fee->category,
            'subcategory' => $fee->subcategory ?? '',
            'amount' => $fee->amount,
            'paymentMethod' => $fee->payment_method ?? '',
            'bank' => $fee->bank ?? '',
            'accountNo' => $fee->account_no ?? '',
            'receipt' => $fee->receipt_name ?? '',
            'receiptPath' => $fee->receipt_path ? 'court-fees/'.$fee->id.'/receipt' : null,
            'registrationReceipt' => '',
            'caseRecord' => '',
            'status' => $fee->status,
            'rejectionReason' => $fee->rejection_reason ?? '',
            'submittedById' => $fee->submitted_by,
            'submittedBy' => $fee->submitted_by_name ?? '',
            'submittedAt' => self::day($fee->submitted_at),
            'submittedTime' => self::time($fee->submitted_at),
            'accountantApprovedBy' => $fee->accountant_approved_by_name ?? '',
            'accountantApprovedAt' => self::day($fee->accountant_approved_at),
            'accountantApprovedTime' => self::time($fee->accountant_approved_at),
            'financeApprovedBy' => $fee->finance_approved_by_name ?? '',
            'approvedBy' => $fee->finance_approved_by_name ?? '',
            'approvedAt' => self::day($fee->finance_approved_at),
            'approvedTime' => self::time($fee->finance_approved_at),
            'rejectedBy' => $fee->rejected_by_name ?? '',
            'rejectedAt' => self::day($fee->rejected_at),
        ];
    }
}
