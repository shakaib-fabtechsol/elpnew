<?php

namespace App\Services\Payroll;

use App\Enums\RequestStatus;
use App\Models\Employee;
use App\Models\Leave;
use App\Models\Loan;
use App\Models\SalaryAdvance;
use App\Models\SalaryPayment;
use App\Models\Violation;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Works out one month's payroll from what SADEED already holds - nothing is
 * typed in for it:
 *
 * - basic pay and each allowance: the employee record (Salary tab);
 * - pro-rata: an employee who joined (date of joining) or left (last working
 *   date) during the month is paid for the calendar days they were employed;
 * - loan installments: the schedule of each loan paid out, for the
 *   installment falling due in the month (as the Salaries ledger does);
 * - salary advances: approved or paid advances the employee asked to have
 *   deducted from this month, not already taken by a salary;
 * - sick leave: approved sick leave, paid in Oman's Labour Law bands
 *   (days 1-21 of the year in full, 22-35 at 75%, 36-70 at 50%, 71-182 at
 *   35%) - the part not paid comes off;
 * - unpaid leave: approved unpaid leave days come off in full;
 * - penalties: violations whose penalty (or the penalty modified on appeal)
 *   is a financial deduction, dated in the month, and not cancelled;
 * - other deduction: the standing "Other Deduction" typed on the record.
 *
 * A day's pay is the full monthly gross divided by the month's calendar days.
 */
final class PayrollCalculator
{
    /** [last day of the band (day of the year's sick leave), share of pay]. */
    public const SICK_BANDS = [[21, 1.0], [35, 0.75], [70, 0.5], [182, 0.35]];

    /** Deductions above this share of gross are flagged for review. */
    public const DEDUCTION_REVIEW_SHARE = 0.5;

    /** A net pay that moves by more than this share from last month is flagged for review. */
    public const NET_CHANGE_REVIEW_SHARE = 0.2;

    /** Which rules a payroll is worked out by; raised whenever one of them changes. */
    public const RULES_VERSION = '2026-12-23';

    /**
     * The rules this calculator applies, as kept with an approved payroll
     * (Part V 19.5).
     */
    public static function rules(): array
    {
        return [
            'version' => self::RULES_VERSION,
            'proration' => 'Calendar days of the month: pay × days employed ÷ days in the month',
            'salaryStructures' => 'Each stretch of the month at the salary structure in force for it',
            'sickLeaveBands' => array_map(fn ($band) => ['upToDay' => $band[0], 'paidShare' => $band[1]], self::SICK_BANDS),
            'unpaidLeave' => 'Days of approved unpaid leave × daily rate (gross ÷ days in the month)',
            'loansAndAdvances' => 'Installments and advances due in the month, each deducted once',
            'penalties' => 'Financial deductions decided in the month, after any appeal',
            'deductionReviewShare' => self::DEDUCTION_REVIEW_SHARE,
            'netChangeReviewShare' => self::NET_CHANGE_REVIEW_SHARE,
            'cashOrCheque' => 'Needs an approved justification and document; never WPS-compliant',
        ];
    }

    /** @return list<array<string, mixed>> one set of line attributes per employee */
    public function lines(string $month): array
    {
        $start = CarbonImmutable::parse($month.'-01')->startOfDay();
        $end = $start->endOfMonth()->startOfDay();

        return $this->employees($start, $end)
            ->map(fn (Employee $employee) => $this->line($employee, $start, $end))
            ->values()
            ->all();
    }

    /**
     * Everyone employed during the month and paid: active people who had
     * joined by its end, and people who left during it.
     */
    private function employees(CarbonImmutable $start, CarbonImmutable $end): Collection
    {
        return Employee::query()
            ->where('paid', true)
            ->where(fn ($q) => $q->whereNull('date_of_joining')->orWhere('date_of_joining', '<=', $end->format('Y-m-d')))
            ->where(fn ($q) => $q
                ->where(fn ($q) => $q->where('status', 'Active')->where(fn ($q) => $q->whereNull('last_working_date')->orWhere('last_working_date', '>=', $start->format('Y-m-d'))))
                ->orWhere(fn ($q) => $q->where('status', '!=', 'Active')->where('last_working_date', '>=', $start->format('Y-m-d'))))
            ->orderBy('id')
            ->with('salaryStructures')
            ->get()
            // Paid in the month by the pay in force then (Part V 19.4).
            ->filter(fn (Employee $e) => $e->structureOn($end->format('Y-m-d'))->gross() > 0 || $e->structureOn($start->format('Y-m-d'))->gross() > 0);
    }

    private function line(Employee $employee, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $daysInMonth = $start->daysInMonth;
        $from = $employee->date_of_joining && $employee->date_of_joining->gt($start) ? CarbonImmutable::parse($employee->date_of_joining) : $start;
        $to = $employee->last_working_date && $employee->last_working_date->lt($end) ? CarbonImmutable::parse($employee->last_working_date) : $end;
        $worked = (int) $from->diffInDays($to) + 1;

        $base = [
            'employee_id' => $employee->id,
            'emp_no' => $employee->emp_no,
            'name' => $employee->name,
            'department' => $employee->department,
            'branch' => $employee->branch,
            'occupation' => $employee->occupation,
            'days_in_month' => $daysInMonth,
            'days_worked' => $worked,
        ];

        // A salary already prepared or paid for the month on its own (Salaries
        // tab of the employee) is shown as it is, and not paid a second time.
        $separate = SalaryPayment::where('employee_id', $employee->id)
            ->where('year', $start->year)->where('month', $start->month)
            ->whereIn('status', [SalaryPayment::PENDING, SalaryPayment::TRANSFERRED])
            ->first();
        if ($separate) {
            return $this->fromSeparate($base, $separate);
        }

        // Each stretch of the month at the pay in force for it: a change
        // effective mid-month pays the days before it at the old figures and
        // the days from it at the new (Part V 19.4).
        $periods = $this->periods($employee, $from, $to);
        $basic = 0.0;
        $allowances = array_fill_keys(Employee::ALLOWANCES, 0.0);
        foreach ($periods as $period) {
            $share = $period['days'] / $daysInMonth;
            $basic += (float) $period['structure']->salary * $share;
            foreach (Employee::ALLOWANCES as $key) {
                $allowances[$key] += (float) $period['structure']->{$key} * $share;
            }
        }
        $basic = round($basic, 3);
        $allowances = array_map(fn ($amount) => round($amount, 3), $allowances);
        $allowanceTotal = round(array_sum($allowances), 3);
        $gross = round($basic + $allowanceTotal, 3);
        $inForce = end($periods)['structure'];
        $dailyRate = $inForce->gross() / $daysInMonth;

        $loans = $this->loans($employee, $start);
        $advances = $this->advances($employee, $start);
        $sick = $this->sickLeave($employee, $from, $to, $dailyRate);
        $unpaid = $this->unpaidLeave($employee, $from, $to, $dailyRate);
        $penalties = $this->penalties($employee, $start, $end);

        $deductions = [
            'loan' => round(array_sum(array_column($loans, 'amount')), 3),
            'advance' => round(array_sum(array_column($advances, 'amount')), 3),
            'sick_leave' => round(array_sum(array_column($sick, 'amount')), 3),
            'unpaid_leave' => round(array_sum(array_column($unpaid, 'amount')), 3),
            'penalties' => round(array_sum(array_column($penalties, 'amount')), 3),
            'other_deduction' => round((float) $inForce->other_deduction, 3),
        ];
        $deductionTotal = round(array_sum($deductions), 3);

        return [
            ...$base,
            'basic' => $basic,
            ...$allowances,
            'allowances' => $allowanceTotal,
            'gross' => $gross,
            ...$deductions,
            'deductions' => $deductionTotal,
            'net' => round($gross - $deductionTotal, 3),
            'separate_salary_id' => null,
            'details' => [
                'monthlyBasic' => (float) $inForce->salary,
                'monthlyGross' => $inForce->gross(),
                'structures' => array_map(fn ($period) => [
                    'from' => $period['from'], 'to' => $period['to'], 'days' => $period['days'],
                    'effectiveFrom' => $period['structure']->effective_from?->format('Y-m-d'),
                    'basic' => (float) $period['structure']->salary, 'gross' => $period['structure']->gross(),
                ], $periods),
                'dailyRate' => round($dailyRate, 3),
                'from' => $from->format('Y-m-d'),
                'to' => $to->format('Y-m-d'),
                'joinedInMonth' => $from->gt($start),
                'leftInMonth' => $to->lt($end),
                'loans' => $loans,
                'advances' => $advances,
                'sickLeave' => $sick,
                'unpaidLeave' => $unpaid,
                'penalties' => $penalties,
            ],
        ];
    }

    /**
     * The days from $from to $to split where the pay changes, each with the
     * structure in force for it.
     *
     * @return list<array{from:string,to:string,days:int,structure:\App\Models\SalaryStructure}>
     */
    private function periods(Employee $employee, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $changes = $employee->salaryStructures
            ->map(fn ($s) => $s->effective_from->format('Y-m-d'))
            ->filter(fn ($day) => $day > $from->format('Y-m-d') && $day <= $to->format('Y-m-d'))
            ->unique()->sort()->values();
        $starts = [$from->format('Y-m-d'), ...$changes->all()];
        $periods = [];
        foreach ($starts as $i => $start) {
            $last = isset($starts[$i + 1]) ? CarbonImmutable::parse($starts[$i + 1])->subDay() : $to;
            $periods[] = [
                'from' => $start,
                'to' => $last->format('Y-m-d'),
                'days' => (int) CarbonImmutable::parse($start)->diffInDays($last) + 1,
                'structure' => $employee->structureOn($start),
            ];
        }

        return $periods;
    }

    /** A salary prepared on its own: its figures, as that salary holds them. */
    private function fromSeparate(array $base, SalaryPayment $salary): array
    {
        $deductions = [
            'loan' => (float) $salary->loan_deducted,
            'advance' => (float) $salary->advance_deducted,
            'sick_leave' => 0.0,
            'unpaid_leave' => 0.0,
            'penalties' => 0.0,
            'other_deduction' => (float) $salary->administrative,
        ];

        return [
            ...$base,
            'basic' => (float) $salary->basic,
            ...array_fill_keys(Employee::ALLOWANCES, 0.0),
            'allowances' => (float) $salary->allowances,
            'gross' => $salary->gross(),
            ...$deductions,
            'deductions' => $salary->deductions(),
            'net' => $salary->net(),
            'separate_salary_id' => $salary->id,
            'details' => [
                'separateSalary' => [
                    'id' => $salary->id,
                    'reference' => $salary->salary_no ?? $salary->request_no,
                    'status' => $salary->status,
                    'paymentDate' => $salary->payment_date?->format('Y-m-d'),
                    'otherReason' => $salary->administrative_reason,
                ],
                'loans' => [], 'advances' => [], 'sickLeave' => [], 'unpaidLeave' => [], 'penalties' => [],
            ],
        ];
    }

    /** The installment of each paid-out loan falling due in the month, less any part already repaid. */
    private function loans(Employee $employee, CarbonImmutable $start): array
    {
        $prefix = $start->format('Y-m');
        $items = [];
        foreach (Loan::with('payments')->where('employee_id', $employee->id)->where('status', RequestStatus::Paid)->orderBy('first_due')->get() as $loan) {
            $row = collect($loan->scheduleRows())->first(fn ($r) => str_starts_with($r['due'], $prefix));
            if (! $row || in_array($row['status'], ['Paid', 'Deferred'], true)) {
                continue;
            }
            $amount = round($row['installment'] - $row['paid'], 3);
            if ($amount > 0) {
                $items[] = ['loanId' => $loan->id, 'requestNo' => $loan->request_no, 'due' => $row['due'], 'amount' => $amount];
            }
        }

        return $items;
    }

    private function advances(Employee $employee, CarbonImmutable $start): array
    {
        return SalaryAdvance::dueIn($employee->id, $start->year, $start->month)
            ->whereNull('salary_payment_id')->orderBy('id')->get()
            ->map(fn (SalaryAdvance $a) => ['id' => $a->id, 'requestNo' => $a->request_no, 'amount' => round($a->grantedAmount(), 3)])
            ->all();
    }

    /**
     * Sick leave days falling in the paid part of the month, each paid at the
     * band its place in the year's sick leave puts it in.
     */
    private function sickLeave(Employee $employee, CarbonImmutable $from, CarbonImmutable $to, float $dailyRate): array
    {
        $yearStart = $from->startOfYear();
        $leaves = Leave::where('employee_id', $employee->id)->where('type', 'Sick Leave')->where('status', 'Approved')
            ->whereNotNull('starts_on')->whereNotNull('ends_on')
            ->where('starts_on', '<=', $to->format('Y-m-d'))->where('ends_on', '>=', $yearStart->format('Y-m-d'))
            ->orderBy('starts_on')->get();

        $counted = [];
        $items = [];
        $ordinal = 0;
        foreach ($leaves as $leave) {
            $day = CarbonImmutable::parse($leave->starts_on)->max($yearStart);
            $last = CarbonImmutable::parse($leave->ends_on)->min($to);
            $bands = [];
            for (; $day->lte($last); $day = $day->addDay()) {
                $key = $day->format('Y-m-d');
                if (isset($counted[$key])) {
                    continue;
                }
                $counted[$key] = true;
                $ordinal++;
                if ($day->lt($from)) {
                    continue;
                }
                $pay = $this->sickPay($ordinal);
                $bands[(string) $pay] = ($bands[(string) $pay] ?? 0) + 1;
            }
            if (! $bands) {
                continue;
            }

            $lines = [];
            foreach ($bands as $pay => $days) {
                $lines[] = ['days' => $days, 'payPercent' => (int) round((float) $pay * 100), 'amount' => round($days * $dailyRate * (1 - (float) $pay), 3)];
            }
            $items[] = [
                'leaveId' => $leave->id, 'leaveNo' => $leave->leave_no,
                'from' => CarbonImmutable::parse($leave->starts_on)->max($from)->format('Y-m-d'),
                'to' => CarbonImmutable::parse($leave->ends_on)->min($to)->format('Y-m-d'),
                'days' => array_sum($bands),
                'bands' => $lines,
                'amount' => round(array_sum(array_column($lines, 'amount')), 3),
            ];
        }

        return $items;
    }

    /** The share of pay for the n-th day of sick leave in a year. */
    public function sickPay(int $ordinal): float
    {
        foreach (self::SICK_BANDS as [$lastDay, $share]) {
            if ($ordinal <= $lastDay) {
                return $share;
            }
        }

        return 0.0;
    }

    private function unpaidLeave(Employee $employee, CarbonImmutable $from, CarbonImmutable $to, float $dailyRate): array
    {
        return Leave::where('employee_id', $employee->id)->where('type', 'Unpaid Leave')->where('status', 'Approved')
            ->whereNotNull('starts_on')->whereNotNull('ends_on')
            ->where('starts_on', '<=', $to->format('Y-m-d'))->where('ends_on', '>=', $from->format('Y-m-d'))
            ->orderBy('starts_on')->get()
            ->map(function (Leave $leave) use ($from, $to, $dailyRate) {
                $first = CarbonImmutable::parse($leave->starts_on)->max($from);
                $last = CarbonImmutable::parse($leave->ends_on)->min($to);
                $days = (int) $first->diffInDays($last) + 1;

                return [
                    'leaveId' => $leave->id, 'leaveNo' => $leave->leave_no,
                    'from' => $first->format('Y-m-d'), 'to' => $last->format('Y-m-d'),
                    'days' => $days, 'amount' => round($days * $dailyRate, 3),
                ];
            })->values()->all();
    }

    /** Financial deductions decided in the month - the penalty that stands after any appeal. */
    private function penalties(Employee $employee, CarbonImmutable $start, CarbonImmutable $end): array
    {
        return Violation::where('employee_id', $employee->id)
            ->whereBetween('penalty_date', [$start->format('Y-m-d'), $end->format('Y-m-d')])
            ->where('status', '!=', 'Cancelled')
            ->orderBy('penalty_date')->get()
            ->map(function (Violation $v) {
                $modified = filled($v->modified_penalty_type);
                $type = $modified ? $v->modified_penalty_type : $v->penalty_type;
                $amount = (float) ($modified ? $v->modified_deduction_amount : $v->deduction_amount);

                return $type === Violation::DEDUCTION_PENALTY && $amount > 0 ? [
                    'id' => $v->id, 'violationNo' => $v->violation_no, 'type' => $v->type,
                    'penaltyDate' => $v->penalty_date->format('Y-m-d'), 'modifiedOnAppeal' => $modified, 'amount' => round($amount, 3),
                ] : null;
            })->filter()->values()->all();
    }
}
