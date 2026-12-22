<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankStatementLine;
use App\Models\Employee;
use App\Models\FirmBankAccount;
use App\Models\Loan;
use App\Models\Notice;
use App\Models\Payroll;
use App\Models\PayrollAccessEvent;
use App\Models\PayrollLine;
use App\Models\SalaryAdvance;
use App\Models\SalaryPayment;
use App\Models\User;
use App\Services\Banking\BookEntries;
use App\Services\Payroll\PayrollCalculator;
use App\Services\Payroll\PayrollIntelligence;
use App\Services\Permissions\Access;
use App\Services\RequestWorkflow;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Finance > Payroll: a month's salaries for everybody, in one table.
 *
 * Permissions are System Permissions > Finance > Payroll Run (`salaries`):
 *   view     see the month's payroll
 *   create   calculate / recalculate a draft
 *   approve  approve it - the figures are locked from then on
 *   pay      mark it paid, on a date
 *
 *   GET  payroll?month=YYYY-MM     the month (a live preview until calculated),
 *                                  with its checks and last month beside it
 *   POST payroll/calculate         {month}                     Draft
 *   POST payroll/submit            {month}                     Draft -> Pending Approval
 *   POST payroll/approve           {month}                     -> Approved (locked)
 *   POST payroll/return            {month, reason}             Pending Approval -> Draft
 *   POST payroll/reopen            {month, reason}             Approved -> Draft (an amendment: approved again)
 *   POST payroll/hold              {month, lineId, reason}     a salary left out of payment
 *   POST payroll/release           {month, lineId}
 *   POST payroll/pay               {month, paidOn, bankAccountId, reference, lineIds?, document?}
 *
 * Paying records the bank transfer already made (no bank integration): all
 * the salaries not yet paid and not held, or the ones chosen. Each becomes
 * the employee's salary for the month - in their Salaries tab and payslip,
 * and in the bank account's transactions - and they are told it has been
 * deposited. Partially Paid until every salary is paid.
 */
class PayrollController extends Controller
{
    public const NOT_CALCULATED = 'Not Calculated';

    /** The ending of a payment document kept encrypted. */
    private const ENCRYPTED = '.enc';

    public function __construct(private PayrollCalculator $calculator, private RequestWorkflow $workflow) {}

    public function show(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.view');

        return response()->json(['data' => $this->data($request, $this->month($request))]);
    }

    /**
     * Part V 19.16: the engine's findings on the month, why it differs from
     * the month before and the cost trend - with, on request, the AI's
     * reading of them and its answer to a question from management.
     */
    public function intelligence(Request $request, PayrollIntelligence $intelligence): JsonResponse
    {
        Gate::authorize('permission', 'salaries.view');

        return response()->json(['data' => $intelligence->read($this->data($request, $this->month($request)), $request->user())]);
    }

    public function explain(Request $request, PayrollIntelligence $intelligence): JsonResponse
    {
        Gate::authorize('permission', 'salaries.view');
        $data = $request->validate(['question' => ['nullable', 'string', 'max:300']]);
        $question = trim((string) ($data['question'] ?? '')) ?: null;
        // Questions are for management: those who approve payroll.
        if ($question !== null) {
            Gate::authorize('permission', 'salaries.approve');
        }
        $reading = $intelligence->read($this->data($request, $this->month($request)), $request->user());

        return response()->json(['data' => $intelligence->explain($reading, $question)]);
    }

    /** What the Payroll page shows for a month (also read by the Firm Dashboard). */
    public function data(Request $request, string $month): array
    {
        $payroll = Payroll::where('month', $month)->first();

        if (! $payroll) {
            // Nothing saved yet: what calculating it now would give.
            $lines = collect($this->calculator->lines($month))
                ->filter(fn (array $line) => $this->reaches($request->user(), $line['employee_id']))
                ->map(fn (array $line) => self::shapeLine(new PayrollLine($line)))
                ->values();

            return $this->shape($month, null, $lines, $request);
        }

        return $this->present($request, $payroll);
    }

    public function calculate(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.create');
        $month = $this->month($request);
        $payroll = Payroll::firstOrNew(['month' => $month]);
        if ($payroll->exists && $payroll->status !== Payroll::DRAFT) {
            throw ValidationException::withMessages(['month' => 'The payroll for '.self::label($month).' is '.strtolower($payroll->status).': its figures are locked and cannot be recalculated.']);
        }

        $this->calculateFor($payroll, $month, $request->user());

        return response()->json(['data' => $this->present($request, $payroll->fresh())]);
    }

    public function approve(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.approve');
        $payroll = $this->find($request);
        // Prepared, submitted, then approved: a draft goes through Submit first.
        if ($payroll->status !== Payroll::PENDING) {
            throw ValidationException::withMessages(['month' => 'Only a payroll submitted for approval can be approved; this one is '.strtolower($payroll->status).'.']);
        }
        if (! $payroll->lines()->exists()) {
            throw ValidationException::withMessages(['month' => 'There is nobody in this payroll to approve.']);
        }
        // Part V 14.1: critical errors stop approval; warnings are for review only.
        $errors = $this->criticalErrors($payroll);
        if ($errors) {
            $first = array_slice(array_map(fn ($e) => $e['name'].': '.$e['text'], $errors), 0, 3);
            throw ValidationException::withMessages(['month' => count($errors).' critical error(s) in Payroll Checks must be fixed before approval - return the payroll so they can be corrected. '.implode(' ', $first)]);
        }

        DB::transaction(function () use ($payroll, $request) {
            $payroll->fill(['status' => Payroll::APPROVED, 'approved_at' => now(), 'approved_by' => $request->user()->id, 'returned_at' => null, 'returned_by' => null, 'return_reason' => null]);
            $this->takeSnapshot($payroll);
            $payroll->record('Approved - figures locked', $request->user());
            $payroll->save();
        });
        $this->tell($this->payers(), 'payroll-approved', 'Payroll approved: '.self::label($payroll->month), 'Approved by '.$request->user()->name.'. Record the payment once the bank transfer is made.', $payroll);

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    /**
     * Part V 19.5: what the payroll is approved on, kept with it - each
     * employee as they stood, the rules applied, the totals, and a
     * fingerprint of every figure so a later change would show.
     */
    private function takeSnapshot(Payroll $payroll): void
    {
        $lines = $payroll->lines()->with('employee.salaryStructures')->get();
        foreach ($lines as $line) {
            $e = $line->employee;
            $structure = $e?->structureOn($payroll->month.'-01');
            $line->update(['employee_snapshot' => $e ? [
                'empNo' => $e->emp_no, 'name' => $e->name, 'nameAr' => $e->name_ar,
                'department' => $e->department, 'branch' => $e->branch, 'occupation' => $e->occupation,
                'status' => $e->status, 'dateOfJoining' => $e->date_of_joining?->format('Y-m-d'), 'lastWorkingDate' => $e->last_working_date?->format('Y-m-d'),
                'paymentMethod' => $e->salary_payment_method ?? 'Bank Transfer',
                'paymentMethodApproved' => $e->paidOutsideBank() ? $e->outsideBankApproved() : null,
                'bankName' => $e->bank_name, 'accountHolder' => $e->account_holder, 'accountNumber' => $e->account_number, 'iban' => $e->iban,
                'socialProtection' => $e->social_protection,
                'structures' => $line->details['structures'] ?? ($structure ? [['effectiveFrom' => $structure->effective_from?->format('Y-m-d'), 'basic' => (float) $structure->salary, 'gross' => $structure->gross()]] : []),
            ] : null]);
        }
        $payroll->snapshot = [
            'takenAt' => now()->toIso8601String(),
            'rules' => PayrollCalculator::rules(),
            'employees' => $lines->count(),
            'totals' => ['gross' => round($lines->sum('gross'), 3), 'deductions' => round($lines->sum('deductions'), 3), 'net' => round($lines->sum('net'), 3)],
            'fingerprint' => self::fingerprint($lines),
        ];
    }

    /** Every line's figures, in one hash: a later change to any of them shows. */
    private static function fingerprint(Collection $lines): string
    {
        $figures = $lines->sortBy('id')->map(fn (PayrollLine $line) => [
            $line->id, $line->employee_id, ...array_map(fn ($key) => number_format((float) $line->{$key}, 3, '.', ''), ['basic', 'allowances', 'gross', 'deductions', 'net']),
        ])->values()->all();

        return hash('sha256', json_encode($figures));
    }

    /** Works the month out from the records and saves it as a draft. */
    public function calculateFor(Payroll $payroll, string $month, ?User $user): void
    {
        DB::transaction(function () use ($payroll, $month, $user) {
            $payroll->fill(['month' => $month, 'status' => Payroll::DRAFT, 'calculated_at' => now(), 'calculated_by' => $user?->id]);
            $payroll->record($payroll->exists ? 'Recalculated' : 'Calculated', $user);
            $payroll->save();
            $payroll->lines()->delete();
            foreach ($this->calculator->lines($month) as $line) {
                $payroll->lines()->create($line);
            }
        });
    }

    /** The accountant sends the draft to management. */
    public function submit(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.create');
        $payroll = $this->find($request);
        if ($payroll->status !== Payroll::DRAFT) {
            throw ValidationException::withMessages(['month' => 'Only a draft payroll can be submitted; this one is '.strtolower($payroll->status).'.']);
        }
        $this->submitFor($payroll, $request->user());

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    /** Draft -> Pending Approval, and management told. SADEED does it itself on the 24th. */
    public function submitFor(Payroll $payroll, ?User $user): void
    {
        $payroll->fill(['status' => Payroll::PENDING, 'submitted_at' => now(), 'submitted_by' => $user?->id]);
        $payroll->record('Submitted for approval', $user);
        $payroll->save();
        $lines = $payroll->lines()->get();
        $this->tell(
            $this->approvers(),
            'payroll-approval',
            'Payroll for '.self::label($payroll->month).' is waiting for your approval',
            $lines->count().' employees · net pay '.number_format((float) $lines->sum('net'), 3).' OMR. Review it and approve, or return it with a reason.',
            $payroll
        );
    }

    /** Management sends it back for revision, saying why. */
    public function sendBack(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.approve');
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']], ['reason.required' => 'Say why the payroll is being returned.']);
        $payroll = $this->find($request);
        if ($payroll->status !== Payroll::PENDING) {
            throw ValidationException::withMessages(['month' => 'Only a payroll waiting for approval can be returned.']);
        }
        $payroll->fill(['status' => Payroll::DRAFT, 'returned_at' => now(), 'returned_by' => $request->user()->id, 'return_reason' => $data['reason']]);
        $payroll->record('Returned for revision', $request->user(), $data['reason']);
        $payroll->save();
        $back = User::query()->whereIn('id', array_filter([$payroll->submitted_by, $payroll->calculated_by]))->get();
        $this->tell($back, 'payroll-returned', 'Payroll for '.self::label($payroll->month).' was returned', $request->user()->name.': '.$data['reason'], $payroll);

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    /**
     * An approved payroll opened again for an amendment before anything is
     * paid: back to draft, so it is recalculated and approved again.
     */
    public function reopen(Request $request): JsonResponse
    {
        // Part V 19.17: correcting is its own permission, apart from approving.
        Gate::authorize('permission', 'payrollCorrections.edit');
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']], ['reason.required' => 'Say what needs amending.']);
        $payroll = $this->find($request);
        if ($payroll->status !== Payroll::APPROVED || $payroll->lines()->whereNotNull('salary_payment_id')->exists()) {
            throw ValidationException::withMessages(['month' => 'Only an approved payroll with nothing paid yet can be amended.']);
        }
        $payroll->fill(['status' => Payroll::DRAFT, 'approved_at' => null, 'approved_by' => null]);
        $payroll->record('Unlocked for amendment - needs approval again', $request->user(), $data['reason']);
        $payroll->save();

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    /** One salary left out of payment, with the reason - until it is released. */
    public function hold(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaryHolds.edit');
        $data = $request->validate([
            'lineId' => ['required', 'integer'],
            'reason' => ['required', 'string', 'max:500'],
        ], ['reason.required' => 'A reason is required to hold a salary.']);
        [$payroll, $line] = $this->payableLine($request, $data['lineId']);
        $line->update(['held_at' => now(), 'held_by' => $request->user()->id, 'hold_reason' => $data['reason']]);
        $payroll->record('Salary held: '.$line->name, $request->user(), $data['reason']);
        $payroll->save();

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    public function release(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaryHolds.edit');
        $data = $request->validate(['lineId' => ['required', 'integer']]);
        [$payroll, $line] = $this->payableLine($request, $data['lineId']);
        $line->update(['held_at' => null, 'held_by' => null, 'hold_reason' => null]);
        $payroll->record('Salary released: '.$line->name, $request->user());
        $payroll->save();

        return response()->json(['data' => $this->present($request, $payroll)]);
    }

    /** The supporting document of a salary payment. */
    public function document(Request $request, PayrollLine $line): StreamedResponse
    {
        Gate::authorize('permission', 'salaries.view');
        Gate::authorize('permission', 'payrollExports.view');
        abort_unless($this->reaches($request->user(), $line->employee_id), 403);
        $path = $line->payment_document;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        // Kept encrypted (Part V 19.17); one stored before that is read as it is.
        $encrypted = str_ends_with($path, self::ENCRYPTED);
        $plain = $encrypted ? substr($path, 0, -strlen(self::ENCRYPTED)) : $path;
        $name = 'payroll-'.$line->payroll->month.'-payment.'.pathinfo($plain, PATHINFO_EXTENSION);
        PayrollAccessEvent::log($line->payroll->month, 'Downloaded', 'Payment document ('.$line->name.')', $request->user(), $request->ip());

        return response()->streamDownload(function () use ($path, $encrypted) {
            $bytes = Storage::disk('local')->get($path);
            echo $encrypted ? Crypt::decryptString($bytes) : $bytes;
        }, $name);
    }

    /**
     * Records an export of the month taken from the Payroll page (Part V
     * 19.17). The page builds the file only once this answers, so someone
     * without the permission gets no file and every file is on record.
     */
    public function exported(Request $request): JsonResponse
    {
        Gate::authorize('permission', 'salaries.view');
        Gate::authorize('permission', 'payrollExports.view');
        $month = $this->month($request);
        $data = $request->validate([
            'scope' => ['required', 'in:view,all'],
            'rows' => ['required', 'integer', 'min:0', 'max:100000'],
        ]);
        PayrollAccessEvent::log($month, 'Exported to Excel', ($data['scope'] === 'all' ? 'All employees' : 'Current view').' · '.$data['rows'].' rows', $request->user(), $request->ip());

        return response()->json(['data' => ['recorded' => true]]);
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
            'bankAccountId' => ['required', 'integer', 'exists:firm_bank_accounts,id'],
            'reference' => ['required', 'string', 'max:80'],
            'lineIds' => ['sometimes', 'array'],
            'lineIds.*' => ['integer'],
            'document' => ['sometimes', 'nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ], [
            'paidOn.before_or_equal' => 'The paid date cannot be in the future.',
            'bankAccountId.required' => 'Choose the bank account the salaries were paid from.',
            'reference.required' => 'Enter the bank transfer reference.',
        ]);
        $payroll = $this->find($request);
        if (! in_array($payroll->status, [Payroll::APPROVED, Payroll::PARTIALLY_PAID], true)) {
            throw ValidationException::withMessages(['month' => $payroll->status === Payroll::PAID
                ? 'This payroll has already been paid.'
                : 'The payroll has to be approved before it is paid.']);
        }

        // The salaries still to pay, and not held; only those chosen, if any were.
        $due = $payroll->lines()->with('employee')->whereNull('separate_salary_id')->whereNull('salary_payment_id')->whereNull('held_at')
            ->when($request->has('lineIds'), fn ($q) => $q->whereIn('id', $data['lineIds'] ?? []))->get();
        if ($due->isEmpty()) {
            throw ValidationException::withMessages(['lineIds' => 'There is no salary to pay: every one chosen is paid already or held.']);
        }

        $account = FirmBankAccount::query()->findOrFail($data['bankAccountId']);
        // Payment papers carry salary details: kept encrypted (Part V 19.17).
        $document = null;
        if ($file = $request->file('document')) {
            $document = 'payroll/'.$payroll->month.'/'.$file->hashName().self::ENCRYPTED;
            Storage::disk('local')->put($document, Crypt::encryptString($file->get()));
        }

        DB::transaction(function () use ($payroll, $data, $request, $due, $account, $document) {
            foreach ($due as $line) {
                $this->paySalary($payroll, $line, $data['paidOn'], $request->user(), $account, $data['reference']);
                $line->update(['paid_on' => $data['paidOn'], 'bank_account_id' => $account->id, 'payment_reference' => $data['reference'], 'payment_document' => $document]);
            }
            $left = $payroll->lines()->whereNull('separate_salary_id')->whereNull('salary_payment_id')->exists();
            $payroll->fill([
                'status' => $left ? Payroll::PARTIALLY_PAID : Payroll::PAID,
                'paid_on' => $data['paidOn'],
                'paid_at' => now(),
                'paid_by' => $request->user()->id,
            ]);
            $payroll->record('Payment recorded: '.$due->count().' '.($due->count() === 1 ? 'salary' : 'salaries').', '.number_format((float) $due->sum('net'), 3).' OMR', $request->user(), $account->bank_name.' · '.$data['reference']);
            $payroll->save();
        });

        // Each employee paid is told their salary is in the bank.
        $label = self::label($payroll->month);
        foreach ($due as $line) {
            $users = User::query()->where('employee_id', $line->employee_id)->get();
            Notice::send($users, 'salary-deposited', 'Your salary for '.$label.' has been deposited', 'Net pay '.number_format((float) $line->net, 3).' OMR, paid on '.CarbonImmutable::parse($data['paidOn'])->format('d M Y').'. Your payslip is in My Profile › Salaries.', '/my-profile?section=benefits&tab=salaries&salary='.$line->fresh()->salary_payment_id);
        }

        return response()->json(['data' => $this->present($request, $payroll->fresh())]);
    }

    /* ---------------------------------------------------------- paying */

    private function paySalary(Payroll $payroll, PayrollLine $line, string $paidOn, User $user, FirmBankAccount $account, string $reference): void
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
            'payment_reference' => $reference,
            // As payment forms name it, so Bank Transactions finds the account.
            'bank_account' => $account->bank_name.' — •••• '.substr(preg_replace('/\D/', '', (string) $account->account_number), -4),
            'paid_by' => $user->id,
            // Named as on the approved payroll line, paid into the account
            // the profile gives today (Part II 8).
            'paid_to' => [...(SalaryPayment::payee($line->employee) ?? []), 'name' => $line->name, 'empNo' => $line->emp_no, 'department' => $line->department],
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
        $payroll->load(['calculator', 'approver', 'payer', 'submitter', 'returner']);
        $models = PayrollLine::where('payroll_id', $payroll->id)->visibleTo($request->user())
            ->with(['separateSalary', 'salaryPayment', 'bankAccount', 'holder'])->orderBy('employee_id')->get();
        $reconciled = self::reconciled($models->pluck('salary_payment_id')->filter()->all());
        $lines = $models->map(fn (PayrollLine $line) => [
            ...self::shapeLine($line),
            // Part V 19: paid is "Recorded"; "Reconciled" only once the bank
            // transfer it went out in is matched on a bank statement.
            'bankStatus' => $line->salary_payment_id ? (($reconciled[$line->salary_payment_id] ?? false) ? 'Reconciled' : 'Recorded') : null,
        ]);

        $data = $this->shape($payroll->month, $payroll, $lines, $request);
        // Part V 19.5: what it was approved on, and whether every figure is
        // still as approved. Read against all its lines, whoever is looking.
        $snapshot = $payroll->snapshot;
        $data['snapshot'] = $snapshot ? [
            'takenAt' => $snapshot['takenAt'] ?? null,
            'rules' => $snapshot['rules'] ?? [],
            'employees' => $snapshot['employees'] ?? null,
            'totals' => $snapshot['totals'] ?? null,
            'intact' => ($snapshot['fingerprint'] ?? null) === self::fingerprint(PayrollLine::where('payroll_id', $payroll->id)->get()),
        ] : null;

        return $data;
    }

    private function shape(string $month, ?Payroll $payroll, $lines, ?Request $request = null): array
    {
        $sum = fn (string $key) => round($lines->sum($key), 3);
        $previous = $this->previousMonth($month, $request);
        $lines = $lines->map(function (array $line) use ($previous) {
            $before = $previous['lines'][$line['employeeId']] ?? null;
            $line['previousNet'] = $before['net'] ?? null;
            $line['previousGross'] = $before['gross'] ?? null;
            $line['previousAllowances'] = $before['allowances'] ?? null;
            $line['previousDeductions'] = $before['deductions'] ?? null;
            $line['netChange'] = $before ? round($line['net'] - $before['net'], 3) : null;
            $line['changeReasons'] = $before ? self::changeReasons($line, $before) : ($previous['exists'] ? ['New in this payroll'] : []);

            return $line;
        });
        // To pay: neither paid by this payroll nor on its own.
        $open = $lines->filter(fn ($line) => ! $line['separateSalary'] && ! $line['salaryNo']);
        $paidCount = $lines->count() - $open->count();

        $checks = $this->checks($lines);
        $payment = [
            'state' => ! in_array($payroll?->status, [Payroll::PARTIALLY_PAID, Payroll::PAID], true) ? 'Unpaid' : ($open->isEmpty() ? 'Fully Paid' : 'Partially Paid'),
            'paid' => $paidCount,
            'toPay' => $open->filter(fn ($line) => ! $line['held'])->count(),
            'held' => $open->filter(fn ($line) => $line['held'])->count(),
            'paidNet' => round($lines->filter(fn ($line) => $line['salaryNo'] || $line['separateSalary'])->sum('net'), 3),
            'openNet' => round($open->sum('net'), 3),
        ];

        return [
            'workflow' => self::workflow($payroll, $lines, $checks, $payment),
            'submittedAt' => $payroll?->submitted_at?->toIso8601String(),
            'submittedBy' => $payroll?->submitter?->name,
            'returnedAt' => $payroll?->returned_at?->toIso8601String(),
            'returnedBy' => $payroll?->returner?->name,
            'returnReason' => $payroll?->return_reason,
            // What was done to it, and every export and download of it (Part V 19.17).
            'history' => collect(array_reverse($payroll?->history ?? []))
                ->concat(PayrollAccessEvent::with('user')->where('month', $month)->get()->map(fn (PayrollAccessEvent $e) => [
                    'action' => $e->action, 'by' => $e->user?->name ?? 'SADEED', 'at' => $e->created_at->toIso8601String(), 'note' => $e->detail,
                ]))
                ->sortByDesc('at')->values()->all(),
            // Unpaid, Partially Paid or Fully Paid, by the salaries paid.
            'payment' => $payment,
            'checks' => $checks,
            'outstandingEarlier' => $this->outstandingEarlier($month, $request),
            'previous' => [
                'month' => $previous['month'],
                'label' => self::label($previous['month']),
                'exists' => $previous['exists'],
                'employees' => $previous['employees'],
                'gross' => $previous['gross'],
                'allowances' => $previous['allowances'],
                'deductions' => $previous['deductions'],
                // Who came and went between the two months (Part V 15.1).
                'joined' => $lines->filter(fn ($line) => $previous['exists'] && ! isset($previous['lines'][$line['employeeId']]))->pluck('name')->values()->all(),
                'left' => collect($previous['lines'])->reject(fn ($before, $id) => $lines->contains('employeeId', $id))->pluck('name')->values()->all(),
                'net' => $previous['net'],
            ],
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

    /**
     * Part V 19.18: the month's place in the whole workflow, every step kept
     * on this page - Calculate, Validate & Compare, Submit, Approve, Bank/WPS
     * files, Execute and Record Payment, Payslips, Reconcile, Reports. Each
     * step is done, current, upcoming or blocked (waiting on something
     * outside SADEED), with a short note on where it stands.
     *
     * @return list<array{key:string,label:string,state:string,note:?string}>
     */
    private static function workflow(?Payroll $payroll, Collection $lines, array $checks, array $payment): array
    {
        $calculated = $payroll !== null;
        $errors = collect($checks)->where('level', 'error')->count();
        $submitted = $calculated && $payroll->status !== Payroll::DRAFT;
        $approved = $calculated && $payroll->isLocked();
        $paidAny = $payment['state'] !== 'Unpaid';
        $fullyPaid = $payment['state'] === 'Fully Paid';
        // Paid by the payroll itself, so on a bank transfer SADEED recorded.
        $recorded = $lines->filter(fn ($line) => ($line['bankStatus'] ?? null) !== null);
        $reconciled = $recorded->filter(fn ($line) => $line['bankStatus'] === 'Reconciled');
        $allReconciled = $fullyPaid && $recorded->count() === $reconciled->count();

        $steps = [
            ['calculate', 'Calculate', $calculated, $calculated ? null : 'Preview from today\'s records'],
            ['validate', 'Validate & Compare', $calculated && ! $errors, $errors ? $errors.' to fix' : null],
            ['submit', 'Submit for Approval', $submitted, null],
            ['approve', 'Approve', $approved, $approved ? 'Figures locked' : null],
            // Part V 19.9-19.10: the file formats wait on the bank's templates.
            ['bankFiles', 'Bank / WPS Files', false, 'Awaiting bank template'],
            ['execute', 'Execute Payment', $paidAny, $paidAny ? null : 'Made at the bank'],
            ['record', 'Record Payment', $fullyPaid, $paidAny && ! $fullyPaid ? $payment['paid'].' paid, '.($payment['toPay'] + $payment['held']).' left' : null],
            ['payslips', 'Payslips', $fullyPaid, $paidAny ? 'On each employee\'s profile' : null],
            ['reconcile', 'Reconcile', $allReconciled, $recorded->isNotEmpty() && ! $allReconciled ? $reconciled->count().' of '.$recorded->count().' matched' : null],
            ['reports', 'Reports', $allReconciled, $approved ? 'Excel export and cost trend' : null],
        ];

        $current = false;

        return array_map(function (array $step) use (&$current) {
            [$key, $label, $done, $note] = $step;
            $state = match (true) {
                $key === 'bankFiles' => 'blocked',
                $done => 'done',
                ! $current => 'current',
                default => 'upcoming',
            };
            if ($state === 'current') {
                $current = true;
            }

            return ['key' => $key, 'label' => $label, 'state' => $state, 'note' => $note];
        }, $steps);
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
            'held' => $line->held_at !== null,
            'holdReason' => $line->hold_reason,
            'heldBy' => $line->relationLoaded('holder') ? $line->holder?->name : null,
            'heldAt' => $line->held_at?->toIso8601String(),
            'paidOn' => $line->paid_on?->format('Y-m-d'),
            'paymentReference' => $line->payment_reference,
            'bankAccount' => $line->relationLoaded('bankAccount') && $line->bankAccount ? $line->bankAccount->bank_name.' · '.substr((string) $line->bankAccount->account_number, -4) : null,
            'hasDocument' => (bool) $line->payment_document,
        ];
    }

    /* ---------------------------------------------------- checks & comparison */

    /**
     * The critical errors on every salary this payroll would pay, whoever is
     * looking: what stops approval.
     *
     * @return list<array{level:string, kind:string, employeeId:int, name:string, text:string}>
     */
    private function criticalErrors(Payroll $payroll): array
    {
        $lines = PayrollLine::where('payroll_id', $payroll->id)
            ->with(['separateSalary', 'salaryPayment', 'bankAccount', 'holder'])->get()
            ->map(fn (PayrollLine $line) => [...self::shapeLine($line), 'previousNet' => null, 'netChange' => null, 'changeReasons' => []])
            ->filter(fn (array $line) => ! $line['separateSalary']);

        return array_values(array_filter($this->checks($lines), fn ($check) => $check['level'] === 'error'));
    }

    /**
     * What should be looked at before the payroll is approved and paid:
     * missing bank details, people who have left, deductions that are
     * unusually large, nothing (or less than nothing) to pay, a salary
     * already paid on its own, and big changes from last month.
     *
     * @return list<array{level:string, kind:string, employeeId:int, name:string, text:string}>
     */
    private function checks(Collection $lines): array
    {
        $employees = Employee::query()->whereIn('id', $lines->pluck('employeeId'))->get()->keyBy('id');
        $out = [];
        $add = function (string $level, string $kind, array $line, string $text) use (&$out) {
            $out[] = ['level' => $level, 'kind' => $kind, 'employeeId' => $line['employeeId'], 'name' => $line['name'], 'text' => $text];
        };
        foreach ($lines as $line) {
            $employee = $employees[$line['employeeId']] ?? null;
            if ($employee && ($employee->salary_payment_method ?? 'Bank Transfer') === 'Bank Transfer' && ! $employee->iban && ! $employee->account_number) {
                $add('error', 'bank', $line, 'No bank account or IBAN on the employee record - the transfer cannot be made.');
            }
            // Part V 19.2: cash or cheque needs its reason, document and
            // approval, and is never treated as WPS-compliant.
            if ($employee && $employee->paidOutsideBank()) {
                $method = strtolower((string) $employee->salary_payment_method);
                $employee->outsideBankApproved()
                    ? $add('warning', 'method', $line, 'Paid by '.$method.' (approved) - outside the Wage Protection System.')
                    : $add('error', 'method', $line, 'Paid by '.$method.' without an approved justification and supporting document - approve it on the employee record first.');
            }
            // Part V 14.3: someone who has left is still owed what they earned,
            // so this is for review, not a reason to stop the payroll.
            if ($employee && $employee->status !== 'Active') {
                $add('warning', 'terminated', $line, 'The employee is '.strtolower((string) $employee->status).' - check they should be paid this month.');
            } elseif (! empty($line['details']['leftInMonth'])) {
                $add('warning', 'terminated', $line, 'Leaves during the month - paid for '.$line['daysWorked'].' of '.$line['daysInMonth'].' days.');
            }
            if ($line['net'] < 0) {
                $add('error', 'net', $line, 'Net pay is '.number_format($line['net'], 3).' OMR - deductions are more than the pay.');
            } elseif ($line['net'] == 0) {
                $add('warning', 'net', $line, 'Net pay is 0.000 OMR - nothing to transfer this month.');
            } elseif ($line['gross'] > 0 && $line['deductions'] > $line['gross'] * PayrollCalculator::DEDUCTION_REVIEW_SHARE) {
                $add('warning', 'deductions', $line, 'Deductions are '.round($line['deductions'] / $line['gross'] * 100).'% of gross pay.');
            }
            if ($line['separateSalary']) {
                $add('info', 'duplicate', $line, 'This month\'s salary was already prepared on its own ('.($line['separateSalary']['reference'] ?? 'salary').') - the payroll will not pay it again.');
            }
            if ($line['previousNet'] !== null && $line['previousNet'] > 0 && abs($line['netChange']) > $line['previousNet'] * PayrollCalculator::NET_CHANGE_REVIEW_SHARE) {
                $add('warning', 'change', $line, 'Net pay '.($line['netChange'] > 0 ? 'up' : 'down').' '.number_format(abs($line['netChange']), 3).' OMR on last month'.($line['changeReasons'] ? ' ('.implode(', ', $line['changeReasons']).')' : '').'.');
            }
        }

        return $out;
    }

    /** Last month's payroll, as saved: its totals and each employee's figures. */
    /**
     * Which of these salary payments a bank statement line has been matched
     * to - through the payroll transfer they were paid in, or on their own.
     *
     * @return array<int, bool> salary payment id => reconciled
     */
    private static function reconciled(array $salaryIds): array
    {
        if (! $salaryIds) {
            return [];
        }
        $matched = BankStatementLine::where('match_status', BankStatementLine::MATCHED)->whereNotNull('matched_key')->pluck('matched_key')->flip();
        $out = [];
        foreach (app(BookEntries::class)->all() as $entry) {
            foreach (array_intersect($entry['salaryIds'] ?? [], $salaryIds) as $id) {
                $out[$id] = isset($matched[$entry['key']]);
            }
        }

        return $out;
    }

    /**
     * Salaries from earlier approved payrolls that are still unpaid - held, or
     * not yet paid - including people who have since left (Part V 14.3): a
     * hold or a departure never removes what someone is owed, so they stay
     * in view on every later month until they are paid.
     */
    private function outstandingEarlier(string $month, ?Request $request): array
    {
        return PayrollLine::query()
            ->whereHas('payroll', fn ($q) => $q->where('month', '<', $month)->whereIn('status', [Payroll::APPROVED, Payroll::PARTIALLY_PAID]))
            ->whereNull('separate_salary_id')->whereNull('salary_payment_id')
            ->when($request, fn ($q) => $q->visibleTo($request->user()))
            ->with(['payroll', 'employee', 'holder'])
            ->get()
            ->sortBy(fn (PayrollLine $line) => $line->payroll->month.'-'.str_pad((string) $line->employee_id, 8, '0', STR_PAD_LEFT))
            ->map(fn (PayrollLine $line) => [
                'lineId' => $line->id,
                'month' => $line->payroll->month,
                'label' => self::label($line->payroll->month),
                'employeeId' => $line->employee_id,
                'name' => $line->name,
                'net' => (float) $line->net,
                'held' => $line->held_at !== null,
                'holdReason' => $line->hold_reason,
                'heldBy' => $line->holder?->name,
                'left' => $line->employee && $line->employee->status !== 'Active',
            ])
            ->values()
            ->all();
    }

    private function previousMonth(string $month, ?Request $request): array
    {
        $prev = CarbonImmutable::parse($month.'-01')->subMonth()->format('Y-m');
        $payroll = Payroll::where('month', $prev)->first();
        $lines = $payroll
            ? PayrollLine::where('payroll_id', $payroll->id)
                ->when($request, fn ($q) => $q->visibleTo($request->user()))
                ->get()
            : collect();

        return [
            'month' => $prev,
            'exists' => (bool) $payroll,
            'employees' => $lines->count(),
            'gross' => round((float) $lines->sum('gross'), 3),
            'allowances' => round((float) $lines->sum('allowances'), 3),
            'deductions' => round((float) $lines->sum('deductions'), 3),
            'net' => round((float) $lines->sum('net'), 3),
            'lines' => $lines->mapWithKeys(fn (PayrollLine $line) => [$line->employee_id => [
                'name' => $line->name,
                'net' => (float) $line->net, 'gross' => (float) $line->gross, 'basic' => (float) $line->basic,
                'allowances' => (float) $line->allowances, 'deductions' => (float) $line->deductions, 'daysWorked' => $line->days_worked,
                'loan' => (float) $line->loan, 'advance' => (float) $line->advance, 'penalties' => (float) $line->penalties,
                'leave' => (float) $line->sick_leave + (float) $line->unpaid_leave,
            ]])->all(),
        ];
    }

    /** Why an employee's pay differs from last month, in a few words. */
    private static function changeReasons(array $line, array $before): array
    {
        $why = [];
        $moved = fn (float $now, float $then) => abs($now - $then) >= 0.001;
        // Each reason carries its figures, last month's then this month's (Part V 15.1).
        $from = fn (string $what, float $then, float $now) => $what.' '.number_format($then, 3).' → '.number_format($now, 3);
        if ($moved($line['basic'], $before['basic'])) {
            $why[] = $line['daysWorked'] !== $before['daysWorked']
                ? 'days paid '.$before['daysWorked'].' → '.$line['daysWorked']
                : $from('basic salary', $before['basic'], $line['basic']);
        }
        if ($moved($line['allowances'], $before['allowances'])) {
            $why[] = $from('allowances', $before['allowances'], $line['allowances']);
        }
        if ($moved($line['loan'], $before['loan'])) {
            $why[] = $from('loan installment', $before['loan'], $line['loan']);
        }
        if ($moved($line['advance'], $before['advance'])) {
            $why[] = $from('salary advance', $before['advance'], $line['advance']);
        }
        if ($moved($line['penalties'], $before['penalties'])) {
            $why[] = $from('penalties', $before['penalties'], $line['penalties']);
        }
        if ($moved($line['sickLeave'] + $line['unpaidLeave'], $before['leave'])) {
            $why[] = $from('leave deductions', $before['leave'], $line['sickLeave'] + $line['unpaidLeave']);
        }

        return $why;
    }

    /* ---------------------------------------------------------- notices */

    /** Everybody who may approve the payroll. */
    private function approvers(): Collection
    {
        return User::query()->with('employee')->get()->filter(fn (User $user) => Access::allows($user, 'salaries.approve'))->values();
    }

    /** Everybody who records its payment. */
    private function payers(): Collection
    {
        return User::query()->with('employee')->get()->filter(fn (User $user) => Access::allows($user, 'salaries.pay'))->values();
    }

    private function tell(Collection $users, string $kind, string $title, string $body, Payroll $payroll): void
    {
        Notice::send($users, $kind, $title, $body, '/payroll?month='.$payroll->month);
    }

    /** The payroll and one line of it that can still be paid (or held). */
    private function payableLine(Request $request, int $lineId): array
    {
        $payroll = $this->find($request);
        if (! in_array($payroll->status, [Payroll::APPROVED, Payroll::PARTIALLY_PAID], true)) {
            throw ValidationException::withMessages(['month' => 'A salary can be held or released once the payroll is approved and before it is paid.']);
        }
        $line = $payroll->lines()->whereKey($lineId)->first();
        if (! $line || $line->isSettled()) {
            throw ValidationException::withMessages(['lineId' => 'This salary is already paid.']);
        }

        return [$payroll, $line];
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
