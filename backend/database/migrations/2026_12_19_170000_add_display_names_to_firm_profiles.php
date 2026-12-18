<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Firm Branding (Part II 11): the name the firm's workspace shows in its
 * header, in English and Arabic. It may differ from the registered legal
 * name (name_en / name_ar), which stays on the firm's papers; when it is
 * empty the legal name is shown instead.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('firm_profiles', function (Blueprint $table) {
            $table->string('display_name_en', 160)->nullable()->after('name_ar');
            $table->string('display_name_ar', 160)->nullable()->after('display_name_en');
        });
    }

    public function down(): void
    {
        Schema::table('firm_profiles', function (Blueprint $table) {
            $table->dropColumn(['display_name_en', 'display_name_ar']);
        });
    }
};
