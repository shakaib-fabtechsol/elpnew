<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Every time a client is made inactive or active again: from what, to what,
 * why, by whom and when (Part II 7.2). Written once, never changed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_status_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            $table->string('from_status', 20)->nullable();
            $table->string('to_status', 20);
            $table->text('reason');
            // What was open when it was deactivated, as the person was warned of it.
            $table->json('warnings')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('by_name')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_status_events');
    }
};
