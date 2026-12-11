<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * How an employee's salary is paid (the client, 10 Dec 2026): Bank Transfer,
 * Check or Cash - Bank Transfer unless said otherwise, which is how everybody
 * is paid today.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->string('salary_payment_method', 20)->default('Bank Transfer')->after('salary_effective_date');
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->dropColumn('salary_payment_method');
        });
    }
};
