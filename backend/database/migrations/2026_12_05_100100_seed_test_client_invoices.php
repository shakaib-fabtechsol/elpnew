<?php

use Database\Seeders\ClientInvoiceSeeder;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Test invoices for the clients already on file, so the Invoices column
     * and the Client Invoices window have something to show while the system
     * is being tested. Runs once, as every migration does; clients added
     * later get none. A fresh database has no clients, so it adds nothing.
     */
    public function up(): void
    {
        if (! config('app.demo_data')) {
            return; // Sample data only where demo data is on (config/app.php).
        }
        (new ClientInvoiceSeeder)->run();
    }

    public function down(): void
    {
        // Test data: kept, or dropped with its table.
    }
};
