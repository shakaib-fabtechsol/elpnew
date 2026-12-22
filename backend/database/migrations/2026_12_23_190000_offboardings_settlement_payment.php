<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part V 19.7: when the final settlement was paid, by whom and with which
 * transfer - so its Article 91 deadline can be watched until it is.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('offboardings', function (Blueprint $table) {
            $table->date('settlement_paid_on')->nullable()->after('settlement');
            $table->foreignId('settlement_paid_by')->nullable()->after('settlement_paid_on')->constrained('users')->nullOnDelete();
            $table->string('settlement_reference', 80)->nullable()->after('settlement_paid_by');
        });
    }

    public function down(): void
    {
        Schema::table('offboardings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('settlement_paid_by');
            $table->dropColumn(['settlement_paid_on', 'settlement_reference']);
        });
    }
};
