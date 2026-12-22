<?php

namespace App\Services\Dashboard\Categories;

use App\Enums\RequestStatus;
use App\Http\Controllers\Api\PayrollController;
use App\Models\AssistanceRequest;
use App\Models\Bonus;
use App\Models\Employee;
use App\Models\EntitlementRequest;
use App\Models\GeneralRequest;
use App\Models\Leave;
use App\Models\Loan;
use App\Models\Payroll;
use App\Models\PayrollLine;
use App\Models\SalaryAdvance;
use App\Models\User;
use App\Services\Dashboard\Categories\Concerns\ReadsPeriods;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Figures;
use App\Services\Payroll\PayrollIntelligence;
use App\Services\Permissions\Access;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Human Resources (Part III 10.1): the people of the firm, who is away, the
 * leave taken, what the payroll cost and which employee requests are waiting.
 *
 * Read only as far as the user's record access reaches (Access::restrict),
 * like the Employees list. Payroll is confidential: its figures are shown only
 * to those who may open the Payroll Run (salaries.view); anybody else with HR
 * access still sees the rest of the category.
 */
class HumanResourcesCategory implements Category
{
    use ReadsPeriods;

    public const PAYROLL_PERMISSION = 'salaries.view';

    /** A payroll change from the period before worth bringing up (Part III 10.5). */
    public const UNUSUAL_PAYROLL_CHANGE = 0.10;

    /** A request left waiting longer than this is brought up. */
    public const PENDING_DAYS = 7;

    /** Payrolls whose figures are final: approved, and paid or being paid. */
    private const FINAL_PAYROLLS = [Payroll::APPROVED, Payroll::PARTIALLY_PAID, Payroll::PAID];

    /** Money requests: model => [type, label on Financial Requests, its request date]. */
    private const MONEY_REQUESTS = [
        SalaryAdvance::class => ['advance', 'Salary Advance', 'requested_on'],
        Loan::class => ['loan', 'Loan Request', 'requested_on'],
        AssistanceRequest::class => ['assistance', 'Financial Assistance', 'request_date'],
        EntitlementRequest::class => ['entitlement', 'Entitlement', 'request_date'],
        Bonus::class => ['bonus', 'Bonus', 'recorded_on'],
    ];

    /** Entitlements as Financial Requests labels them, so its Request Type filter finds them. */
    private const ENTITLEMENT_LABELS = [
        'leaveEncashment' => 'Leave Encashment',
        'overtime' => 'Overtime',
        'medical' => 'Medical Reimbursement',
        'transport' => 'Transport Allowance',
        'travel' => 'Travel Allowance',
        'airTicket' => 'Air Ticket Allowance',
        'notice' => 'Notice Pay',
        'endOfService' => 'End of Service',
    ];

    public function key(): string
    {
        return 'human-resources';
    }

    public function title(): string
    {
        return 'Human Resources';
    }

    public function filters(): array
    {
        return ['branch', 'period', 'department', 'employee'];
    }

    public function allows(User $user): bool
    {
        return Access::allows($user, 'employees.view');
    }

    public function build(DashboardFilters $filters, User $user): array
    {
        $asOf = $filters->asOf();
        $people = $this->people($filters, $user)->get();
        $active = $people->where('status', 'Active');
        $ids = $people->pluck('id')->all();
        $listQuery = $this->listQuery($filters);

        $lawyers = $active->filter(fn (Employee $e) => self::isLawyer($e));
        $leaves = Leave::query()->whereIn('employee_id', $ids)->where('status', 'Approved')
            ->where('starts_on', '<=', $filters->to->max($asOf)->toDateString())
            ->where('ends_on', '>=', $filters->previousFrom->toDateString())
            ->get();
        $onLeave = $leaves->filter(fn (Leave $l) => $this->day($l->starts_on)->lte($asOf) && $this->day($l->ends_on)->gte($asOf))
            ->pluck('employee_id')->unique()->intersect($active->pluck('id'));
        $daysIn = fn (CarbonImmutable $from, CarbonImmutable $to) => $leaves->sum(fn (Leave $l) => $this->overlap($l, $from, $to));

        $kpis = [
            Figures::balance('employees', 'Active Employees', $active->count(), 'number', Figures::link('/employees', [...$listQuery, 'status' => 'Active'])),
            Figures::balance('lawyers', 'Lawyers', $lawyers->count(), 'number', Figures::link('/employees', [...$listQuery, 'status' => 'Active', 'practiceLevel' => 'any'])),
            Figures::balance('onLeave', 'On Leave Today', $onLeave->count(), 'number', Figures::link('/employees', [...$listQuery, 'status' => 'Active', 'leave' => 'on'])),
            Figures::period('leaveDays', 'Leave Days Taken', $daysIn($filters->from, $filters->to), $daysIn($filters->previousFrom, $filters->previousTo), 'number', Figures::link('/employees', [...$listQuery, 'from' => $filters->from->toDateString(), 'to' => $filters->to->toDateString()])),
        ];

        $pending = $this->pendingRequests($ids, $user, $asOf);
        $kpis[] = Figures::balance('pendingRequests', 'Pending Requests', $pending->count(), 'number', Figures::link('/financial-requests', [...$this->branchQuery($filters), 'stage' => 'administration', 'period' => 'all']), $pending->isNotEmpty() ? 'bad' : null);

        $charts = [[
            'key' => 'headcountByDepartment',
            'title' => 'Headcount by Department',
            'type' => 'bars',
            'format' => 'number',
            'series' => [['name' => 'Active Employees', 'points' => $active->groupBy(fn (Employee $e) => $e->department ?: 'Unassigned')
                ->map(fn (Collection $group, string $department) => [
                    'label' => $department,
                    'value' => $group->count(),
                    'link' => Figures::link('/employees', [...$listQuery, 'status' => 'Active', 'department' => $department === 'Unassigned' ? null : $department]),
                ])->sortByDesc('value')->values()->all()]],
        ], [
            'key' => 'pendingByType',
            'title' => 'Pending Requests by Type',
            'type' => 'bars',
            'format' => 'number',
            'series' => [['name' => 'Pending', 'points' => $pending->groupBy('group')->map(fn (Collection $group, string $name) => [
                'label' => $name,
                'value' => $group->count(),
                'link' => $group->first()['groupLink'],
            ])->sortByDesc('value')->values()->all()]],
        ]];

        $findings = [];
        $payrollAllowed = Access::allows($user, self::PAYROLL_PERMISSION);
        if ($payrollAllowed) {
            [$kpi, $chart, $finding] = $this->payroll($filters, $ids);
            array_splice($kpis, 4, 0, [$kpi]);
            $charts[] = $chart;
            if ($finding) {
                $findings[] = $finding;
            }
            if ($intelligence = $this->payrollIntelligence($filters, $user)) {
                $findings[] = $intelligence;
            }
        }

        $tables = [[
            'key' => 'pendingRequests',
            'title' => 'Pending Requests (Oldest First)',
            'columns' => [
                ['key' => 'number', 'label' => 'Request No.'],
                ['key' => 'type', 'label' => 'Type'],
                ['key' => 'employee', 'label' => 'Employee'],
                ['key' => 'date', 'label' => 'Requested'],
                ['key' => 'waiting', 'label' => 'Days Waiting', 'format' => 'number'],
            ],
            'rows' => $pending->sortByDesc('waiting')->take(10)->map(fn (array $r) => [
                'number' => $r['number'],
                'type' => $r['type'],
                'employee' => $r['employee'],
                'date' => $r['date'],
                'waiting' => $r['waiting'],
                'link' => $r['link'],
            ])->values()->all(),
            'link' => Figures::link('/financial-requests', [...$this->branchQuery($filters), 'stage' => 'administration', 'period' => 'all']),
        ]];

        $late = $pending->filter(fn (array $r) => $r['waiting'] > self::PENDING_DAYS);
        if ($late->isNotEmpty()) {
            $findings[] = Figures::finding(
                $late->max('waiting') > 30 ? 'risk' : 'attention',
                $this->plural($late->count(), 'employee request').' pending for more than '.self::PENDING_DAYS.' days; the oldest has waited '.$this->plural((int) $late->max('waiting'), 'day').'.',
                Figures::link('/financial-requests', [...$this->branchQuery($filters), 'stage' => 'administration', 'period' => 'all']),
            );
        }

        return ['kpis' => $kpis, 'charts' => $charts, 'tables' => $tables, 'findings' => $findings];
    }

    /**
     * A lawyer as the Employees list counts one: admitted to a court (a
     * practice level or grade naming one), or in a lawyer's job.
     */
    public static function isLawyer(Employee $employee): bool
    {
        return (bool) preg_match('/trainee|primary|appeal|supreme/i', (string) ($employee->practice_level ?: $employee->grade))
            || in_array($employee->occupation, ['Lawyer', 'Trainee Lawyer'], true);
    }

    /** The employees in view: the filters chosen, within the user's record access. */
    private function people(DashboardFilters $filters, User $user): Builder
    {
        return Access::restrict(Employee::query(), $user, 'id')
            ->when($filters->branch, fn (Builder $q) => $q->where('branch', $filters->branch->name))
            ->when($filters->department, fn (Builder $q, string $d) => $q->where('department', $d))
            ->when($filters->employeeId, fn (Builder $q, int $id) => $q->whereKey($id));
    }

    /** The Employees list's own filter keys for the same choice. */
    private function listQuery(DashboardFilters $filters): array
    {
        return array_filter([...$this->branchQuery($filters), 'department' => $filters->department], fn ($v) => $v !== null);
    }

    /** Days of a leave that fall between two days, both counted. */
    private function overlap(Leave $leave, CarbonImmutable $from, CarbonImmutable $to): int
    {
        $start = $this->day($leave->starts_on)?->max($from);
        $end = $this->day($leave->ends_on)?->min($to);

        return $start && $end && $start->lte($end) ? (int) $start->diffInDays($end) + 1 : 0;
    }

    /**
     * What the final payrolls of the period cost the firm (gross pay), against
     * the period before; by month for the chart. Read from the payroll lines,
     * which keep each person's branch and department as they were paid.
     *
     * @return array{0: array, 1: array, 2: ?array}
     */
    private function payroll(DashboardFilters $filters, array $ids): array
    {
        $lines = PayrollLine::query()
            ->join('payrolls', 'payrolls.id', '=', 'payroll_lines.payroll_id')
            ->whereIn('payrolls.status', self::FINAL_PAYROLLS)
            ->whereBetween('payrolls.month', [$filters->previousFrom->format('Y-m'), $filters->to->format('Y-m')])
            ->whereIn('payroll_lines.employee_id', $ids)
            ->when($filters->branch, fn ($q) => $q->where('payroll_lines.branch', $filters->branch->name))
            ->when($filters->department, fn ($q, string $d) => $q->where('payroll_lines.department', $d))
            ->get(['payrolls.month', 'payroll_lines.gross']);
        $months = $lines->groupBy('month')->map(fn (Collection $g) => Figures::money($g->sum('gross')));
        $sum = fn (CarbonImmutable $from, CarbonImmutable $to) => $months->filter(fn ($v, string $m) => $m >= $from->format('Y-m') && $m <= $to->format('Y-m'));

        $now = $sum($filters->from, $filters->to);
        $before = $sum($filters->previousFrom, $filters->previousTo);
        $query = $this->periodQuery($filters, array_filter(['department' => $filters->department ? [$filters->department] : null]));

        $kpi = Figures::period('payrollCost', 'Payroll Cost', Figures::money($now->sum()), Figures::money($before->sum()), 'money', Figures::link('/payroll', $query));
        $chart = [
            'key' => 'payrollByMonth',
            'title' => 'Payroll by Month',
            'type' => 'columns',
            'format' => 'money',
            'series' => [['name' => 'Gross Pay', 'points' => array_map(fn (array $m) => [
                'label' => $m['label'],
                'value' => $months[$m['key']] ?? 0,
                'link' => Figures::link('/payroll', [...$query, 'month' => $m['key']]),
            ], $this->months($filters))]],
        ];

        // Compared month for month, so a period whose last payroll is not run yet is not read as a drop.
        $finding = null;
        if ($now->isNotEmpty() && $before->isNotEmpty()) {
            $average = $now->avg();
            $previous = $before->avg();
            $change = $previous > 0 ? ($average - $previous) / $previous : 0;
            if (abs($change) > self::UNUSUAL_PAYROLL_CHANGE) {
                $finding = Figures::finding(
                    'watch',
                    'Monthly payroll cost '.($change > 0 ? 'rose' : 'fell').' '.round(abs($change) * 100, 1).'% against the period before ('.$this->omr(Figures::money($average)).' a month, was '.$this->omr(Figures::money($previous)).').',
                    Figures::link('/payroll', $query),
                );
            }
        }

        return [$kpi, $chart, $finding];
    }

    /**
     * Part V 19.16: what Payroll Intelligence found in the period's last
     * month, pointing to it on the Payroll page. The dashboard never fails
     * for it: if the month cannot be read, nothing is said.
     */
    private function payrollIntelligence(DashboardFilters $filters, User $user): ?array
    {
        $month = $filters->to->format('Y-m');
        try {
            $request = Request::create('/');
            $request->setUserResolver(fn () => $user);
            $reading = app(PayrollIntelligence::class)->read(app(PayrollController::class)->data($request, $month), $user);
        } catch (\Throwable) {
            return null;
        }
        $findings = collect($reading['findings']);
        $serious = $findings->whereIn('level', ['error', 'warning']);
        if ($serious->isEmpty()) {
            return null;
        }
        $errors = $findings->where('level', 'error')->count();
        $areas = $serious->countBy('area')->map(fn (int $n, string $area) => $n.' '.strtolower($area))->values()->implode(', ');

        return Figures::finding(
            $errors ? 'risk' : 'attention',
            'Payroll Intelligence: '.$this->plural($serious->count(), 'item').' to review in the '.$reading['label'].' payroll ('.$areas.').',
            Figures::link('/payroll', ['month' => $month]),
        );
    }

    /**
     * Requests still waiting on a decision, of every kind an employee files:
     * money requests (Pending, or Returned to the employee - the Financial
     * Requests list's "administration" stage), leave and general requests.
     *
     * @return Collection<int, array{group: string, groupLink: array, number: string, type: string, employee: ?string, date: string, waiting: int, link: array}>
     */
    private function pendingRequests(array $ids, User $user, CarbonImmutable $asOf): Collection
    {
        $rows = collect();
        $add = function (Model $record, string $group, string $type, mixed $date, array $link, array $groupLink) use (&$rows, $asOf) {
            $day = $this->day($date) ?? $asOf;
            $rows->push([
                'group' => $group,
                'groupLink' => $groupLink,
                'number' => (string) ($record->request_no ?? $record->leave_no ?? ''),
                'type' => $type,
                'employee' => $record->employee?->name,
                'date' => $day->toDateString(),
                'waiting' => max(0, (int) $day->diffInDays($asOf, false)),
                'link' => $link,
            ]);
        };

        foreach (self::MONEY_REQUESTS as $model => [$key, $label, $dateColumn]) {
            $model::query()->visibleTo($user)->with('employee')
                ->whereIn('employee_id', $ids)
                ->whereIn('status', [RequestStatus::Pending->value, RequestStatus::Returned->value])
                ->get()
                ->each(function (Model $record) use ($add, $model, $label, $dateColumn) {
                    $type = $model === EntitlementRequest::class ? (self::ENTITLEMENT_LABELS[$record->kind] ?? 'Entitlement') : $label;
                    $groupTypes = $model === EntitlementRequest::class ? array_values(self::ENTITLEMENT_LABELS) : [$label];
                    $add(
                        $record,
                        $model === EntitlementRequest::class ? 'Entitlement' : $label,
                        $type,
                        $record->getAttribute($dateColumn),
                        Figures::link('/financial-requests', ['stage' => 'administration', 'period' => 'all', 'type' => [$type]]),
                        Figures::link('/financial-requests', ['stage' => 'administration', 'period' => 'all', 'type' => $groupTypes]),
                    );
                });
        }

        // Leave and general requests are read on the employee's own Requests.
        Leave::query()->visibleTo($user)->with('employee')->whereIn('employee_id', $ids)->where('status', 'Pending')->get()
            ->each(fn (Leave $leave) => $add($leave, 'Leave', $leave->type, $leave->created_at, Figures::link('/employees/'.$leave->employee_id), Figures::link('/employees', ['status' => 'Active'])));
        GeneralRequest::query()->visibleTo($user)->with('employee')->whereIn('employee_id', $ids)->where('status', 'Pending')->get()
            ->each(fn (GeneralRequest $request) => $add($request, 'General', GeneralRequest::KINDS[$request->kind][0] ?? 'General Request', $request->date, Figures::link('/employees/'.$request->employee_id), Figures::link('/employees', ['status' => 'Active'])));

        return $rows;
    }
}
