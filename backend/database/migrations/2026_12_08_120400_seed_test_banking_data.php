<?php

use Database\Seeders\BankingSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Test transfers, other receipts and one imported statement for Banking,
     * so its pages have something to show while the system is being tested.
     * Runs once, and only where the firm's bank accounts are already on file;
     * a fresh database has none and gets nothing.
     */
    public function up(): void
    {
        if (! config('app.demo_data')) {
            return; // Sample data only where demo data is on (config/app.php).
        }
        if (DB::table('firm_bank_accounts')->exists()) {
            (new BankingSeeder)->run();
        }
    }

    public function down(): void
    {
        // Test data: kept, or dropped with its tables.
    }
};
