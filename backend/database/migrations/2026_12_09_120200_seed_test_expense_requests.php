<?php

use Database\Seeders\ExpenseRequestSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Test payment requests and court fee payments, so the pages that kept
     * them in the browser have something on the server to show while the
     * system is being tested. Runs once, only while both tables are empty and
     * only where what they refer to is on file (the demo users, the business
     * partners, the clients); a fresh database gets nothing.
     */
    public function up(): void
    {
        if (! config('app.demo_data')) {
            return; // Sample data only where demo data is on (config/app.php).
        }
        if (DB::table('payment_requests')->exists() || DB::table('court_fees')->exists()) {
            return;
        }
        if (! DB::table('users')->where('email', 'admin@sadeed.om')->exists()) {
            return;
        }
        if (DB::table('suppliers')->exists() || DB::table('clients')->exists()) {
            (new ExpenseRequestSeeder)->run();
        }
    }

    public function down(): void
    {
        // Test data: kept, or dropped with its tables.
    }
};
