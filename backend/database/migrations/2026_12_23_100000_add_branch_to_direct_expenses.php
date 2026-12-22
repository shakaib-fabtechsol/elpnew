<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The branch a direct expense was spent for (client decision D-3, 19 Dec):
     * expenses are branch-linked and shown in one table that can be narrowed
     * to a branch. Kept by name, as a payment request keeps its branch.
     * Expenses recorded before this have none.
     */
    public function up(): void
    {
        Schema::table('direct_expenses', function (Blueprint $table) {
            $table->string('branch', 60)->nullable()->after('link_id')->index();
        });
    }

    public function down(): void
    {
        Schema::table('direct_expenses', function (Blueprint $table) {
            $table->dropIndex(['branch']);
            $table->dropColumn('branch');
        });
    }
};
