<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Clients, as the client's Clients sheets lay them out (December 2026): the
 * six steps of Add New Client - conflict of interest check, documents,
 * client information, billing / tax / bank, contracts, power of attorney.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clients', function (Blueprint $table) {
            $table->id();
            $table->string('client_no', 20)->unique();
            // Individual | Company | Other Entity
            $table->string('type', 20);
            $table->date('registration_date')->nullable();
            $table->string('name_ar', 200)->nullable();
            $table->string('name_en', 200)->nullable();
            // The CR number of a company or entity, the civil ID of an individual.
            $table->string('reference_no', 40)->nullable()->index();
            $table->date('reference_expiry')->nullable();

            // Communication
            $table->json('languages')->nullable();
            $table->json('emails')->nullable();
            $table->json('phones')->nullable();
            $table->boolean('notify_email')->default(true);
            $table->boolean('notify_whatsapp')->default(true);

            // Billing, tax and bank
            $table->boolean('vat_registered')->nullable();
            $table->string('vat_no', 40)->nullable();
            $table->date('vat_expiry')->nullable();
            $table->string('tin', 40)->nullable();
            $table->date('tin_expiry')->nullable();
            $table->foreignId('firm_bank_account_id')->nullable()->constrained('firm_bank_accounts')->nullOnDelete();
            $table->string('bank_name', 80)->nullable();
            $table->string('account_no', 40)->nullable();
            $table->string('iban', 40)->nullable();
            $table->string('account_with_iban', 60)->nullable();
            $table->string('swift', 20)->nullable();

            // Contracts: Standing Agreement | Matter-Specific Agreement | No Contract Currently
            $table->string('contract_type', 40)->nullable();

            // Power of attorney: Available | Not Available
            $table->string('poa_status', 20)->nullable();
            $table->string('poa_no', 40)->nullable();
            $table->date('poa_expiry')->nullable();
            // All Branches | Muscat | Salalah
            $table->string('poa_branch', 40)->nullable();

            // The conflict of interest check the client was registered after.
            $table->json('conflict_check')->nullable();
            // The steps of Add New Client finished (keys).
            $table->json('steps_done')->nullable();

            // Active | Inactive
            $table->string('status', 20)->default('Active');
            $table->date('inactive_since')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('client_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            $table->string('type', 60);
            $table->string('document_number', 60)->nullable();
            $table->string('file_name');
            $table->string('file_path');
            $table->unsignedBigInteger('file_size')->default(0);
            $table->string('mime_type', 100)->nullable();
            $table->date('expiry')->nullable();
            $table->timestamp('uploaded_at')->nullable();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('client_contracts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            $table->string('contract_no', 40)->nullable();
            $table->string('name', 200);
            $table->date('signing_date')->nullable();
            $table->date('effective_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->string('renewal_type', 80)->nullable();
            $table->string('payment_terms', 200)->nullable();
            $table->unsignedInteger('linked_matters')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_contracts');
        Schema::dropIfExists('client_documents');
        Schema::dropIfExists('clients');
    }
};
