<?php

namespace App\Http\Controllers\Api\Banking;

use App\Http\Controllers\Controller;
use App\Models\BankTransfer;
use App\Support\Numbering;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Account Transfers: money moved between two of the firm's own accounts.
 * Saving one moves the book balance - out of the first, into the second.
 */
class BankTransferController extends Controller
{
    use BankingAccess;

    public function index(): JsonResponse
    {
        $this->mayView();

        return response()->json(['data' => BankTransfer::orderByDesc('transfer_date')->orderByDesc('id')->get()->map(fn ($t) => self::shape($t))]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->mayCreate();
        $data = $request->validate([
            'transferDate' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'fromAccountId' => ['required', 'integer', 'exists:firm_bank_accounts,id'],
            'toAccountId' => ['required', 'integer', 'exists:firm_bank_accounts,id', 'different:fromAccountId'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:999999999'],
            'reference' => ['nullable', 'string', 'max:60'],
            'proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ], [
            'toAccountId.different' => 'Money cannot be transferred to the account it comes from. Choose another account.',
            'transferDate.before_or_equal' => 'A transfer cannot be dated in the future.',
        ]);

        $file = $request->file('proof');
        $transfer = BankTransfer::create([
            'transfer_no' => Numbering::code('TRF', 5),
            'transfer_date' => $data['transferDate'],
            'from_account_id' => $data['fromAccountId'],
            'to_account_id' => $data['toAccountId'],
            'amount' => $data['amount'],
            'reference' => $data['reference'] ?? null,
            'proof_path' => $file?->store('banking/transfers', 'local'),
            'proof_name' => $file?->getClientOriginalName(),
            'created_by' => $request->user()->id,
        ]);

        return response()->json(['data' => self::shape($transfer)], 201);
    }

    public function proof(BankTransfer $transfer): StreamedResponse
    {
        $this->mayView();
        abort_unless($transfer->proof_path && Storage::disk('local')->exists($transfer->proof_path), 404);

        return Storage::disk('local')->download($transfer->proof_path, $transfer->proof_name);
    }

    public static function shape(BankTransfer $t): array
    {
        return [
            'id' => $t->id,
            'transferNo' => $t->transfer_no,
            'transferDate' => $t->transfer_date->format('Y-m-d'),
            'fromAccountId' => $t->from_account_id,
            'toAccountId' => $t->to_account_id,
            'amount' => (float) $t->amount,
            'reference' => $t->reference,
            'proofName' => $t->proof_name,
            'proofPath' => $t->proof_path ? 'banking/transfers/'.$t->id.'/proof' : null,
            'createdAt' => $t->created_at?->toIso8601String(),
        ];
    }
}
