<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Client Contracts (the client's window, December 2026): a contract is either
 * general or tied to one case file, may name that file and the party, keeps
 * the copy it was signed on, and is closed with its case.
 *
 * Contracts already on record are general ones; each takes the client's
 * latest filed "Contract" paper as its copy, where there is one.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('client_contracts', function (Blueprint $table) {
            // General | Case-Specific
            $table->string('kind', 20)->default('General')->after('client_id');
            $table->string('file_no', 40)->nullable()->after('kind');
            $table->string('party', 200)->nullable()->after('file_no');
            // Set when the linked case is closed: the contract is kept for the record.
            $table->date('case_closed_at')->nullable()->after('expiry_date');
            $table->foreignId('document_id')->nullable()->after('payment_terms')->constrained('client_documents')->nullOnDelete();
        });

        foreach (DB::table('client_contracts')->whereNull('document_id')->get(['id', 'client_id']) as $contract) {
            $paper = DB::table('client_documents')
                ->where('client_id', $contract->client_id)
                ->where('type', 'Contract')
                ->orderByDesc('uploaded_at')->orderByDesc('id')
                ->value('id');
            if ($paper) {
                DB::table('client_contracts')->where('id', $contract->id)->update(['document_id' => $paper]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('client_contracts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('document_id');
            $table->dropColumn(['kind', 'file_no', 'party', 'case_closed_at']);
        });
    }
};
