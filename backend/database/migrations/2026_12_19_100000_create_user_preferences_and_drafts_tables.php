<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What a person keeps for themselves, on the server so it follows them to any
 * device (SADEED Design System, Part I 3.2, 5.2 and 6.2):
 *
 *   user_preferences  a table's columns, filters and rows per page, a sidebar
 *                     folded or open - one JSON value per key
 *   drafts            a form saved on purpose with Save Draft (never
 *                     autosaved), one per form and person
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('key', 190);
            $table->json('value');
            $table->timestamps();
            $table->unique(['user_id', 'key']);
        });

        Schema::create('drafts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('key', 190);
            // What the draft is of, for a list of one's drafts ("Salary Advance").
            $table->string('label')->nullable();
            $table->json('payload');
            $table->timestamps();
            $table->unique(['user_id', 'key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('drafts');
        Schema::dropIfExists('user_preferences');
    }
};
