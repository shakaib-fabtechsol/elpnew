<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Money the bank took out that SADEED had no record of (Bank Transactions >
     * Add to SADEED): a bank charge nobody knew about, an expense paid but
     * never entered. BE-00001.
     *
     * amount is the expense: positive for money out of the account, negative
     * where money came back in and was filed against expenses (a refunded
     * charge). statement_line_id is the statement line it was added from, so
     * one line is never added twice; other receipts carry the same column for
     * lines added as income.
     */
    public function up(): void
    {
        Schema::create('bank_expenses', function (Blueprint $table) {
            $table->id();
            $table->string('expense_no', 20)->unique();
            $table->date('expense_date')->index();
            $table->foreignId('account_id')->constrained('firm_bank_accounts');
            $table->string('description', 160);
            $table->string('reference', 80)->nullable();
            $table->string('category', 40);
            $table->decimal('amount', 14, 3);
            $table->foreignId('statement_line_id')->nullable()->unique()->constrained('bank_statement_lines')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::table('other_receipts', function (Blueprint $table) {
            $table->foreignId('statement_line_id')->nullable()->unique()->after('attachment_name')->constrained('bank_statement_lines')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('other_receipts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('statement_line_id');
        });
        Schema::dropIfExists('bank_expenses');
    }
};
