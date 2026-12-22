<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part V 19.5: what an approved payroll was approved on - each employee's
 * details as they stood, the rules applied, the totals and a fingerprint of
 * every figure - kept with it, whatever changes afterwards.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payrolls', function (Blueprint $table) {
            $table->json('snapshot')->nullable()->after('history');
        });
        Schema::table('payroll_lines', function (Blueprint $table) {
            $table->json('employee_snapshot')->nullable()->after('details');
        });
    }

    public function down(): void
    {
        Schema::table('payrolls', fn (Blueprint $table) => $table->dropColumn('snapshot'));
        Schema::table('payroll_lines', fn (Blueprint $table) => $table->dropColumn('employee_snapshot'));
    }
};
