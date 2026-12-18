<?php

namespace App\Services\Dashboard;

use App\Models\FirmBranch;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;

/**
 * The Firm Dashboard's filters (Part III 10.3, 10.4), read once and handed to
 * every category, so a figure, its chart, its drill-through list and its
 * export are worked out from the same choice:
 *
 *   branch       a branch id, or none for All Branches
 *   period       month | quarter | year | custom (from, to); default quarter
 *   client, department, employee   where the category offers them
 *
 * `from`..`to` is the selected period; `previousFrom`..`previousTo` the period
 * of the same length just before it, for comparisons. Balances ("as of
 * today") are read at `asOf`, which is `to` when the period has ended and
 * today otherwise.
 */
final class DashboardFilters
{
    public const PERIODS = ['month', 'quarter', 'year', 'custom'];

    public function __construct(
        public readonly string $period,
        public readonly CarbonImmutable $from,
        public readonly CarbonImmutable $to,
        public readonly CarbonImmutable $previousFrom,
        public readonly CarbonImmutable $previousTo,
        public readonly ?FirmBranch $branch = null,
        public readonly ?int $clientId = null,
        public readonly ?string $department = null,
        public readonly ?int $employeeId = null,
    ) {}

    public static function fromRequest(Request $request): self
    {
        $data = $request->validate([
            'period' => ['nullable', 'in:'.implode(',', self::PERIODS)],
            'from' => ['required_if:period,custom', 'nullable', 'date_format:Y-m-d'],
            'to' => ['required_if:period,custom', 'nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'branch' => ['nullable', 'integer', 'exists:firm_branches,id'],
            'client' => ['nullable', 'integer', 'exists:clients,id'],
            'department' => ['nullable', 'string', 'max:80'],
            'employee' => ['nullable', 'integer', 'exists:employees,id'],
        ]);

        $today = CarbonImmutable::today();
        $period = $data['period'] ?? 'quarter';
        [$from, $to] = match ($period) {
            'month' => [$today->startOfMonth(), $today->endOfMonth()->startOfDay()],
            'year' => [$today->startOfYear(), $today->endOfYear()->startOfDay()],
            'custom' => [CarbonImmutable::parse($data['from']), CarbonImmutable::parse($data['to'])],
            default => [$today->startOfQuarter(), $today->endOfQuarter()->startOfDay()],
        };

        // The period before: whole months, quarters and years line up with
        // their own kind; a custom range is followed back by its own length.
        [$previousFrom, $previousTo] = match ($period) {
            'month' => [$from->subMonthNoOverflow(), $from->subDay()],
            'quarter' => [$from->subMonthsNoOverflow(3), $from->subDay()],
            'year' => [$from->subYear(), $from->subDay()],
            default => [$from->subDays($from->diffInDays($to) + 1), $from->subDay()],
        };

        return new self(
            $period, $from, $to, $previousFrom, $previousTo,
            isset($data['branch']) ? FirmBranch::find($data['branch']) : null,
            isset($data['client']) ? (int) $data['client'] : null,
            $data['department'] ?? null,
            isset($data['employee']) ? (int) $data['employee'] : null,
        );
    }

    /** The day balances are read at: the period's end once it is over, else today. */
    public function asOf(): CarbonImmutable
    {
        return $this->to->isPast() ? $this->to : CarbonImmutable::today();
    }

    /** The query the frontend sends back for drill-through links, so the list opens on the same choice. */
    public function query(): array
    {
        return array_filter([
            'branch' => $this->branch?->id,
            'from' => $this->from->toDateString(),
            'to' => $this->to->toDateString(),
            'client' => $this->clientId,
            'department' => $this->department,
            'employee' => $this->employeeId,
        ], fn ($v) => $v !== null && $v !== '');
    }

    public function describe(): array
    {
        $label = fn (CarbonImmutable $a, CarbonImmutable $b) => $a->format('d M Y').' – '.$b->format('d M Y');

        return [
            'period' => $this->period,
            'from' => $this->from->toDateString(),
            'to' => $this->to->toDateString(),
            'label' => $label($this->from, $this->to),
            'previous' => ['from' => $this->previousFrom->toDateString(), 'to' => $this->previousTo->toDateString(), 'label' => $label($this->previousFrom, $this->previousTo)],
            'asOf' => $this->asOf()->toDateString(),
            'branch' => $this->branch ? ['id' => $this->branch->id, 'name' => $this->branch->name] : null,
        ];
    }
}
