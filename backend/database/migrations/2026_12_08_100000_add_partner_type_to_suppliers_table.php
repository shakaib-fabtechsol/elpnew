<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Business Partners (the client's Business Partners sheet): a partner is a
     * Vendor, a CSR Partner or a Government entity, and Add Business Partner
     * asks for the IBAN, SWIFT/BIC, account holder, communication language and
     * notes. Every supplier already on file is a Vendor, and is numbered the
     * way the sheet numbers partners: BP-0002.
     */
    public function up(): void
    {
        Schema::table('suppliers', function (Blueprint $table) {
            $table->string('partner_type', 20)->default('Vendor')->after('supplier_no')->index();
            $table->string('iban', 40)->nullable()->after('account_number');
            $table->string('swift', 20)->nullable()->after('iban');
            $table->string('account_holder_name', 150)->nullable()->after('swift');
            $table->string('communication_language', 60)->nullable()->after('email');
            $table->text('notes')->nullable()->after('address');
        });

        DB::table('suppliers')->update(['partner_type' => 'Vendor']);

        $highest = 0;
        foreach (DB::table('suppliers')->orderBy('id')->get(['id', 'supplier_no']) as $row) {
            $serial = preg_match('/(\d+)$/', (string) $row->supplier_no, $m) ? (int) $m[1] : $row->id;
            $highest = max($highest, $serial);
            DB::table('suppliers')->where('id', $row->id)->update(['supplier_no' => 'BP-'.str_pad((string) $serial, 4, '0', STR_PAD_LEFT)]);
        }
        if ($highest > 0) {
            DB::table('sequences')->insertOrIgnore(['series' => 'BP', 'value' => 0]);
            DB::table('sequences')->where('series', 'BP')->where('value', '<', $highest)->update(['value' => $highest]);
        }
    }

    public function down(): void
    {
        foreach (DB::table('suppliers')->get(['id', 'supplier_no']) as $row) {
            if (preg_match('/^BP-(\d+)$/', (string) $row->supplier_no, $m)) {
                DB::table('suppliers')->where('id', $row->id)->update(['supplier_no' => 'SUP-'.str_pad((string) (int) $m[1], 3, '0', STR_PAD_LEFT)]);
            }
        }

        Schema::table('suppliers', function (Blueprint $table) {
            $table->dropIndex(['partner_type']);
            $table->dropColumn(['partner_type', 'iban', 'swift', 'account_holder_name', 'communication_language', 'notes']);
        });
    }
};
