<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Part V 19.2: a salary paid in cash or by cheque carries the reason, a
 * supporting document and who approved it. Changing the method takes the
 * approval away again.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->text('salary_method_reason')->nullable()->after('salary_payment_method');
            $table->string('salary_method_document')->nullable()->after('salary_method_reason');
            $table->string('salary_method_document_name')->nullable()->after('salary_method_document');
            $table->foreignId('salary_method_approved_by')->nullable()->after('salary_method_document_name')->constrained('users')->nullOnDelete();
            $table->timestamp('salary_method_approved_at')->nullable()->after('salary_method_approved_by');
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->dropConstrainedForeignId('salary_method_approved_by');
            $table->dropColumn(['salary_method_reason', 'salary_method_document', 'salary_method_document_name', 'salary_method_approved_at']);
        });
    }
};
