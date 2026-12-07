<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The audit trail of reconciliation: every import, automatic match,
     * confirmed or rejected match, note and review - who, what and when.
     * Rows are only ever added.
     */
    public function up(): void
    {
        Schema::create('bank_reconciliation_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('statement_id')->constrained('bank_statements')->cascadeOnDelete();
            $table->foreignId('line_id')->nullable()->constrained('bank_statement_lines')->cascadeOnDelete();
            // A SADEED record with no statement line ("Not found in bank statement").
            $table->string('entry_key', 60)->nullable();
            // imported | auto_matched | match_confirmed | matched_manually | match_rejected | note | reviewed
            $table->string('action', 20)->index();
            $table->text('note')->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->nullable();
            $table->index(['statement_id', 'line_id']);
            $table->index(['statement_id', 'entry_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bank_reconciliation_events');
    }
};
