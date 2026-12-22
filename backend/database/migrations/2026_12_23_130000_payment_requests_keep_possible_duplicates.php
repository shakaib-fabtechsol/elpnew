<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part IV 13.13: the earlier claims a payment request may repeat, found when
 * it is raised (or resubmitted) and kept for the reviewer to judge.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_requests', function (Blueprint $table) {
            $table->json('duplicates')->nullable()->after('approval_note');
        });
    }

    public function down(): void
    {
        Schema::table('payment_requests', function (Blueprint $table) {
            $table->dropColumn('duplicates');
        });
    }
};
