<?php

use App\Http\Controllers\Api\PayrollController;
use App\Models\Payroll;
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
