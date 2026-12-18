<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Conflict of interest checks needing a lawyer's review (Part II 7): a client
 * added although the check found existing clients or related parties that
 * may conflict. Kept with what was checked, what it found, who went on
 * anyway, and the authorised lawyer's decision.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conflict_checks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->nullable()->constrained()->nullOnDelete();
            // The names and identifiers checked.
            $table->json('query');
            // The possible conflicts found (DuplicateFinder matches).
            $table->json('matches');
            // pending | cleared | flagged
            $table->string('status', 10)->default('pending')->index();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('conflict_checks');
    }
};
