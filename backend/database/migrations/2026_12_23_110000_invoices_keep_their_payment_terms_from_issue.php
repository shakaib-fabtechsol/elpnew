<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Part IV 13-a: an invoice keeps the payment terms it was issued with; a
     * later change to the client's terms leaves every existing invoice as it
     * is - open ones too, not only settled ones. Existing invoices take the
     * terms they were settled on, or else the client's terms today.
     */
    public function up(): void
    {
        Schema::table('client_invoices', function (Blueprint $table) {
            $table->unsignedSmallInteger('payment_terms_days')->nullable()->after('due_date');
        });

        $terms = DB::table('clients')->pluck('payment_terms_days', 'id');
        foreach (DB::table('client_invoices')->get(['id', 'client_id', 'settled_terms_days']) as $invoice) {
            DB::table('client_invoices')->where('id', $invoice->id)->update([
                'payment_terms_days' => $invoice->settled_terms_days ?? ($terms[$invoice->client_id] ?? null),
            ]);
        }

        Schema::table('client_invoices', function (Blueprint $table) {
            $table->dropColumn('settled_terms_days');
        });
    }

    public function down(): void
    {
        Schema::table('client_invoices', function (Blueprint $table) {
            $table->unsignedSmallInteger('settled_terms_days')->nullable()->after('due_date');
        });
        DB::table('client_invoices')->update(['settled_terms_days' => DB::raw('payment_terms_days')]);
        Schema::table('client_invoices', function (Blueprint $table) {
            $table->dropColumn('payment_terms_days');
        });
    }
};
