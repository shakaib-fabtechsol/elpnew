<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Profile changes never rewrite history (Part II 8).
 *
 *  - profile_changes: every change to an employee, client, business partner
 *    or the firm's profile - which field, from what, to what, by whom, when.
 *    Written once, never changed.
 *  - client_invoices: the client's name as the invoice was raised, the firm
 *    account its payment went into, and the payment terms its due date was
 *    counted from once it was settled - so a renamed client, a changed bank
 *    account or new payment terms leave issued invoices as they were.
 *  - salary_payments and the paid requests: who was paid and into which of
 *    their bank accounts (paid_to), as it stood when the money went out.
 *
 * Existing records are filled in from the profiles as they are now.
 */
return new class extends Migration
{
    /** The requests paid to an employee's own bank account. */
    private const PAID_TABLES = ['salary_advances', 'loans', 'entitlement_requests', 'assistance_requests', 'bonuses', 'commissions'];

    public function up(): void
    {
        Schema::create('profile_changes', function (Blueprint $table) {
            $table->id();
            $table->string('subject_type', 40);
            $table->unsignedBigInteger('subject_id');
            $table->string('field', 60);
            $table->text('old_value')->nullable();
            $table->text('new_value')->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('by_name')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['subject_type', 'subject_id']);
        });

        Schema::table('client_invoices', function (Blueprint $table) {
            $table->string('client_name', 200)->nullable()->after('client_id');
            $table->foreignId('paid_into_account_id')->nullable()->after('paid_amount')->constrained('firm_bank_accounts')->nullOnDelete();
            $table->unsignedSmallInteger('settled_terms_days')->nullable()->after('due_date');
        });

        foreach (['salary_payments', ...self::PAID_TABLES] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->json('paid_to')->nullable();
            });
        }

        $this->backfill();
    }

    private function backfill(): void
    {
        $clients = DB::table('clients')->get(['id', 'name_en', 'name_ar', 'firm_bank_account_id', 'payment_terms_days'])->keyBy('id');
        foreach (DB::table('client_invoices')->get() as $invoice) {
            $client = $clients[$invoice->client_id] ?? null;
            if (! $client) {
                continue;
            }
            $settled = $invoice->cancelled_at !== null || (float) $invoice->paid_amount >= (float) $invoice->amount;
            DB::table('client_invoices')->where('id', $invoice->id)->update([
                'client_name' => $client->name_en ?: $client->name_ar,
                'paid_into_account_id' => (float) $invoice->paid_amount > 0 ? $client->firm_bank_account_id : null,
                'settled_terms_days' => $settled ? $client->payment_terms_days : null,
            ]);
        }

        $employees = DB::table('employees')->get(['id', 'emp_no', 'name', 'department', 'position', 'occupation', 'bank_name', 'account_number'])->keyBy('id');
        $paidTo = fn ($employee) => json_encode([
            'name' => $employee->name, 'empNo' => $employee->emp_no, 'department' => $employee->department,
            'position' => $employee->position ?: $employee->occupation,
            'bankName' => $employee->bank_name, 'accountNumber' => $employee->account_number,
        ]);
        foreach (['salary_payments' => 'Transferred', ...array_fill_keys(self::PAID_TABLES, 'Paid')] as $name => $status) {
            foreach (DB::table($name)->where('status', $status)->get(['id', 'employee_id']) as $row) {
                if ($employee = $employees[$row->employee_id] ?? null) {
                    DB::table($name)->where('id', $row->id)->update(['paid_to' => $paidTo($employee)]);
                }
            }
        }
    }

    public function down(): void
    {
        foreach (['salary_payments', ...self::PAID_TABLES] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('paid_to'));
        }
        Schema::table('client_invoices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('paid_into_account_id');
            $table->dropColumn(['client_name', 'settled_terms_days']);
        });
        Schema::dropIfExists('profile_changes');
    }
};
