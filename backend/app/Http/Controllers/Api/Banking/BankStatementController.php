<?php

namespace App\Http\Controllers\Api\Banking;

use App\Http\Controllers\Controller;
use App\Models\BankReconciliationEvent;
use App\Models\BankStatement;
use App\Models\BankStatementLine;
use App\Services\Banking\Reconciler;
use App\Services\Banking\StatementReader;
use App\Services\Banking\StatementUnreadable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Bank Statements: import (read, then match automatically), the permanent
 * history of imports, and each statement's original file and extraction.
 *
 * An import never creates or changes a financial record. The same account
 * cannot be given two statements whose periods overlap.
 */
class BankStatementController extends Controller
{
    use BankingAccess;

    public function index(Reconciler $reconciler): JsonResponse
    {
        $this->mayView();
        $statements = BankStatement::with('account', 'lines')->orderByDesc('period_to')->orderByDesc('id')->get();

        return response()->json(['data' => $statements->map(fn ($s) => $this->shape($s, $reconciler))]);
    }

    public function show(BankStatement $statement, Reconciler $reconciler): JsonResponse
    {
        $this->mayView();
        $statement->load('account', 'lines', 'importer:id,name');

        return response()->json(['data' => [
            ...$this->shape($statement, $reconciler),
            'importedBy' => $statement->importer?->name,
            'lines' => $statement->lines->sortBy([['line_date', 'asc'], ['id', 'asc']])->values()->map(fn (BankStatementLine $l) => [
                'id' => $l->id, 'date' => $l->line_date->format('Y-m-d'), 'description' => $l->description,
                'reference' => $l->reference, 'amount' => (float) $l->amount, 'balance' => $l->balance === null ? null : (float) $l->balance,
                'status' => $l->match_status,
            ]),
            'events' => BankReconciliationEvent::with('user:id,name')->where('statement_id', $statement->id)->whereNull('line_id')->whereNull('entry_key')->orderBy('id')->get()
                ->map(fn ($e) => ['action' => $e->action, 'note' => $e->note, 'by' => $e->user?->name, 'at' => $e->created_at?->toIso8601String()]),
        ]]);
    }

    public function store(Request $request, StatementReader $reader, Reconciler $reconciler): JsonResponse
    {
        $this->mayCreate();
        $data = $request->validate([
            'accountId' => ['required', 'integer', 'exists:firm_bank_accounts,id'],
            'file' => ['required', 'file', 'mimes:pdf,xlsx,csv,txt', 'max:20480'],
            'periodFrom' => ['nullable', 'date_format:Y-m-d'],
            'periodTo' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:periodFrom'],
        ], [
            'file.mimes' => 'Upload the statement as a PDF, Excel (.xlsx) or CSV file.',
        ]);
        $file = $request->file('file');

        try {
            $read = $reader->read($file);
        } catch (StatementUnreadable $e) {
            // Kept, with its file and the reason, so the import is on record.
            if (! empty($data['periodFrom']) && ! empty($data['periodTo'])) {
                $failed = $this->keep($request, $data, $data['periodFrom'], $data['periodTo'], 'Failed', ['failure_reason' => $e->getMessage()]);
                BankReconciliationEvent::create(['statement_id' => $failed->id, 'action' => 'imported', 'note' => 'Import failed: '.$e->getMessage(), 'user_id' => $request->user()->id]);
            }
            throw ValidationException::withMessages(['file' => $e->getMessage()]);
        }

        $from = $data['periodFrom'] ?? $read['periodFrom'];
        $to = $data['periodTo'] ?? $read['periodTo'];
        $outside = collect($read['lines'])->filter(fn ($l) => $l['date'] < $from || $l['date'] > $to)->count();
        if ($outside) {
            throw ValidationException::withMessages(['periodFrom' => $outside.' transaction(s) in this file fall outside '.$from.' – '.$to.'. Check the statement period.']);
        }

        // Duplicate prevention: the same account, an overlapping period.
        $clash = BankStatement::with('account')->where('account_id', $data['accountId'])->where('status', '!=', 'Failed')
            ->whereDate('period_from', '<=', $to)->whereDate('period_to', '>=', $from)->first();
        if ($clash) {
            throw ValidationException::withMessages(['file' => sprintf(
                'A statement for %s (A/C %s) covering %s – %s was already imported on %s. The same account and period cannot be imported twice.',
                $clash->account->bank_name, $clash->account->account_number,
                $clash->period_from->format('d M Y'), $clash->period_to->format('d M Y'), $clash->created_at->format('d M Y'),
            )]);
        }

        $statement = DB::transaction(function () use ($request, $data, $from, $to, $read, $reconciler) {
            $statement = $this->keep($request, $data, $from, $to, 'Processing', [
                'opening_balance' => $read['openingBalance'],
                'closing_balance' => $read['closingBalance'],
                'extraction_method' => $read['method'],
            ]);
            foreach ($read['lines'] as $line) {
                $statement->lines()->create([
                    'line_date' => $line['date'], 'description' => $line['description'], 'reference' => $line['reference'],
                    'amount' => $line['amount'], 'balance' => $line['balance'], 'match_status' => BankStatementLine::UNIDENTIFIED,
                ]);
            }
            BankReconciliationEvent::create([
                'statement_id' => $statement->id, 'action' => 'imported', 'user_id' => $request->user()->id,
                'note' => count($read['lines']).' transactions extracted from '.$statement->file_name.' ('.$read['method'].').',
            ]);
            $reconciler->matchStatement($statement, $request->user()->id);
            $statement->update(['status' => 'Processed']);

            return $statement;
        });

        return response()->json(['data' => $this->shape($statement->fresh(['account', 'lines']), $reconciler)], 201);
    }

    public function file(BankStatement $statement): StreamedResponse
    {
        $this->mayView();
        abort_unless($statement->file_path && Storage::disk('local')->exists($statement->file_path), 404);

        return Storage::disk('local')->download($statement->file_path, $statement->file_name);
    }

    private function keep(Request $request, array $data, string $from, string $to, string $status, array $extra): BankStatement
    {
        $file = $request->file('file');

        return BankStatement::create([
            'account_id' => $data['accountId'],
            'period_from' => $from,
            'period_to' => $to,
            'status' => $status,
            'file_path' => $file->store('banking/statements', 'local'),
            'file_name' => $file->getClientOriginalName(),
            'file_size' => $file->getSize(),
            'imported_by' => $request->user()->id,
            ...$extra,
        ]);
    }

    private function shape(BankStatement $s, Reconciler $reconciler): array
    {
        $review = null;
        if ($s->status === 'Processed') {
            $summary = $reconciler->summary($s);
            $review = [
                'total' => $summary['counts']['all'],
                'matched' => $summary['counts']['matched'],
                'exceptions' => $summary['counts']['review'],
                'requiringReview' => $summary['requiringReview'],
                'sadeedBalance' => $summary['sadeedBalance'],
                'bankBalance' => $summary['bankBalance'],
                'difference' => $summary['difference'],
            ];
        }

        return [
            'id' => $s->id,
            'accountId' => $s->account_id,
            'periodFrom' => $s->period_from->format('Y-m-d'),
            'periodTo' => $s->period_to->format('Y-m-d'),
            'openingBalance' => $s->opening_balance,
            'closingBalance' => $s->closing_balance,
            'status' => $s->status,
            'failureReason' => $s->failure_reason,
            'extractionMethod' => $s->extraction_method,
            'fileName' => $s->file_name,
            'fileSize' => $s->file_size,
            'filePath' => $s->file_path ? 'banking/statements/'.$s->id.'/file' : null,
            'lineCount' => $s->lines->count(),
            'importedAt' => $s->created_at?->toIso8601String(),
            'review' => $review,
        ];
    }
}
