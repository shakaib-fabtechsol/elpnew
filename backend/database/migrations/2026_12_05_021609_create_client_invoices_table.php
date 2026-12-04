<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The firm's invoices to its clients, each raised on a case: what the
     * Invoices column and the Client Invoices window count.
     */
    public function up(): void
    {
        Schema::create('client_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            $table->string('invoice_no', 40)->unique();
            $table->string('description', 200);
            $table->string('file_no', 40)->nullable();
            $table->string('opponent', 200)->nullable();
            $table->string('stage', 40)->nullable();
            $table->string('reason', 200)->nullable();
            $table->date('invoice_date');
            $table->date('due_date')->nullable();
            $table->decimal('amount', 12, 3);
            $table->decimal('paid_amount', 12, 3)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_invoices');
    }
};
