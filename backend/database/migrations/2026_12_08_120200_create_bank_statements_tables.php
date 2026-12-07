<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Imported bank statements and the transactions read off them (Banking >
     * Bank Statements). The original file is kept unchanged; the lines are
     * what the bank says, never edited, and each carries the outcome of
     * matching it against SADEED's own records.
     */
    public function up(): void
    {
        Schema::create('bank_statements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('account_id')->constrained('firm_bank_accounts');
            $table->date('period_from');
            $table->date('period_to');
            $table->decimal('opening_balance', 14, 3)->nullable();
            $table->decimal('closing_balance', 14, 3)->nullable();
            // Processing | Processed | Failed
            $table->string('status', 12)->default('Processing')->index();
            $table->string('failure_reason')->nullable();
            // How the file was read: excel, csv, pdf-text, ai.
            $table->string('extraction_method', 20)->nullable();
            $table->string('file_path')->nullable();
            $table->string('file_name')->nullable();
            $table->unsignedInteger('file_size')->nullable();
            $table->foreignId('imported_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['account_id', 'period_from', 'period_to']);
        });

        Schema::create('bank_statement_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('statement_id')->constrained('bank_statements')->cascadeOnDelete();
            $table->date('line_date');
            $table->string('description', 255);
            $table->string('reference', 80)->nullable();
            // Signed: money in is positive, money out negative.
            $table->decimal('amount', 14, 3);
            $table->decimal('balance', 14, 3)->nullable();
            // matched | amount_mismatch | possible_match | missing_in_sadeed | unidentified
            $table->string('match_status', 20)->index();
            // The SADEED record it is matched to, or the one suggested ("transfer:12").
            $table->string('matched_key', 60)->nullable()->index();
            $table->string('suggested_key', 60)->nullable();
            $table->unsignedSmallInteger('suggested_count')->default(0);
            $table->boolean('matched_manually')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bank_statement_lines');
        Schema::dropIfExists('bank_statements');
    }
};
