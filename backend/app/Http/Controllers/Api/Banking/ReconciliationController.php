<?php

namespace App\Http\Controllers\Api\Banking;

use App\Http\Controllers\Controller;
use App\Models\BankExpense;
use App\Models\BankReconciliationEvent;
use App\Models\BankStatement;
use App\Models\BankStatementLine as Line;
use App\Models\OtherReceipt;
use App\Services\Banking\AiDifferences;
use App\Services\Banking\BookEntries;
use App\Services\Banking\Differences;
use App\Services\Banking\Reconciler;
use App\Support\Numbering;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Bank Transactions: one statement's lines beside SADEED's records, and the
 * exception work on them - find or confirm a match, reject a suggestion, add
 * a note, mark as reviewed, or add a bank line SADEED has no record of to
 * SADEED. Every action is written to the audit trail.
 *
 * None of it changes an amount. Adding to SADEED only creates the SADEED
 * record of money the bank already moved; no money moves. "Mark as Reviewed" records that somebody
 * looked; it resolves nothing.
 */
class ReconciliationController extends Controller
{
    use BankingAccess;

    public function __construct(private BookEntries $book, private Reconciler $reconciler) {}

    public function show(Request $request): JsonResponse
    {
        $this->mayView();
        $statement = $this->statement($request);
        $rows = $this->reconciler->rows($statement);

        return response()->json(['data' => [
            'summary' => $this->reconciler->summary($statement, $rows),
            'rows' => $rows,
        ]]);
    }

    /**
     * The AI's reading of the statement: where it and SADEED part ways, why
     * each row differs, and whether a line SADEED lacks is an expense or
     * income. Asked apart from the rows, so the table never waits for it.
     */
    public function explain(Request $request, AiDifferences $ai): JsonResponse
    {
        $this->mayView();
        $statement = $this->statement($request);
        $rows = $this->reconciler->rows($statement);

        return response()->json(['data' => $ai->explain($statement, $rows, $this->reconciler->summary($statement, $rows))]);
    }

    /** What a line or a SADEED record could be matched to, the likeliest first. */
    public function candidates(Request $request): JsonResponse
    {
        $this->mayView();
        $statement = $this->statement($request);
        [$line, $entryKey] = $this->target($request, $statement);

        if ($line) {
            $taken = $this->reconciler->takenKeys($statement->account_id);
            $amount = (float) $line->amount;
            $date = CarbonImmutable::parse($line->line_date);
            $list = $this->book->forAccount($statement->account_id)
                ->reject(fn ($e) => isset($taken[$e['key']]) || ($e['amount'] > 0) !== ($amount > 0))
                ->map(fn ($e) => [...$e, 'difference' => round(abs($e['amount'] - $amount), 3), 'days' => (int) abs($date->diffInDays(CarbonImmutable::parse($e['date'])))])
                ->sortBy([['difference', 'asc'], ['days', 'asc']])->take(25)->values();

            return response()->json(['data' => $list]);
        }

        $entry = $this->book->find($entryKey);
        $date = CarbonImmutable::parse($entry['date']);
        $list = $statement->lines()->whereNull('matched_key')->get()
            ->filter(fn ($l) => ((float) $l->amount > 0) === ($entry['amount'] > 0))
            ->map(fn ($l) => [
                'lineId' => $l->id, 'date' => $l->line_date->format('Y-m-d'), 'title' => $l->description, 'reference' => $l->reference,
                'amount' => (float) $l->amount, 'difference' => round(abs((float) $l->amount - $entry['amount']), 3),
                'days' => (int) abs($date->diffInDays(CarbonImmutable::parse($l->line_date))),
            ])
            ->sortBy([['difference', 'asc'], ['days', 'asc']])->take(25)->values();

        return response()->json(['data' => $list]);
    }

    /** Confirms the suggested match, or matches a line and a SADEED record by hand. */
    public function match(Request $request): JsonResponse
    {
        $this->mayEdit();
        $statement = $this->statement($request);
        $data = $request->validate(['lineId' => ['required', 'integer'], 'entryKey' => ['required', 'string', 'max:60']]);
        $line = $statement->lines()->findOrFail($data['lineId']);
        $entry = $this->book->find($data['entryKey']);

        if (! $entry || $entry['accountId'] !== $statement->account_id) {
            throw ValidationException::withMessages(['entryKey' => 'That SADEED record is not on this bank account.']);
        }
        if ($line->matched_key) {
            throw ValidationException::withMessages(['lineId' => 'This bank transaction is already matched. Reject the match first.']);
        }
        if (isset($this->reconciler->takenKeys($statement->account_id)[$entry['key']])) {
            throw ValidationException::withMessages(['entryKey' => 'That SADEED record is already matched to another bank transaction.']);
        }
        if (($entry['amount'] > 0) !== ((float) $line->amount > 0)) {
            throw ValidationException::withMessages(['entryKey' => 'Money in can only be matched with money in, and money out with money out.']);
        }

        $confirmed = $line->suggested_key === $entry['key'];
        $equal = abs($entry['amount'] - (float) $line->amount) < 0.0005;
        $line->update([
            'match_status' => $equal ? Line::MATCHED : Line::AMOUNT_MISMATCH,
            'matched_key' => $entry['key'], 'suggested_key' => null, 'suggested_count' => 0, 'matched_manually' => true,
        ]);
        $this->log($request, $statement, $line->id, null, $confirmed ? 'match_confirmed' : 'matched_manually',
            'Matched with '.$entry['title'].' ('.$entry['reference'].')'.($equal ? '' : ' – amounts differ: bank '.number_format((float) $line->amount, 3).', SADEED '.number_format($entry['amount'], 3)).'.');

        return $this->show($request);
    }

    /**
     * Add to SADEED: a bank line with no SADEED record (Missing in SADEED or
     * Unidentified) becomes one - an expense (a bank expense on the account)
     * or income (an Other Receipt on it), as the person chooses - and is
     * matched to it. Dated, referenced and for the amount the bank shows.
     */
    public function add(Request $request): JsonResponse
    {
        $this->mayEdit();
        $statement = $this->statement($request);
        $data = $request->validate([
            'lineId' => ['required', 'integer'],
            'kind' => ['required', Rule::in(['expense', 'income'])],
            'description' => ['nullable', 'string', 'max:160'],
            'category' => ['nullable', Rule::in(BankExpense::CATEGORIES)],
        ]);

        DB::transaction(function () use ($request, $statement, $data) {
            $line = $statement->lines()->lockForUpdate()->findOrFail($data['lineId']);
            if ($line->matched_key || BankExpense::where('statement_line_id', $line->id)->exists() || OtherReceipt::where('statement_line_id', $line->id)->exists()) {
                throw ValidationException::withMessages(['lineId' => 'This bank transaction is already in SADEED.']);
            }
            if (! in_array($line->match_status, [Line::MISSING_IN_SADEED, Line::UNIDENTIFIED], true)) {
                throw ValidationException::withMessages(['lineId' => 'Only a bank transaction SADEED has no record of can be added to SADEED.']);
            }

            $amount = (float) $line->amount;
            $suggested = Differences::suggestion($line->description, $amount);
            $description = trim($data['description'] ?? '') ?: mb_substr($line->description, 0, 160);
            $common = ['account_id' => $statement->account_id, 'description' => $description, 'reference' => $line->reference, 'statement_line_id' => $line->id, 'created_by' => $request->user()->id];

            if ($data['kind'] === 'expense') {
                $category = $data['category'] ?? $suggested['category'] ?? BankExpense::OTHER;
                $record = BankExpense::create([
                    ...$common, 'expense_no' => Numbering::code('BE', 5), 'expense_date' => $line->line_date->format('Y-m-d'),
                    'category' => $category, 'amount' => -$amount,
                ]);
                $key = 'bank-expense:'.$record->id;
                $said = 'Expense ('.$record->expense_no.', '.$category.')';
            } else {
                $record = OtherReceipt::create([
                    ...$common, 'receipt_no' => Numbering::code('OR', 5), 'receipt_date' => $line->line_date->format('Y-m-d'), 'amount' => $amount,
                ]);
                $key = 'receipt:'.$record->id;
                $said = 'Income ('.$record->receipt_no.', Other Receipt)';
            }

            $line->update(['match_status' => Line::MATCHED, 'matched_key' => $key, 'suggested_key' => null, 'suggested_count' => 0, 'matched_manually' => true]);
            $this->log($request, $statement, $line->id, null, 'added_to_sadeed',
                'Added to SADEED as '.$said.' by '.$request->user()->name.': '.$description.', '.number_format($amount, 3).'.');
        });

        return $this->show($request);
    }

    /** Rejects the suggested (or automatic) match: the line goes back to being unmatched. */
    public function reject(Request $request): JsonResponse
    {
        $this->mayEdit();
        $statement = $this->statement($request);
        $line = $statement->lines()->findOrFail($request->validate(['lineId' => ['required', 'integer']])['lineId']);
        $key = $line->suggested_key ?? $line->matched_key;
        if (! $key) {
            throw ValidationException::withMessages(['lineId' => 'This bank transaction has no match to reject.']);
        }
        $entry = $this->book->find($key);
        $line->update(['matched_key' => null, 'suggested_key' => null, 'suggested_count' => 0, 'matched_manually' => false]);
        $line->update(['match_status' => Reconciler::unmatchedStatus($line)]);
        $this->log($request, $statement, $line->id, null, 'match_rejected', 'Rejected match with '.($entry['title'] ?? $key).'.');

        return $this->show($request);
    }

    public function note(Request $request): JsonResponse
    {
        $this->mayEdit();
        $statement = $this->statement($request);
        [$line, $entryKey] = $this->target($request, $statement);
        $note = $request->validate(['note' => ['required', 'string', 'max:1000']])['note'];
        $this->log($request, $statement, $line?->id, $entryKey, 'note', $note);

        return $this->show($request);
    }

    /** Records that the item was reviewed. Nothing else changes. */
    public function review(Request $request): JsonResponse
    {
        $this->mayEdit();
        $statement = $this->statement($request);
        [$line, $entryKey] = $this->target($request, $statement);
        $already = BankReconciliationEvent::where('statement_id', $statement->id)->where('action', 'reviewed')
            ->when($line, fn ($q) => $q->where('line_id', $line->id), fn ($q) => $q->where('entry_key', $entryKey))->exists();
        if (! $already) {
            $this->log($request, $statement, $line?->id, $entryKey, 'reviewed', $request->input('note'));
        }

        return $this->show($request);
    }

    /** The audit trail of one item. */
    public function history(Request $request): JsonResponse
    {
        $this->mayView();
        $statement = $this->statement($request);
        [$line, $entryKey] = $this->target($request, $statement);
        $events = BankReconciliationEvent::with('user:id,name')->where('statement_id', $statement->id)
            ->where(fn ($q) => $line ? $q->where('line_id', $line->id) : $q->where('entry_key', $entryKey))
            ->orderBy('id')->get();
        // Automatic matching is recorded once for the statement; shown with each item it touched.
        $statementEvents = BankReconciliationEvent::with('user:id,name')->where('statement_id', $statement->id)
            ->whereNull('line_id')->whereNull('entry_key')->orderBy('id')->get();

        return response()->json(['data' => $statementEvents->concat($events)->map(fn ($e) => [
            'action' => $e->action, 'note' => $e->note, 'by' => $e->user?->name ?? 'System', 'at' => $e->created_at?->toIso8601String(),
        ])->values()]);
    }

    private function statement(Request $request): BankStatement
    {
        $id = $request->validate(['statementId' => ['required', 'integer']])['statementId'];
        $statement = BankStatement::with('account')->findOrFail($id);
        if ($statement->status !== 'Processed') {
            throw ValidationException::withMessages(['statementId' => 'This statement has not been processed.']);
        }

        return $statement;
    }

    /** @return array{0:?Line, 1:?string} a statement line, or a SADEED record of the statement's account */
    private function target(Request $request, BankStatement $statement): array
    {
        $data = $request->validate([
            'lineId' => ['nullable', 'integer', 'required_without:entryKey'],
            'entryKey' => ['nullable', 'string', 'max:60'],
        ]);
        if (! empty($data['lineId'])) {
            return [$statement->lines()->findOrFail($data['lineId']), null];
        }
        $entry = $this->book->find($data['entryKey']);
        if (! $entry || $entry['accountId'] !== $statement->account_id) {
            throw ValidationException::withMessages(['entryKey' => 'That SADEED record is not on this bank account.']);
        }

        return [null, $entry['key']];
    }

    private function log(Request $request, BankStatement $statement, ?int $lineId, ?string $entryKey, string $action, ?string $note): void
    {
        BankReconciliationEvent::create([
            'statement_id' => $statement->id, 'line_id' => $lineId, 'entry_key' => $entryKey,
            'action' => $action, 'note' => $note, 'user_id' => $request->user()->id,
        ]);
    }
}
