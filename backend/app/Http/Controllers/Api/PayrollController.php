<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\Loan;
use App\Models\Payroll;
use App\Models\PayrollLine;
use App\Models\SalaryAdvance;
use App\Models\SalaryPayment;
use App\Models\User;
use App\Services\Payroll\PayrollCalculator;
use App\Services\RequestWorkflow;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Finance > Payroll: a month's salaries for everybody, in one table.
 *
 * Permissions are System Permissions > Finance > Payroll Run (`salaries`):
 *   view     see the month's payroll
 *   create   calculate / recalculate a draft
 *   approve  approve it - the figures are locked from then on
 *   pay      mark it paid, on a date
 *
 *   GET  payroll?month=YYYY-MM     the month (a live preview until calculated)
 *   POST payroll/calculate         {month}
 *   POST payroll/approve           {month}
 *   POST payroll/pay               {month, paidOn}
 */
class PayrollController extends Controller
{
    public const NOT_CALCULATED = 'Not Calculated';

    public function __construct(private PayrollCalculator $calculator, private RequestWorkflow $workflow) {}

    public function show(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.view');
        $month = $this->month($request);
        $payroll = Payroll::where('month', $month)->first();

        if (! $payroll) {
            // Nothing saved yet: what calculating it now would give.
            $lines = collect($this->calculator->lines($month))
                ->filter(fn (array $line) => $this->reaches($request->user(), $line['employee_id']))
                ->map(fn (array $line) => self::shapeLine(new PayrollLine($line)))
                ->values();

            return response()->json(['data' => $this->shape($month, null, $lines)]);
        }

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    public function calculate(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.create');
        $month = $this->month($request);
        $payroll = Payroll::firstOrNew(['month' => $month]);
        if ($payroll->exists && $payroll->status !== Payroll::DRAFT) {
            throw ValidationException::withMessages(['month' => 'The payroll for '.self::label($month).' is '.strtolower($payroll->status).': its figures are locked and cannot be recalculated.']);
        }

        DB::transaction(function () use ($payroll, $month, $request) {
            $payroll->fill(['status' => Payroll::DRAFT, 'calculated_at' => now(), 'calculated_by' => $request->user()->id])->save();
            $payroll->lines()->delete();
            foreach ($this->calculator->lines($month) as $line) {
                $payroll->lines()->create($line);
            }
        });

        return response()->json(['data' => $this->present($request, $payroll->fresh())]);
    }

    public function approve(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.approve');
        $payroll = $this->find($request);
        if ($payroll->status !== Payroll::DRAFT) {
            throw ValidationException::withMessages(['month' => 'Only a draft payroll can be approved; this one is '.strtolower($payroll->status).'.']);
        }
        if (! $payroll->lines()->exists()) {
            throw ValidationException::withMessages(['month' => 'There is nobody in this payroll to approve.']);
        }

        $payroll->update(['status' => Payroll::APPROVED, 'approved_at' => now(), 'approved_by' => $request->user()->id]);

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    /**
     * Marks the month paid. Each employee's line becomes their salary for the
     * month (transferred, under the next SAL number), so the employee's
     * Salaries tab, their loans and their advances all show it: the loan
     * installments are recorded as repaid and the advances as deducted.
     * A salary already paid on its own is left as it is.
     */
    public function pay(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.pay');
        $data = $request->validate([
            'paidOn' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
        ], ['paidOn.before_or_equal' => 'The paid date cannot be in the future.']);
        $payroll = $this->find($request);
        if ($payroll->status !== Payroll::APPROVED) {
            throw ValidationException::withMessages(['month' => $payroll->status === Payroll::PAID
                ? 'This payroll has already been paid.'
                : 'The payroll has to be approved before it is paid.']);
        }

        DB::transaction(function () use ($payroll, $data, $request) {
            $payroll->update(['status' => Payroll::PAID, 'paid_on' => $data['paidOn'], 'paid_at' => now(), 'paid_by' => $request->user()->id]);
            foreach ($payroll->lines()->whereNull('separate_salary_id')->get() as $line) {
                $this->paySalary($payroll, $line, $data['paidOn'], $request->user());
            }
        });

        return response()->json(['data' => $this->present($request, $payroll->fresh())]);
    }

    /* ---------------------------------------------------------- paying */

    private function paySalary(Payroll $payroll, PayrollLine $line, string $paidOn, User $user): void
    {
        $other = array_filter([
            $line->sick_leave > 0 ? 'Sick leave '.number_format($line->sick_leave, 3) : null,
            $line->unpaid_leave > 0 ? 'Unpaid leave '.number_format($line->unpaid_leave, 3) : null,
            $line->penalties > 0 ? 'Penalties '.number_format($line->penalties, 3) : null,
            $line->other_deduction > 0 ? 'Other deduction '.number_format($line->other_deduction, 3) : null,
        ]);

        $salary = new SalaryPayment([
            'employee_id' => $line->employee_id,
            'month' => $payroll->monthNumber(),
            'year' => $payroll->year(),
            'basic' => $line->basic,
            'allowances' => $line->allowances,
            'loan_deducted' => $line->loan,
            'advance_deducted' => $line->advance,
            'administrative' => round($line->sick_leave + $line->unpaid_leave + $line->penalties + $line->other_deduction, 3),
            'administrative_reason' => $other ? mb_substr(implode('; ', $other), 0, 255) : null,
            'status' => SalaryPayment::PENDING,
            'payment_date' => $paidOn,
            'payment_reference' => 'Payroll '.$payroll->month,
            'paid_by' => $user->id,
        ]);
        $salary->transfer();
        $salary->save();

        // The advances this line deducted, each exactly once.
        $advanceIds = array_column($line->details['advances'] ?? [], 'id');
        if ($advanceIds) {
            SalaryAdvance::whereIn('id', $advanceIds)->whereNull('salary_payment_id')->update(['salary_payment_id' => $salary->id]);
        }

        // The loan installments it repaid.
        foreach ($line->details['loans'] ?? [] as $item) {
            $loan = Loan::find($item['loanId']);
            $existing = $loan?->payments()->where('due_date', $item['due'])->first();
            $loan?->payments()->updateOrCreate(['due_date' => $item['due']], [
                'amount' => round((float) ($existing?->amount ?? 0) + $item['amount'], 3),
                'paid_on' => $paidOn, 'deferred' => false, 'source' => 'payroll',
            ]);
        }

        $line->update(['salary_payment_id' => $salary->id]);
        $this->workflow->log($salary, 'Salary paid in the '.self::label($payroll->month).' payroll', SalaryPayment::PENDING, SalaryPayment::TRANSFERRED, $user, $salary->net(), null, $salary->payment_reference);
    }

    /* --------------------------------------------------------- reading */

    private function present(Request $request, Payroll $payroll): array
    {
        $payroll->load(['calculator', 'approver', 'payer']);
        $lines = PayrollLine::where('payroll_id', $payroll->id)->visibleTo($request->user())
            ->with(['separateSalary', 'salaryPayment'])->orderBy('employee_id')->get()
            ->map(fn (PayrollLine $line) => self::shapeLine($line));

        return $this->shape($payroll->month, $payroll, $lines);
    }

    private function shape(string $month, ?Payroll $payroll, $lines): array
    {
        $sum = fn (string $key) => round($lines->sum($key), 3);

        return [
            'month' => $month,
            'label' => self::label($month),
            'status' => $payroll?->status ?? self::NOT_CALCULATED,
            'calculatedAt' => $payroll?->calculated_at?->toIso8601String(),
            'calculatedBy' => $payroll?->calculator?->name,
            'approvedAt' => $payroll?->approved_at?->toIso8601String(),
            'approvedBy' => $payroll?->approver?->name,
            'paidOn' => $payroll?->paid_on?->format('Y-m-d'),
            'paidAt' => $payroll?->paid_at?->toIso8601String(),
            'paidBy' => $payroll?->payer?->name,
            'totals' => [
                'employees' => $lines->count(),
                'basic' => $sum('basic'),
                'allowances' => $sum('allowances'),
                'gross' => $sum('gross'),
                'deductions' => $sum('deductions'),
                'net' => $sum('net'),
            ],
            'lines' => $lines->values(),
        ];
    }

    public static function shapeLine(PayrollLine $line): array
    {
        $separate = $line->details['separateSalary'] ?? null;

        return [
            'id' => $line->id,
            'employeeId' => $line->employee_id,
            'empNo' => $line->emp_no,
            'name' => $line->name,
            'department' => $line->department,
            'branch' => $line->branch,
            'occupation' => $line->occupation,
            'daysInMonth' => $line->days_in_month,
            'daysWorked' => $line->days_worked,
            'basic' => (float) $line->basic,
            'special' => (float) $line->special,
            'housing' => (float) $line->housing,
            'phoneAllowance' => (float) $line->phone_allowance,
            'transport' => (float) $line->transport,
            'electricity' => (float) $line->electricity,
            'water' => (float) $line->water,
            'allowances' => (float) $line->allowances,
            'gross' => (float) $line->gross,
            'loan' => (float) $line->loan,
            'advance' => (float) $line->advance,
            'sickLeave' => (float) $line->sick_leave,
            'unpaidLeave' => (float) $line->unpaid_leave,
            'penalties' => (float) $line->penalties,
            'otherDeduction' => (float) $line->other_deduction,
            'deductions' => (float) $line->deductions,
            'net' => (float) $line->net,
            'details' => $line->details,
            // Paid on its own, outside the payroll.
            'separateSalary' => $separate,
            // The salary the payroll paid.
            'salaryNo' => $line->relationLoaded('salaryPayment') ? $line->salaryPayment?->salary_no : null,
        ];
    }

    /* --------------------------------------------------------- helpers */

    private function month(Request $request): string
    {
        $data = $request->validate(['month' => ['required', 'date_format:Y-m']], ['month.date_format' => 'Choose a month.']);

        return $data['month'];
    }

    private function find(Request $request): Payroll
    {
        $month = $this->month($request);
        $payroll = Payroll::where('month', $month)->first();
        if (! $payroll) {
            throw ValidationException::withMessages(['month' => 'The payroll for '.self::label($month).' has not been calculated yet.']);
        }

        return $payroll;
    }

    private function reaches(User $user, int $employeeId): bool
    {
        $employee = Employee::find($employeeId);

        return $employee && Gate::forUser($user)->allows('view-employee', $employee);
    }

    public static function label(string $month): string
    {
        return CarbonImmutable::parse($month.'-01')->format('F Y');
    }
}
