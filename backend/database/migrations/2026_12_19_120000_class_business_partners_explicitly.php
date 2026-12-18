<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Part II 10: a business partner is classed as a Supplier, a Service
     * Provider, a CSR Partner or a Government entity. The partners already on
     * file as Vendors are given the class Financial Requests placed them in
     * until now (Government category: Government; Office Supplies or no
     * category: Supplier; any other: Service Provider), so no payee moves.
     * From here on the class is chosen on the partner, and can be changed there.
     */
    public function up(): void
    {
        DB::table('suppliers')->where('partner_type', 'Vendor')->where('category', 'Government')
            ->update(['partner_type' => 'Government']);
        DB::table('suppliers')->where('partner_type', 'Vendor')
            ->where(fn ($q) => $q->whereNull('category')->orWhereIn('category', ['', 'Office Supplies']))
            ->update(['partner_type' => 'Supplier']);
        DB::table('suppliers')->where('partner_type', 'Vendor')->update(['partner_type' => 'Service Provider']);

        Schema::table('suppliers', function (Blueprint $table) {
            $table->string('partner_type', 20)->default('Supplier')->change();
        });
    }

    public function down(): void
    {
        DB::table('suppliers')->whereIn('partner_type', ['Supplier', 'Service Provider'])->update(['partner_type' => 'Vendor']);

        Schema::table('suppliers', function (Blueprint $table) {
            $table->string('partner_type', 20)->default('Vendor')->change();
        });
    }
};
