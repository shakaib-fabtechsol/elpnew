<?php

use Database\Seeders\ExpenseRequestSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Test direct expenses, so Expense Reports - which kept them in the
     * browser - has a few on the server to show while the system is being
     * tested. Runs once, only while the table is empty and only where the
     * demo users they were recorded by are on file; a fresh database gets
     * nothing. Only the direct expenses are seeded; payment requests and
     * court fees are left as they are.
     */
    public function up(): void
    {
        if (! config('app.demo_data')) {
            return; // Sample data only where demo data is on (config/app.php).
        }
        if (DB::table('direct_expenses')->exists()) {
            return;
        }
        if (! DB::table('users')->where('email', 'admin@sadeed.om')->exists()) {
            return;
        }
        (new ExpenseRequestSeeder)->runDirectExpenses();
    }

    public function down(): void
    {
        // Test data: kept, or dropped with its table.
    }
};
