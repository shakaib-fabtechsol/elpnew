<?php

use App\Http\Controllers\Api\PayrollController;
use App\Models\Payroll;
use App\Services\Clients\ClientPaperNotices;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
 * Payroll on the 24th (the client, 13 Dec 2026): the month's payroll is
 * calculated if nobody has yet, put up for approval, and the managers who
 * approve it are told to review and approve it. A payroll already approved
 * or paid is left alone. --force runs it on any day.
 */
Artisan::command('payroll:remind {--force}', function (PayrollController $payroll) {
    if (! $this->option('force') && now()->day !== 24) {
        $this->info('Not the 24th: nothing to do.');

        return;
    }
    $month = now()->format('Y-m');
    $record = Payroll::firstOrNew(['month' => $month]);
    if (! $record->exists) {
        $payroll->calculateFor($record, $month, null);
    }
    if ($record->status === Payroll::DRAFT) {
        $payroll->submitFor($record, null);
        $this->info('The '.$month.' payroll is waiting for approval; the approvers have been told.');
    } else {
        $this->info('The '.$month.' payroll is '.strtolower($record->status).': nothing to do.');
    }
})->purpose('On the 24th, put the month\'s payroll up for approval and tell the managers');

Schedule::command('payroll:remind')->dailyAt('09:00');

/*
 * Part V 19.4: a salary change set for a later date waits in the employee's
 * salary structures; on its day the record takes it up. The payroll itself
 * always pays by the structures, whatever the record says.
 */
Artisan::command('payroll:apply-salary-changes', function () {
    $applied = 0;
    \App\Models\Employee::query()->with('salaryStructures')->each(function (\App\Models\Employee $employee) use (&$applied) {
        $applied += $employee->applyPayInForce() ? 1 : 0;
    });
    $this->info($applied.' employee record(s) brought up to the pay now in force.');
})->purpose('Bring employee records up to salary changes that have reached their effective date');

Schedule::command('payroll:apply-salary-changes')->dailyAt('00:10');

/*
 * Clients' contracts and powers of attorney (Part II 6): the people
 * responsible are told once when an active client's is missing or expired.
 */
Artisan::command('clients:check-papers', function (ClientPaperNotices $notices) {
    $this->info($notices->run().' notice(s) sent.');
})->purpose('Tell the responsible users about clients with a missing or expired contract or power of attorney');

Schedule::command('clients:check-papers')->dailyAt('08:00');

/*
 * Part V 19.7: a final settlement not yet paid is reminded to whoever pays
 * salaries two days before its Article 91 date, and again the day after it
 * passes.
 */
Artisan::command('offboarding:settlement-reminders', function () {
    $today = now()->toDateString();
    $payers = \App\Models\User::query()->with('employee')->get()
        ->filter(fn (\App\Models\User $user) => \App\Services\Permissions\Access::allows($user, 'salaries.pay'))->values();
    $sent = 0;
    \App\Models\Offboarding::query()->with('employee')->where('status', \App\Models\Offboarding::COMPLETED)->whereNull('settlement_paid_on')
        ->each(function (\App\Models\Offboarding $case) use ($today, $payers, &$sent) {
            $due = $case->settlementDueBy();
            $name = $case->employee?->name ?? 'A former employee';
            if ($today === \Carbon\CarbonImmutable::parse($due)->subDays(2)->toDateString()) {
                \App\Models\Notice::send($payers, 'settlement-due', 'Final settlement due in 2 days: '.$name, 'To be paid by '.$due.' (Labour Law Article 91).', '/offboarding/'.$case->id);
                $sent++;
            } elseif ($today === \Carbon\CarbonImmutable::parse($due)->addDay()->toDateString()) {
                \App\Models\Notice::send($payers, 'settlement-overdue', 'Final settlement overdue: '.$name, 'It was due by '.$due.' (Labour Law Article 91). Record the payment once it is made.', '/offboarding/'.$case->id);
                $sent++;
            }
        });
    $this->info($sent.' reminder(s) sent.');
})->purpose('Remind payers of final settlements nearing or past their Article 91 date');

Schedule::command('offboarding:settlement-reminders')->dailyAt('08:30');
