<?php

namespace App\Services\Banking;

use App\Models\BankReconciliationEvent;
use App\Models\BankStatement;
use App\Models\BankStatementLine as Line;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Matches a statement's lines with SADEED's records of the same account, and
 * lays the result out for Bank Transactions.
 *
 * Matching (run once, straight after a statement is imported):
 *   1. the SADEED reference appears on the bank line  -> Matched, or Amount
 *      Mismatch when the amounts differ (both are kept and shown)
 *   2. the same amount on the same day, one candidate -> Matched
 *   3. the same amount within a week                  -> Possible Match,
 *      the closest suggested, for a person to confirm or reject
 *   4. nothing                                         -> Missing in SADEED
 *      (money out, or a bank charge/interest line), else Unidentified
 * SADEED records of the period that no line took are Not found in bank
 * statement. A SADEED record is matched to one line at most, across every
 * statement of the account.
 *
 * Only the matching outcome is recorded. No amount, on either side, is ever
 * changed here, and no SADEED record is created (a missing one is added from
 * Bank Transactions, by a person - ReconciliationController::add).
 */
class Reconciler
{
    /** Lines like these are the bank's own doing: they belong in SADEED but are not there. */
    private const BANK_ITEMS = '/charge|fee|commission|interest|profit|vat|tax|stamp|levy/i';

    public function __construct(private BookEntries $book) {}

    public function matchStatement(BankStatement $statement, ?int $userId = null): void
    {
        $taken = $this->takenKeys($statement->account_id, $statement->id);
        $from = $statement->period_from->copy()->subDays(7)->format('Y-m-d');
        $to = $statement->period_to->copy()->addDays(7)->format('Y-m-d');
        $candidates = $this->book->forAccount($statement->account_id, $from, $to)
            ->reject(fn ($e) => isset($taken[$e['key']]))->values();

        foreach ($statement->lines()->orderBy('line_date')->orderBy('id')->get() as $line) {
            $amount = (float) $line->amount;
            $sameSign = $candidates->filter(fn ($e) => ($e['amount'] > 0) === ($amount > 0) && ! isset($taken[$e['key']]));
            $text = self::normal($line->description.' '.$line->reference);

            // 1. By reference.
            $byReference = $sameSign->first(function ($e) use ($text) {
                $ref = self::normal((string) $e['reference']);

                return strlen($ref) >= 4 && str_contains($text, $ref);
            });
            if ($byReference) {
                $equal = abs(abs($byReference['amount']) - abs($amount)) < 0.0005;
                $this->settle($line, $equal ? Line::MATCHED : Line::AMOUNT_MISMATCH, $byReference['key']);
                $taken[$byReference['key']] = true;

                continue;
            }

            // 2 and 3. By amount, then date.
            $date = CarbonImmutable::parse($line->line_date);
            $sameAmount = $sameSign
                ->filter(fn ($e) => abs($e['amount'] - $amount) < 0.0005)
                ->map(fn ($e) => [...$e, 'gap' => abs($date->diffInDays(CarbonImmutable::parse($e['date'])))])
                ->filter(fn ($e) => $e['gap'] <= 7)
                ->sortBy('gap')->values();
            if ($sameAmount->count() === 1 && $sameAmount[0]['gap'] < 1) {
                $this->settle($line, Line::MATCHED, $sameAmount[0]['key']);
                $taken[$sameAmount[0]['key']] = true;

                continue;
            }
            if ($sameAmount->isNotEmpty()) {
                $line->update([
                    'match_status' => Line::POSSIBLE_MATCH, 'matched_key' => null,
                    'suggested_key' => $sameAmount[0]['key'], 'suggested_count' => $sameAmount->count(),
                ]);

                continue;
            }

            // 4. Nothing.
            $line->update(['match_status' => self::unmatchedStatus($line), 'matched_key' => null, 'suggested_key' => null, 'suggested_count' => 0]);
        }

        $counts = $statement->lines()->selectRaw('match_status, count(*) as n')->groupBy('match_status')->pluck('n', 'match_status');
        BankReconciliationEvent::create([
            'statement_id' => $statement->id, 'action' => 'auto_matched', 'user_id' => $userId,
            'note' => ($counts[Line::MATCHED] ?? 0).' of '.$counts->sum().' transactions matched automatically.',
        ]);
    }

    /** Missing in SADEED or Unidentified, for a line nothing matches. */
    public static function unmatchedStatus(Line $line): string
    {
        return (float) $line->amount < 0 || preg_match(self::BANK_ITEMS, $line->description)
            ? Line::MISSING_IN_SADEED
            : Line::UNIDENTIFIED;
    }

    private function settle(Line $line, string $status, string $key): void
    {
        $line->update(['match_status' => $status, 'matched_key' => $key, 'suggested_key' => null, 'suggested_count' => 0]);
    }

    /** SADEED records already matched to a line of this account (optionally not counting one statement). */
    public function takenKeys(int $accountId, ?int $exceptStatement = null): array
    {
        return Line::query()
            ->whereHas('statement', fn ($q) => $q->where('account_id', $accountId)->when($exceptStatement, fn ($q) => $q->where('id', '!=', $exceptStatement)))
            ->whereNotNull('matched_key')
            ->pluck('matched_key')->flip()->map(fn () => true)->all();
    }

    /** Letters and digits only, in capitals: "TRX-2026/00412" and "trx 2026 00412" agree. */
    public static function normal(string $text): string
    {
        return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $text));
    }

    /* ------------------------------------------------------ the layout */

    /**
     * The statement's rows for Bank Transactions: every bank line, then every
     * SADEED record of the period no line took.
     *
     * @return Collection<int, array>
     */
    public function rows(BankStatement $statement): Collection
    {
        $statement->loadMissing('lines', 'account');
        $events = BankReconciliationEvent::with('user:id,name')->where('statement_id', $statement->id)->orderBy('id')->get();
        $reviewOf = fn ($lineId, $key) => $events->first(fn ($e) => $e->action === 'reviewed' && ($lineId ? (int) $e->line_id === (int) $lineId : $e->entry_key === $key));
        $notesOf = fn ($lineId, $key) => $events->filter(fn ($e) => $e->action === 'note' && ($lineId ? (int) $e->line_id === (int) $lineId : $e->entry_key === $key))->count();
        $shapeReview = fn ($e) => $e ? ['by' => $e->user?->name, 'at' => $e->created_at?->toIso8601String()] : null;

        $rows = collect();
        foreach ($statement->lines as $line) {
            $entry = $line->matched_key ? $this->book->find($line->matched_key) : null;
            $suggested = $line->suggested_key ? $this->book->find($line->suggested_key) : null;
            $rows->push([
                'id' => 'line:'.$line->id,
                'lineId' => $line->id,
                'entryKey' => $line->matched_key,
                'date' => $line->line_date->format('Y-m-d'),
                // A matched line reads as the SADEED record it is.
                'title' => $entry['title'] ?? $line->description,
                'details' => $entry['details'] ?? array_values(array_filter([$line->reference ? 'REF: '.$line->reference : null])),
                'bankDescription' => $line->description,
                'bankReference' => $line->reference,
                'amount' => (float) ($entry['amount'] ?? $line->amount),
                'bankAmount' => (float) $line->amount,
                'bookAmount' => $entry ? (float) $entry['amount'] : null,
                'source' => $entry ? 'sadeed' : 'bank',
                'sourceKind' => $entry['kind'] ?? null,
                'recordPath' => $entry['recordPath'] ?? null,
                'status' => $line->match_status,
                'matchedManually' => $line->matched_manually,
                'suggestedCount' => $line->suggested_count,
                'suggested' => $suggested,
                'reviewed' => $shapeReview($reviewOf($line->id, null)),
                'notes' => $notesOf($line->id, null),
            ]);
        }

        $taken = $this->takenKeys($statement->account_id);
        $suggestedKeys = $statement->lines->pluck('suggested_key')->filter()->flip();
        $entries = $this->book->forAccount($statement->account_id, $statement->period_from->format('Y-m-d'), $statement->period_to->format('Y-m-d'))
            ->reject(fn ($e) => isset($taken[$e['key']]) || isset($suggestedKeys[$e['key']]));
        foreach ($entries as $entry) {
            $rows->push([
                'id' => 'entry:'.$entry['key'],
                'lineId' => null,
                'entryKey' => $entry['key'],
                'date' => $entry['date'],
                'title' => $entry['title'],
                'details' => $entry['details'],
                'bankDescription' => null,
                'bankReference' => null,
                'amount' => (float) $entry['amount'],
                'bankAmount' => null,
                'bookAmount' => (float) $entry['amount'],
                'source' => 'sadeed',
                'sourceKind' => $entry['kind'],
                'recordPath' => $entry['recordPath'],
                'status' => 'not_in_statement',
                'matchedManually' => false,
                'suggestedCount' => 0,
                'suggested' => null,
                'reviewed' => $shapeReview($reviewOf(null, $entry['key'])),
                'notes' => $notesOf(null, $entry['key']),
            ]);
        }

        // Why each row that is not matched is not, and how a bank line SADEED lacks would be added.
        $rows = $rows->map(fn ($row) => [
            ...$row,
            'reason' => Differences::reason($row, $rows),
            'suggestion' => $row['lineId'] && in_array($row['status'], [Line::MISSING_IN_SADEED, Line::UNIDENTIFIED], true)
                ? Differences::suggestion((string) $row['bankDescription'], (float) $row['bankAmount'])
                : null,
        ]);

        return $rows->sortBy([['date', 'desc'], ['id', 'asc']])->values();
    }

    /**
     * The Reconciliation Summary: the book balance at the statement's closing
     * date against the bank's, and what is left to look at.
     */
    public function summary(BankStatement $statement, ?Collection $rows = null): array
    {
        $rows ??= $this->rows($statement);
        $book = $this->book->balance($statement->account, $statement->period_to->format('Y-m-d'));
        $bank = $statement->bankClosingBalance();
        $exceptions = $rows->where('status', '!=', Line::MATCHED);
        $difference = $bank === null ? null : round($book - $bank, 3);

        return [
            'statementId' => $statement->id,
            'accountId' => $statement->account_id,
            'closingDate' => $statement->period_to->format('Y-m-d'),
            'sadeedBalance' => $book,
            'bankBalance' => $bank,
            'difference' => $difference,
            'explanation' => Differences::summary($rows, $difference),
            'counts' => [
                'all' => $rows->count(),
                'matched' => $rows->count() - $exceptions->count(),
                'review' => $exceptions->count(),
            ],
            'requiringReview' => $exceptions->whereNull('reviewed')->count(),
        ];
    }
}
