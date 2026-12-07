<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Money received that is not a client paying an invoice (Banking > Other
     * Receipts): bank interest, a supplier's refund, an insurance refund.
     */
    public function up(): void
    {
        Schema::create('other_receipts', function (Blueprint $table) {
            $table->id();
            $table->string('receipt_no', 20)->unique();
            $table->date('receipt_date')->index();
            $table->string('description', 160);
            $table->foreignId('account_id')->constrained('firm_bank_accounts');
            $table->decimal('amount', 14, 3);
            $table->string('reference', 60)->nullable();
            $table->string('attachment_path')->nullable();
            $table->string('attachment_name')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('other_receipts');
    }
};
