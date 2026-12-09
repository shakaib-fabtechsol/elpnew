<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Finance > Payroll: one payroll per month, and one line per employee in
     * it. The figures are kept on the lines because an approved payroll is
     * locked - what management approved must not move when an employee's
     * record changes afterwards.
     */
    public function up(): void
    {
        Schema::create('payrolls', function (Blueprint $table) {
            $table->id();
            $table->char('month', 7)->unique(); // YYYY-MM
            $table->string('status', 10)->default('Draft')->index();
            $table->timestamp('calculated_at')->nullable();
            $table->foreignId('calculated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('paid_on')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->foreignId('paid_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('payroll_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payroll_id')->constrained()->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained()->cascadeOnDelete();
            // The employee as they stood when the month was calculated.
            $table->string('emp_no', 20)->nullable();
            $table->string('name');
            $table->string('department', 60)->nullable();
            $table->string('branch', 60)->nullable();
            $table->string('occupation', 80)->nullable();
            $table->unsignedTinyInteger('days_in_month');
            $table->unsignedTinyInteger('days_worked');
            // Earnings
            $table->decimal('basic', 12, 3)->default(0);
            foreach (['special', 'housing', 'phone_allowance', 'transport', 'electricity', 'water'] as $allowance) {
                $table->decimal($allowance, 12, 3)->default(0);
            }
            $table->decimal('allowances', 12, 3)->default(0);
            $table->decimal('gross', 12, 3)->default(0);
            // Deductions
            $table->decimal('loan', 12, 3)->default(0);
            $table->decimal('advance', 12, 3)->default(0);
            $table->decimal('sick_leave', 12, 3)->default(0);
            $table->decimal('unpaid_leave', 12, 3)->default(0);
            $table->decimal('penalties', 12, 3)->default(0);
            $table->decimal('other_deduction', 12, 3)->default(0);
            $table->decimal('deductions', 12, 3)->default(0);
            $table->decimal('net', 12, 3)->default(0);
            // What each figure is made of: loans, advances, leave days, penalties.
            $table->json('details')->nullable();
            // The month's salary paid on its own, outside this payroll.
            $table->foreignId('separate_salary_id')->nullable()->constrained('salary_payments')->nullOnDelete();
            // The salary this payroll paid, once it is paid.
            $table->foreignId('salary_payment_id')->nullable()->constrained('salary_payments')->nullOnDelete();
            $table->timestamps();
            $table->unique(['payroll_id', 'employee_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payroll_lines');
        Schema::dropIfExists('payrolls');
    }
};
