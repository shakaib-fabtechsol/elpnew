<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Firm Profile (the client's Company File sheets): the firm's own record,
 * its owner or partners, its branches and the papers it was set up from.
 * There is one firm, so firm_profiles holds a single row.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('firm_profiles', function (Blueprint $table) {
            $table->id();
            // Law Firm (Legal Office) | Company - decides Owner or Partners.
            $table->string('company_type', 20)->default('Law Firm');
            $table->string('name_en', 160)->nullable();
            $table->string('trade_name', 160)->nullable();
            $table->string('name_ar', 160)->nullable();
            $table->string('moj_license_no', 60)->nullable();
            $table->date('moj_license_expiry')->nullable();
            $table->string('main_phone', 40)->nullable();
            $table->string('main_email', 160)->nullable();
            $table->string('cr_number', 40)->nullable();
            $table->date('cr_expiry')->nullable();
            $table->string('tax_registration_no', 60)->nullable();
            $table->date('tax_expiry')->nullable();
            $table->string('vat_registration_no', 60)->nullable();
            $table->date('vat_expiry')->nullable();
            $table->string('chamber_no', 60)->nullable();
            $table->date('chamber_expiry')->nullable();
            $table->string('address', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('firm_partners', function (Blueprint $table) {
            $table->id();
            $table->string('name', 160);
            $table->string('nationality', 60)->nullable();
            $table->string('id_number', 40)->nullable();
            // Of the share capital, 0 - 100.
            $table->decimal('ownership_percent', 5, 2)->default(0);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        // Kept by number: case files are filed under a branch's number, so a
        // branch is made inactive rather than deleted.
        Schema::create('firm_branches', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('branch_number')->unique();
            $table->string('name', 120);
            $table->string('name_ar', 120)->nullable();
            $table->string('manager', 160)->nullable();
            $table->string('location', 160)->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('email', 160)->nullable();
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('firm_documents', function (Blueprint $table) {
            $table->id();
            // The Documents step's card: logo, moa, cr, moj, chamber, tax, vat, other.
            $table->string('type', 20);
            $table->string('file_name', 255);
            $table->string('file_path', 255);
            $table->unsignedBigInteger('file_size')->default(0);
            $table->string('mime_type', 120)->nullable();
            $table->timestamp('uploaded_at')->nullable();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('firm_documents');
        Schema::dropIfExists('firm_branches');
        Schema::dropIfExists('firm_partners');
        Schema::dropIfExists('firm_profiles');
    }
};
