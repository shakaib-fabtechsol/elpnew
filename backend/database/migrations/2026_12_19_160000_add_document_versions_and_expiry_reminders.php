<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part II 9: document management standardized across the profiles.
 *
 * A replaced paper is kept, as an older version: `replaced_by_id` points at
 * the copy that took its place, so the current one is simply the one that
 * nothing has replaced. And the firm says how many days before a paper's
 * expiry it counts as Expiring Soon and is brought up in the bell.
 */
return new class extends Migration
{
    private const TABLES = ['client_documents', 'supplier_documents', 'firm_documents'];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->unsignedBigInteger('replaced_by_id')->nullable()->index();
            });
        }

        Schema::table('firm_profiles', function (Blueprint $table) {
            $table->unsignedSmallInteger('expiry_reminder_days')->default(30);
        });
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropIndex(['replaced_by_id']);
                $table->dropColumn('replaced_by_id');
            });
        }

        Schema::table('firm_profiles', function (Blueprint $table) {
            $table->dropColumn('expiry_reminder_days');
        });
    }
};
