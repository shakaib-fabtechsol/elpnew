<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Money moved between two of the firm's own bank accounts (Banking >
     * Account Transfers): out of one account's book balance and into the
     * other's, with the bank's proof of the transfer kept beside it.
     */
    public function up(): void
    {
        Schema::create('bank_transfers', function (Blueprint $table) {
            $table->id();
            $table->string('transfer_no', 20)->unique();
            $table->date('transfer_date')->index();
            $table->foreignId('from_account_id')->constrained('firm_bank_accounts');
            $table->foreignId('to_account_id')->constrained('firm_bank_accounts');
            $table->decimal('amount', 14, 3);
            $table->string('reference', 60)->nullable();
            $table->string('proof_path')->nullable();
            $table->string('proof_name')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bank_transfers');
    }
};
