<?php

namespace App\Http\Controllers\Api\Banking;

use App\Http\Controllers\Controller;
use App\Models\OtherReceipt;
use App\Support\Numbering;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Other Receipts: money in that is not a client's invoice payment. */
class OtherReceiptController extends Controller
{
    use BankingAccess;

    public function index(): JsonResponse
    {
        $this->mayView();

        return response()->json(['data' => OtherReceipt::orderByDesc('receipt_date')->orderByDesc('id')->get()->map(fn ($r) => self::shape($r))]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->mayCreate();
        $data = $request->validate([
            'receiptDate' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'description' => ['required', 'string', 'max:160'],
            'accountId' => ['required', 'integer', 'exists:firm_bank_accounts,id'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999'],
            'reference' => ['nullable', 'string', 'max:60'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ], [
            'receiptDate.before_or_equal' => 'A receipt cannot be dated in the future.',
        ]);

        $file = $request->file('attachment');
        $receipt = OtherReceipt::create([
            'receipt_no' => Numbering::code('OR', 5),
            'receipt_date' => $data['receiptDate'],
            'description' => $data['description'],
            'account_id' => $data['accountId'],
            'amount' => $data['amount'],
            'reference' => $data['reference'] ?? null,
            'attachment_path' => $file?->store('banking/receipts', 'local'),
            'attachment_name' => $file?->getClientOriginalName(),
            'created_by' => $request->user()->id,
        ]);

        return response()->json(['data' => self::shape($receipt)], 201);
    }

    public function attachment(OtherReceipt $receipt): StreamedResponse
    {
        $this->mayView();
        abort_unless($receipt->attachment_path && Storage::disk('local')->exists($receipt->attachment_path), 404);

        return Storage::disk('local')->download($receipt->attachment_path, $receipt->attachment_name);
    }

    public static function shape(OtherReceipt $r): array
    {
        return [
            'id' => $r->id,
            'receiptNo' => $r->receipt_no,
            'receiptDate' => $r->receipt_date->format('Y-m-d'),
            'description' => $r->description,
            'accountId' => $r->account_id,
            'amount' => (float) $r->amount,
            'reference' => $r->reference,
            'attachmentName' => $r->attachment_name,
            'attachmentPath' => $r->attachment_path ? 'banking/receipts/'.$r->id.'/attachment' : null,
            'createdAt' => $r->created_at?->toIso8601String(),
        ];
    }
}
