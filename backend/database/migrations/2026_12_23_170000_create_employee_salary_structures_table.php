<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Part V 19.4: an employee's pay as it stood from each effective date - the
 * basic salary, every allowance and the recurring deduction. The payroll pays
 * each period by the structure in force then; earlier ones are kept.
 *
 * Every employee starts with one structure: their pay today, from their
 * salary effective date (or joining date).
 */
return new class extends Migration
{
    private const PAY = ['salary', 'special', 'housing', 'phone_allowance', 'transport', 'electricity', 'water', 'other_deduction'];

    public function up(): void
    {
        Schema::create('employee_salary_structures', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $table->date('effective_from');
            foreach (self::PAY as $column) {
                $table->decimal($column, 12, 3)->default(0);
            }
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['employee_id', 'effective_from']);
        });

        $now = now();
        DB::table('employees')->orderBy('id')->each(function ($employee) use ($now) {
            DB::table('employee_salary_structures')->insert([
                'employee_id' => $employee->id,
                'effective_from' => substr((string) ($employee->salary_effective_date ?: $employee->date_of_joining ?: $now->toDateString()), 0, 10),
                ...collect(self::PAY)->mapWithKeys(fn ($c) => [$c => $employee->{$c} ?? 0])->all(),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_salary_structures');
    }
};
