<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Direct expenses: money already spent, recorded on Add Expense without a
     * payment request behind it (Finance > Accounting Records > Expense
     * Reports). Classified on the expense taxonomy, optionally tied to the
     * record it belongs to, with the receipt and who recorded it. Kept in the
     * browser until now.
     */
    public function up(): void
    {
        Schema::create('direct_expenses', function (Blueprint $table) {
            $table->id();
            $table->string('expense_no', 30)->unique();
            $table->string('type_key', 40)->index();
            // Category -> Subcategory -> Item, as far as the type goes.
            $table->json('path');
            $table->string('link_kind', 20)->nullable();
            $table->unsignedBigInteger('link_id')->nullable();
            $table->date('spent_on')->index();
            $table->decimal('amount', 14, 3);
            $table->text('description')->nullable();
            $table->string('receipt_path')->nullable();
            $table->string('receipt_name')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('created_by_name')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('direct_expenses');
    }
};
