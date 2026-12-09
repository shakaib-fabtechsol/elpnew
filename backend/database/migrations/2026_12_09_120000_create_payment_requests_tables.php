<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Payment Requests (Finance > Payment Requests, Pending Disbursements and
     * a business partner's Add Expense Request): a partner's invoice raised
     * for payment, its expense lines, the payments made against it and the
     * trail of who did what. Kept in the browser until now.
     */
    public function up(): void
    {
        Schema::create('payment_requests', function (Blueprint $table) {
            $table->id();
            // GIN-2026-001 for good; REQ 4/2026 only while somebody still has to act.
            $table->string('reference', 30)->unique();
            $table->string('request_no', 30)->nullable()->index();
            $table->date('invoice_date');
            $table->string('invoice_number', 80);
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->string('supplier_name');
            $table->string('branch', 60)->nullable();
            $table->boolean('no_invoice')->default(false);
            $table->string('invoice_file_path')->nullable();
            $table->string('invoice_file_name')->nullable();
            // employee | admin: an admin-raised request skips the accountant.
            $table->string('creator_role', 10)->default('employee');
            $table->string('status', 20)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('created_by_name')->nullable();
            $table->timestamps();
        });

        Schema::create('payment_request_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_request_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('position')->default(0);
            $table->string('type_key', 40);
            $table->json('path');
            $table->string('link_kind', 20)->nullable();
            $table->unsignedBigInteger('link_id')->nullable();
            $table->string('description', 500)->nullable();
            $table->decimal('amount_before_tax', 14, 3);
            $table->decimal('tax_amount', 14, 3)->default(0);
        });

        Schema::create('payment_request_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_request_id')->constrained()->cascadeOnDelete();
            $table->date('paid_on');
            $table->decimal('amount', 14, 3);
            $table->string('method', 40);
            $table->string('reference', 80)->nullable();
            $table->foreignId('account_id')->nullable()->constrained('firm_bank_accounts')->nullOnDelete();
            $table->string('from_account')->nullable();
            $table->string('document_path')->nullable();
            $table->string('document_name')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('payment_request_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_request_id')->constrained()->cascadeOnDelete();
            // The day the step is dated (a payment's own date); created_at is when it was written.
            $table->date('happened_on');
            $table->string('action', 80);
            $table->text('reason')->nullable();
            $table->string('from_status', 20)->nullable();
            $table->string('to_status', 20)->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('by_name')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_request_events');
        Schema::dropIfExists('payment_request_payments');
        Schema::dropIfExists('payment_request_lines');
        Schema::dropIfExists('payment_requests');
    }
};
