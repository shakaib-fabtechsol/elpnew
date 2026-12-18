<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    /**
     * The SADEED Numbering System (Part II 17): employee, client and business
     * partner numbers are written without a separator - EMP0001, CL0001,
     * BP0001 - keeping the serial each already has; every one of them gets a
     * permanent UUID; clients are counted in a locked sequence like the
     * others; and each branch may be given its own case file code.
     */
    private const SERIES = ['employees' => ['emp_no', 'EMP'], 'clients' => ['client_no', 'CL'], 'suppliers' => ['supplier_no', 'BP']];

    public function up(): void
    {
        foreach (self::SERIES as $table => [$column, $prefix]) {
            Schema::table($table, function (Blueprint $t) {
                $t->uuid('uuid')->nullable()->after('id');
            });

            $highest = 0;
            foreach (DB::table($table)->orderBy('id')->get(['id', $column]) as $row) {
                $serial = preg_match('/(\d+)$/', (string) $row->{$column}, $m) ? (int) $m[1] : $row->id;
                $highest = max($highest, $serial);
                DB::table($table)->where('id', $row->id)->update([
                    $column => $prefix.str_pad((string) $serial, 4, '0', STR_PAD_LEFT),
                    'uuid' => (string) Str::uuid(),
                ]);
            }

            Schema::table($table, function (Blueprint $t) {
                $t->unique('uuid');
            });

            DB::table('sequences')->insertOrIgnore(['series' => $prefix, 'value' => 0]);
            DB::table('sequences')->where('series', $prefix)->where('value', '<', $highest)->update(['value' => $highest]);
        }

        Schema::table('firm_branches', function (Blueprint $t) {
            $t->string('case_code', 3)->nullable()->unique()->after('branch_number');
        });
    }

    public function down(): void
    {
        Schema::table('firm_branches', function (Blueprint $t) {
            $t->dropUnique(['case_code']);
            $t->dropColumn('case_code');
        });

        foreach (self::SERIES as $table => [$column, $prefix]) {
            foreach (DB::table($table)->get(['id', $column]) as $row) {
                if (preg_match('/^'.$prefix.'(\d+)$/', (string) $row->{$column}, $m)) {
                    DB::table($table)->where('id', $row->id)->update([$column => $prefix.'-'.$m[1]]);
                }
            }
            Schema::table($table, function (Blueprint $t) {
                $t->dropUnique(['uuid']);
                $t->dropColumn('uuid');
            });
        }
    }
};
