<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part IV 13.14: whether a request's VAT can be recovered is decided by the
 * accountant (or the finance manager, for requests that skip the accountant),
 * never by the requester. Who decided it is kept with the answer.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payment_requests', function (Blueprint $table) {
            $table->boolean('vat_recoverable')->nullable()->after('duplicates');
            $table->string('vat_decided_by')->nullable()->after('vat_recoverable');
        });
    }

    public function down(): void
    {
        Schema::table('payment_requests', function (Blueprint $table) {
            $table->dropColumn(['vat_recoverable', 'vat_decided_by']);
        });
    }
};
