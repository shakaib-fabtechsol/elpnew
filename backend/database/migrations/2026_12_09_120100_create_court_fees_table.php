<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Court Fee Payments (Judicial Authority Expenses): what the firm pays a
     * court on a case's behalf, with the case it belongs to, the payment it
     * went out on, and who submitted and approved it. Kept in the browser
     * until now.
     */
    public function up(): void
    {
        Schema::create('court_fees', function (Blueprint $table) {
            $table->id();
            $table->string('fee_no', 30)->unique();
            $table->string('branch', 60);
            $table->foreignId('client_id')->nullable()->constrained('clients')->nullOnDelete();
            $table->string('client_name');
            $table->string('opponent')->nullable();
            $table->string('court')->nullable();
            $table->string('level', 40)->nullable();
            $table->string('case_no', 60)->index();
            $table->string('location')->nullable();
            $table->string('expense_type', 60)->index();
            $table->string('category', 60);
            $table->string('subcategory', 60)->nullable();
            $table->decimal('amount', 14, 3);
            $table->string('payment_method', 40)->nullable();
            $table->string('bank', 80)->nullable();
            $table->string('account_no', 60)->nullable();
            $table->string('receipt_path')->nullable();
            $table->string('receipt_name')->nullable();
            // Pending | Approved | Rejected
            $table->string('status', 20)->default('Pending')->index();
            $table->text('rejection_reason')->nullable();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('submitted_by_name')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->foreignId('accountant_approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('accountant_approved_by_name')->nullable();
            $table->timestamp('accountant_approved_at')->nullable();
            $table->foreignId('finance_approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('finance_approved_by_name')->nullable();
            $table->timestamp('finance_approved_at')->nullable();
            $table->foreignId('rejected_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('rejected_by_name')->nullable();
            $table->timestamp('rejected_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('court_fees');
    }
};
