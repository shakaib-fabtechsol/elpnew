<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    /**
     * The salary an advance came back out of. An advance is deducted from one
     * month's pay; once that month's salary has taken it, the two are linked,
     * so it is deducted exactly once and the salary shows which advance it
     * held back.
     */
    public function up(): void
    {
        Schema::table('salary_advances', function (Blueprint $table) {
            $table->foreignId('salary_payment_id')->nullable()->after('deduct_year')->constrained()->nullOnDelete();
        });

        // Salaries already prepared with an advance in them: link the granted
        // advances of that month to them.
        $payments = DB::table('salary_payments')->where('advance_deducted', '>', 0)->where('status', '!=', 'Rejected')->get();
        foreach ($payments as $payment) {
            DB::table('salary_advances')
                ->where('employee_id', $payment->employee_id)
                ->whereIn('status', ['Approved', 'Paid'])
                ->where('deduct_year', $payment->year)
                ->where('deduct_month', self::MONTHS[$payment->month - 1])
                ->whereNull('salary_payment_id')
                ->update(['salary_payment_id' => $payment->id]);
        }
    }

    public function down(): void
    {
        Schema::table('salary_advances', function (Blueprint $table) {
            $table->dropConstrainedForeignId('salary_payment_id');
        });
    }
};
