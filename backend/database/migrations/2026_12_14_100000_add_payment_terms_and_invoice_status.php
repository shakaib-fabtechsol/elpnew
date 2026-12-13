<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Invoice Payment Terms (Days) on the client - Step 4, Billing & Payment
     * Terms - from which every invoice's due date is counted; and what the
     * Invoices page shows of an invoice: the day it was paid in full, and who
     * cancelled it, when and why.
     */
    public function up(): void
    {
        Schema::table('clients', function (Blueprint $table) {
            $table->unsignedSmallInteger('payment_terms_days')->nullable()->after('swift');
        });

        Schema::table('client_invoices', function (Blueprint $table) {
            $table->date('paid_at')->nullable()->after('paid_amount');
            $table->timestamp('cancelled_at')->nullable()->after('paid_at');
            $table->string('cancelled_by', 120)->nullable()->after('cancelled_at');
            $table->string('cancelled_by_role', 80)->nullable()->after('cancelled_by');
            $table->string('cancellation_reason', 200)->nullable()->after('cancelled_by_role');
        });

        // Invoices already settled: paid when they were last updated.
        DB::table('client_invoices')
            ->whereColumn('paid_amount', '>=', 'amount')
            ->whereNull('paid_at')
            ->update(['paid_at' => DB::raw('DATE(updated_at)')]);
    }

    public function down(): void
    {
        Schema::table('client_invoices', function (Blueprint $table) {
            $table->dropColumn(['paid_at', 'cancelled_at', 'cancelled_by', 'cancelled_by_role', 'cancellation_reason']);
        });
        Schema::table('clients', function (Blueprint $table) {
            $table->dropColumn('payment_terms_days');
        });
    }
};
