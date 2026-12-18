<?php

namespace App\Services\Dashboard\Categories\Concerns;

use App\Services\Dashboard\DashboardFilters;
use Carbon\CarbonImmutable;
use DateTimeInterface;

/**
 * What the Firm Dashboard's categories share about reading dates (Part III
 * 10.3): whether a day falls in the period or the one before, the months a
 * period spans for the "by month" charts, and a month's own from/to for the
 * link under each of its columns (10.2).
 */
trait ReadsPeriods
{
    protected function day(mixed $value): ?CarbonImmutable
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $value instanceof DateTimeInterface
            ? CarbonImmutable::instance($value)->startOfDay()
            : CarbonImmutable::parse((string) $value)->startOfDay();
    }

    protected function within(mixed $value, CarbonImmutable $from, CarbonImmutable $to): bool
    {
        $day = $this->day($value);

        return $day !== null && $day->gte($from) && $day->lte($to);
    }

    protected function inPeriod(mixed $value, DashboardFilters $filters): bool
    {
        return $this->within($value, $filters->from, $filters->to);
    }

    protected function inPrevious(mixed $value, DashboardFilters $filters): bool
    {
        return $this->within($value, $filters->previousFrom, $filters->previousTo);
    }

    /** @return list<array{key: string, label: string, from: CarbonImmutable, to: CarbonImmutable}> one per month the period touches */
    protected function months(DashboardFilters $filters): array
    {
        $months = [];
        for ($month = $filters->from->startOfMonth(); $month->lte($filters->to); $month = $month->addMonthNoOverflow()) {
            $months[] = [
                'key' => $month->format('Y-m'),
                'label' => $month->format('M Y'),
                // A month cut by the period's edges counts only the days inside it.
                'from' => $month->max($filters->from),
                'to' => $month->endOfMonth()->startOfDay()->min($filters->to),
            ];
        }

        return $months;
    }

    /** The period's dates for a link: the list opens on exactly these days. */
    protected function periodQuery(DashboardFilters $filters, array $more = []): array
    {
        return [...$this->branchQuery($filters), 'from' => $filters->from->toDateString(), 'to' => $filters->to->toDateString(), ...$more];
    }

    protected function branchQuery(DashboardFilters $filters): array
    {
        return $filters->branch ? ['branch' => $filters->branch->id] : [];
    }

    protected function plural(int $count, string $one, ?string $many = null): string
    {
        return $count.' '.($count === 1 ? $one : ($many ?? $one.'s'));
    }

    protected function omr(float $amount): string
    {
        return number_format($amount, 3).' OMR';
    }
}
