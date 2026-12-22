<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Part V 15.3: holding a salary became its own permission (salaryHolds.edit),
 * apart from paying salaries. Whoever could pay salaries could hold them
 * until now, so they keep it; it can then be taken away on its own.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('employee_permissions')->orderBy('id')->each(function ($row) {
            $grants = json_decode($row->grants ?? '[]', true) ?: [];
            if (in_array('salaries.pay', $grants, true) && ! in_array('salaryHolds.edit', $grants, true)) {
                $grants[] = 'salaryHolds.edit';
                DB::table('employee_permissions')->where('id', $row->id)->update(['grants' => json_encode(array_values($grants))]);
            }
        });
    }

    public function down(): void
    {
        DB::table('employee_permissions')->orderBy('id')->each(function ($row) {
            $grants = array_values(array_diff(json_decode($row->grants ?? '[]', true) ?: [], ['salaryHolds.edit']));
            DB::table('employee_permissions')->where('id', $row->id)->update(['grants' => json_encode($grants)]);
        });
    }
};
