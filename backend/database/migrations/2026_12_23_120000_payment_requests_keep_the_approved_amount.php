<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part IV 13.12: a payment request keeps what was asked, what was approved
 * and what was paid apart. Management may approve less than was asked, with
 * the reason kept; payments then stop at the approved amount. Empty means the
 * whole request was approved (every request decided before this).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_requests', function (Blueprint $table) {
            $table->decimal('approved_amount', 14, 3)->nullable()->after('status');
            $table->string('approval_note', 500)->nullable()->after('approved_amount');
        });
    }

    public function down(): void
    {
        Schema::table('payment_requests', function (Blueprint $table) {
            $table->dropColumn(['approved_amount', 'approval_note']);
        });
    }
};
