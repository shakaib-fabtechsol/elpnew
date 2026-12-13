<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Payroll's approval and payment workflow (the client, 13 Dec 2026):
     * submitted for approval, approved or returned with a reason, paid in one
     * go or employee by employee from a firm bank account with a reference
     * and a supporting document, a salary held with a reason - and every step
     * kept in the payroll's history. Plus the notices SADEED sends people
     * (the manager on the 24th, the employee when the salary is deposited).
     */
    public function up(): void
    {
        Schema::table('payrolls', function (Blueprint $table) {
            // Draft, Pending Approval, Approved, Partially Paid, Paid.
            $table->string('status', 20)->default('Draft')->change();
            $table->timestamp('submitted_at')->nullable()->after('calculated_by');
            $table->foreignId('submitted_by')->nullable()->after('submitted_at')->constrained('users')->nullOnDelete();
            $table->timestamp('returned_at')->nullable()->after('submitted_by');
            $table->foreignId('returned_by')->nullable()->after('returned_at')->constrained('users')->nullOnDelete();
            $table->string('return_reason', 500)->nullable()->after('returned_by');
            $table->json('history')->nullable();
        });

        Schema::table('payroll_lines', function (Blueprint $table) {
            $table->timestamp('held_at')->nullable();
            $table->foreignId('held_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('hold_reason', 500)->nullable();
            $table->date('paid_on')->nullable();
            $table->foreignId('bank_account_id')->nullable()->constrained('firm_bank_accounts')->nullOnDelete();
            $table->string('payment_reference', 80)->nullable();
            $table->string('payment_document')->nullable();
        });

        Schema::create('notices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 40)->index();
            $table->string('title', 160);
            $table->string('body', 500)->nullable();
            $table->string('href', 200)->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notices');
        Schema::table('payroll_lines', function (Blueprint $table) {
            $table->dropConstrainedForeignId('held_by');
            $table->dropConstrainedForeignId('bank_account_id');
            $table->dropColumn(['held_at', 'hold_reason', 'paid_on', 'payment_reference', 'payment_document']);
        });
        Schema::table('payrolls', function (Blueprint $table) {
            $table->dropConstrainedForeignId('submitted_by');
            $table->dropConstrainedForeignId('returned_by');
            $table->dropColumn(['submitted_at', 'returned_at', 'return_reason', 'history']);
        });
    }
};
