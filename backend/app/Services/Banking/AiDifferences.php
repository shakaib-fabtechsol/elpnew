<?php

namespace App\Services\Banking;

use App\Models\BankExpense;
use App\Models\BankStatement;
use App\Models\BankStatementLine as Line;
use App\Services\Ai\AiClient;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Schema;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/**
 * The AI's reading of a reconciliation: where the statement and SADEED part
 * ways, and what to do about each row that differs. A line SADEED has no
 * record of is read as an expense or income (and an expense's category), so
 * Add to SADEED can add it in one step.
 *
 * The AI only explains and suggests. The figures are the server's own and
 * the AI is given them: it is told not to work out new ones, and whatever it
 * answers is checked against the rows before it is shown - a row it names
 * must exist, an expense or income only for a line that can be added, a
 * category only from the list. Its answer is kept until the rows change, so
 * opening the page again does not ask again. With no AI, or when the service
 * does not answer, the rules' reading (Differences) stands, and says so.
 */
final class AiDifferences
{
    /** How many differing rows are sent; a statement with more is read in part. */
    private const MOST = 80;

    public function __construct(private AiClient $ai) {}

    /**
     * @param  Collection  $rows  Reconciler::rows()
     * @param  array  $summary  Reconciler::summary()
     * @return array{engine:string,overview:?string,rows:array<string,array{reason:?string,suggestion:?array}>,notes:list<string>}
     */
    public function explain(BankStatement $statement, Collection $rows, array $summary): array
    {
        $differing = $rows->where('status', '!=', Line::MATCHED)->take(self::MOST)->values();
        if ($differing->isEmpty()) {
            return ['engine' => 'rules', 'overview' => $summary['explanation'], 'rows' => [], 'notes' => []];
        }

        if (! $this->ai->available()) {
            return $this->rules($summary, 'AI is not switched on, so the system\'s own reading is shown.');
        }

        $facts = $this->facts($statement, $differing, $summary);
        $key = 'banking-ai:'.$statement->id.':'.$this->ai->engine().':'.md5(json_encode($facts));

        if ($kept = Cache::get($key)) {
            return $kept;
        }

        try {
            $answer = $this->ai->json($this->instructions(), json_encode($facts, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), $this->schema());
        } catch (AiUnavailable $down) {
            return $this->rules($summary, $down->getCode() === 429
                ? 'The AI usage limit has been reached for now, so the system\'s own reading is shown.'
                : 'The AI service could not be reached, so the system\'s own reading is shown.');
        }

        $result = ['engine' => $this->ai->engine(), ...$this->checked($answer, $differing), 'notes' => []];
        if (! $result['overview'] && ! $result['rows']) {
            return $this->rules($summary, 'The AI gave no usable answer, so the system\'s own reading is shown.');
        }
        $result['overview'] ??= $summary['explanation'];
        Cache::put($key, $result, now()->addDays(7));

        return $result;
    }

    private function rules(array $summary, string $note): array
    {
        return ['engine' => 'rules', 'overview' => $summary['explanation'], 'rows' => [], 'notes' => [$note]];
    }

    /**
     * What the AI is told: the account, the balances, and each row that
     * differs with the system's own reason. Amounts and dates are written the
     * way SADEED writes them ("35,177.500", "28 Nov 2026"), so the AI's
     * sentences read like the rest of the page: it copies them, it does not
     * format them. Money out and money in are said in words, not with a sign.
     */
    private function facts(BankStatement $statement, Collection $differing, array $summary): array
    {
        $money = fn ($value) => $value === null ? null : number_format(abs((float) $value), 3);
        $signed = fn ($value) => $value === null ? null : $money($value).((float) $value < 0 ? ' out' : ' in');
        $date = fn ($value) => $value ? CarbonImmutable::parse($value)->format('d M Y') : null;
        $difference = $summary['difference'];

        return [
            'bank' => $statement->account?->bank_name,
            'period' => $date($statement->period_from).' to '.$date($statement->period_to),
            'sadeedBalanceAtClosingDate' => $money($summary['sadeedBalance']),
            'bankBalanceAtClosingDate' => $money($summary['bankBalance']),
            'difference' => $difference === null ? null : ($money($difference).match (true) {
                $difference > 0 => ' (SADEED shows more than the bank)',
                $difference < 0 => ' (the bank shows more than SADEED)',
                default => ' (they agree)',
            }),
            'systemExplanation' => $summary['explanation'],
            'expenseCategories' => BankExpense::CATEGORIES,
            'rows' => $differing->map(fn ($row) => [
                'rowId' => $row['id'],
                'date' => $date($row['date']),
                'status' => $row['status'],
                'canBeAddedToSadeed' => $this->addable($row),
                'bankDescription' => $row['bankDescription'],
                'bankReference' => $row['bankReference'],
                'bankAmount' => $signed($row['bankAmount']),
                'sadeedRecord' => $row['source'] === 'sadeed' ? $row['title'] : null,
                'sadeedAmount' => $signed($row['bookAmount']),
                'systemReason' => $row['reason'],
            ])->all(),
        ];
    }

    private function instructions(): string
    {
        return <<<'TEXT'
        You help the accountant of an Omani law firm reconcile a bank statement with SADEED, the firm's own books.
        You are given the balances at the statement's closing date and every row that is not matched:
        - missing_in_sadeed / unidentified: on the bank statement, with no record in SADEED.
        - amount_mismatch: on both, for different amounts.
        - possible_match: SADEED has a likely record that has not been confirmed.
        - not_in_statement: recorded in SADEED, not on the bank statement.
        Each amount says whether the money went out of the account or came in.

        Write:
        1. overview: two to four plain sentences saying where the books and the bank part ways and what most likely
           happened (for example a fee the bank deducted that nobody entered, a payment made but never recorded, a
           typing error in an amount, a transfer recorded on the wrong account or not yet cleared), and what to do first.
        2. For each row given, one finding: reason - one or two short sentences on why this row differs and what to
           check or do; and, only where canBeAddedToSadeed is true, kind - "expense" or "income" - with category (for
           an expense, one of expenseCategories) and suggestionReason, one sentence on why.
           Money out is normally an expense and money in normally income; say otherwise only when the bank's own
           words clearly show it (for example a reversed fee coming back in).

        Use only the figures given; never invent a figure, a date, a name or a record. Copy every amount and date
        exactly as it is written in the facts (amounts like 35,177.500, dates like 28 Nov 2026): never reformat them,
        never put a minus or plus sign before an amount, and never write a currency name or code after it (the page
        shows the currency). Say the difference as "a difference of 285.000" and say in words which side is higher.
        Where canBeAddedToSadeed is false, kind, category and suggestionReason are null.
        TEXT;
    }

    private function schema(): array
    {
        return Schema::object([
            'overview' => Schema::string(),
            'findings' => Schema::list(Schema::object([
                'rowId' => Schema::string(),
                'reason' => Schema::string(),
                'kind' => Schema::string(true, ['expense', 'income']),
                'category' => Schema::string(true, BankExpense::CATEGORIES),
                'suggestionReason' => Schema::string(true),
            ])),
        ]);
    }

    /** The answer, kept only where it fits the rows. */
    private function checked(array $answer, Collection $differing): array
    {
        $text = fn ($value, int $max) => is_string($value) && trim($value) !== '' ? mb_substr(trim($value), 0, $max) : null;
        $byId = $differing->keyBy('id');

        $rows = [];
        foreach (is_array($answer['findings'] ?? null) ? $answer['findings'] : [] as $finding) {
            $row = $byId->get($finding['rowId'] ?? null);
            if (! $row) {
                continue;
            }
            $kind = $this->addable($row) && in_array($finding['kind'] ?? null, ['expense', 'income'], true) ? $finding['kind'] : null;
            $category = in_array($finding['category'] ?? null, BankExpense::CATEGORIES, true) ? $finding['category'] : BankExpense::OTHER;
            $rows[$row['id']] = [
                'reason' => $text($finding['reason'] ?? null, 400),
                'suggestion' => $kind ? [
                    'kind' => $kind,
                    'category' => $kind === 'expense' ? $category : null,
                    'reason' => $text($finding['suggestionReason'] ?? null, 300) ?? ($row['suggestion']['reason'] ?? ''),
                ] : null,
            ];
        }

        return ['overview' => $text($answer['overview'] ?? null, 1200), 'rows' => $rows];
    }

    private function addable(array $row): bool
    {
        return (bool) $row['lineId'] && in_array($row['status'], [Line::MISSING_IN_SADEED, Line::UNIDENTIFIED], true);
    }
}
