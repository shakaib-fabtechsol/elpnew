<?php

namespace App\Services\Banking;

use App\Models\BankExpense;
use App\Models\BankStatementLine as Line;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Says where a statement and SADEED differ, in plain words: why each row that
 * is not matched is not, what an unrecorded bank line most likely is and how
 * it would be added to SADEED, and what the Reconciliation Summary's
 * Difference is made of.
 *
 * Everything is worked out from the data - the line's direction, amount and
 * the words the bank used, and the nearest SADEED records - so the same
 * statement always reads the same way.
 */
class Differences
{
    private const CHARGE = '/charge|fee|commission|\bvat\b|\btax\b|stamp|levy|penalty/i';

    private const INTEREST = '/interest|profit/i';

    private const REFUND = '/refund|reversal|reversed|return/i';

    private const TRANSFER = '/transfer|\btrf\b|\btrx\b|swift|remit/i';

    /** How far (in days) a SADEED record or bank line may be to be named as the nearest one. */
    private const NEAR_DAYS = 10;

    /**
     * Why one row is not matched, or null for a matched or suggested row.
     *
     * @param  array  $row  a row of Reconciler::rows()
     * @param  Collection  $rows  every row of the statement, for the nearest candidate
     */
    public static function reason(array $row, Collection $rows): ?string
    {
        return match ($row['status']) {
            Line::MISSING_IN_SADEED, Line::UNIDENTIFIED => self::unrecorded($row, $rows),
            Line::AMOUNT_MISMATCH => self::mismatch($row),
            'not_in_statement' => self::notInStatement($row, $rows),
            default => null,
        };
    }

    /**
     * How a bank line SADEED has no record of would be added: an expense for
     * money out, income (an Other Receipt) for money in.
     *
     * @return array{kind: string, category: ?string, reason: string}
     */
    public static function suggestion(string $description, float $amount): array
    {
        if ($amount < 0) {
            $charge = (bool) preg_match(self::CHARGE, $description) || preg_match(self::INTEREST, $description);

            return [
                'kind' => 'expense',
                'category' => $charge ? BankExpense::BANK_CHARGES : BankExpense::OTHER,
                'reason' => $charge
                    ? 'Money out of the account that the bank describes as a charge or fee: an expense under Bank Charges.'
                    : 'Money out of the account with no record in SADEED: an expense.',
            ];
        }

        return [
            'kind' => 'income',
            'category' => null,
            'reason' => match (true) {
                (bool) preg_match(self::INTEREST, $description) => 'Interest or profit the bank credited: income, recorded as an Other Receipt.',
                (bool) preg_match(self::REFUND, $description) => 'A refund credited to the account: income, recorded as an Other Receipt.',
                default => 'Money into the account with no record in SADEED: income, recorded as an Other Receipt.',
            },
        ];
    }

    /**
     * What the Difference is made of: "Difference of 285.000: 1 bank charge
     * not in SADEED (15.000), 1 unrecorded credit (300.000), ...".
     */
    public static function summary(Collection $rows, ?float $difference): ?string
    {
        if ($difference === null) {
            return null;
        }
        $groups = [
            'charges' => [['bank charge not in SADEED', 'bank charges not in SADEED'], 0, 0.0],
            'payments' => [['payment not in SADEED', 'payments not in SADEED'], 0, 0.0],
            'credits' => [['unrecorded credit', 'unrecorded credits'], 0, 0.0],
            'mismatches' => [['amount mismatch', 'amount mismatches'], 0, 0.0],
            'book' => [['SADEED record not on the statement', 'SADEED records not on the statement'], 0, 0.0],
        ];
        $explained = 0.0;
        foreach ($rows as $row) {
            [$group, $effect] = match (true) {
                in_array($row['status'], [Line::MISSING_IN_SADEED, Line::UNIDENTIFIED], true) => [
                    $row['bankAmount'] > 0 ? 'credits' : (preg_match(self::CHARGE, (string) $row['bankDescription']) ? 'charges' : 'payments'),
                    -$row['bankAmount'],
                ],
                $row['status'] === Line::AMOUNT_MISMATCH => ['mismatches', $row['bookAmount'] - $row['bankAmount']],
                $row['status'] === 'not_in_statement' => ['book', $row['bookAmount']],
                default => [null, 0.0],
            };
            if (! $group) {
                continue;
            }
            $groups[$group][1]++;
            $groups[$group][2] += abs($effect);
            $explained += $effect;
        }

        $parts = [];
        foreach ($groups as [$label, $count, $sum]) {
            if ($count) {
                $parts[] = $count.' '.$label[$count === 1 ? 0 : 1].' ('.self::money($sum).')';
            }
        }
        $rest = round($difference - $explained, 3);
        if (abs($rest) >= 0.0005) {
            $parts[] = self::money(abs($rest)).' from before the statement period (the opening balances differ)';
        }

        if (abs($difference) < 0.0005) {
            return $parts
                ? 'No difference at the closing date: the open items cancel out — '.implode(', ', $parts).'.'
                : 'No difference: SADEED and the bank agree at the closing date.';
        }

        return 'Difference of '.self::money(abs($difference)).': '.implode(', ', $parts).'.';
    }

    /* ----------------------------------------------------------- reasons */

    private static function unrecorded(array $row, Collection $rows): string
    {
        $amount = (float) $row['bankAmount'];
        $text = (string) $row['bankDescription'];
        $money = self::money(abs($amount));

        $reason = $amount < 0
            ? match (true) {
                (bool) preg_match(self::CHARGE, $text) => 'Bank charge on the statement with no matching expense in SADEED — likely a fee the bank deducted.',
                (bool) preg_match(self::INTEREST, $text) => 'Interest of '.$money.' charged by the bank with no matching expense in SADEED.',
                (bool) preg_match(self::TRANSFER, $text) => 'Transfer of '.$money.' out of the account with no payment or transfer in SADEED — likely paid but never entered.',
                default => 'Payment of '.$money.' left the account with no matching expense in SADEED — likely paid but never entered.',
            }
        : match (true) {
            (bool) preg_match(self::INTEREST, $text) => 'Interest or profit of '.$money.' credited by the bank with no receipt in SADEED.',
            (bool) preg_match(self::REFUND, $text) => 'Refund of '.$money.' credited with no receipt in SADEED.',
            (bool) preg_match(self::TRANSFER, $text) => 'Incoming transfer of '.$money.' with no invoice payment, receipt or transfer in SADEED.',
            default => 'Credit of '.$money.' with no invoice payment or receipt in SADEED.',
        };

        $near = self::nearest($row, $rows->where('status', 'not_in_statement'), 'bookAmount');

        return $near
            ? $reason.' Nearest SADEED record: '.$near['title'].' ('.self::money(abs($near['bookAmount'])).', '.self::day($near['date']).').'
            : $reason;
    }

    private static function mismatch(array $row): string
    {
        $bank = abs((float) $row['bankAmount']);
        $book = abs((float) $row['bookAmount']);
        $gap = self::money(abs($bank - $book));
        $out = $row['bankAmount'] < 0;
        $what = $bank > $book
            ? ($out ? $gap.' more left the account' : $gap.' more came in')
            : ($out ? $gap.' less left the account' : $gap.' less came in');

        return 'Bank shows '.self::money($bank).', SADEED '.self::money($book).' — '.$what.' than SADEED records.';
    }

    private static function notInStatement(array $row, Collection $rows): string
    {
        $amount = (float) $row['bookAmount'];
        $reason = 'SADEED records '.self::money(abs($amount)).($amount < 0 ? ' paid out' : ' received').' on '.self::day($row['date'])
            .' but the statement shows no such '.($amount < 0 ? 'debit' : 'credit').' — not yet cleared by the bank, or recorded on the wrong account.';
        $near = self::nearest($row, $rows->whereIn('status', [Line::MISSING_IN_SADEED, Line::UNIDENTIFIED]), 'bankAmount');

        return $near
            ? $reason.' Nearest unmatched bank line: '.$near['bankDescription'].' ('.self::money(abs($near['bankAmount'])).', '.self::day($near['date']).').'
            : $reason;
    }

    /** The other side's row closest in amount (same direction, within NEAR_DAYS, at most half again apart), if any. */
    private static function nearest(array $row, Collection $others, string $amountKey): ?array
    {
        $amount = (float) ($row['bankAmount'] ?? $row['bookAmount']);
        $date = CarbonImmutable::parse($row['date']);

        return $others
            ->filter(fn ($o) => ($o[$amountKey] > 0) === ($amount > 0)
                && abs($date->diffInDays(CarbonImmutable::parse($o['date']))) <= self::NEAR_DAYS
                && abs(abs($o[$amountKey]) - abs($amount)) <= max(abs($o[$amountKey]), abs($amount)) / 2)
            ->sortBy(fn ($o) => abs(abs($o[$amountKey]) - abs($amount)))
            ->first();
    }

    private static function money(float $value): string
    {
        return number_format($value, 3);
    }

    private static function day(string $date): string
    {
        return CarbonImmutable::parse($date)->format('d M');
    }
}
