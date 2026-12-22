<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Part V 19.17: correcting a payroll and exporting it became permissions of
 * their own. Whoever could do them until now keeps them - unlocking an
 * approved payroll came with approving it, and exporting with viewing it -
 * and each can then be taken away on its own.
 *
 * Every export and download of payroll information is kept in
 * payroll_access_events: who, what, when, and for which month.
 */
return new class extends Migration
{
    private const GRANTS = ['salaries.approve' => 'payrollCorrections.edit', 'salaries.view' => 'payrollExports.view'];

    public function up(): void
    {
        Schema::create('payroll_access_events', function (Blueprint $table) {
            $table->id();
            $table->string('month', 7)->index();
            $table->string('action', 40);
            $table->string('detail')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('ip', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        DB::table('employee_permissions')->orderBy('id')->each(function ($row) {
            $grants = json_decode($row->grants ?? '[]', true) ?: [];
            $added = false;
            foreach (self::GRANTS as $had => $new) {
                if (in_array($had, $grants, true) && ! in_array($new, $grants, true)) {
                    $grants[] = $new;
                    $added = true;
                }
            }
            if ($added) {
                DB::table('employee_permissions')->where('id', $row->id)->update(['grants' => json_encode(array_values($grants))]);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payroll_access_events');
        DB::table('employee_permissions')->orderBy('id')->each(function ($row) {
            $grants = array_values(array_diff(json_decode($row->grants ?? '[]', true) ?: [], array_values(self::GRANTS)));
            DB::table('employee_permissions')->where('id', $row->id)->update(['grants' => json_encode($grants)]);
        });
    }
};
