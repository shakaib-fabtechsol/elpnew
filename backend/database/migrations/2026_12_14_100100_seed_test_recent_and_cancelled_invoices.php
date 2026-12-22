<?php

use App\Enums\Role;
use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Test invoices for the Invoices page's cards: for every client that has
     * the earlier test set, one raised this month (within its payment
     * period), one part paid a week ago, and one cancelled - so each card has
     * something to show. Runs once; a fresh database has no clients.
     */
    public function up(): void
    {
        if (! config('app.demo_data')) {
            return; // Sample data only where demo data is on (config/app.php).
        }
        $today = CarbonImmutable::today();
        $admin = User::query()->where('role', Role::Admin->value)->with('employee')->first();
        // After the highest number already given, so none is handed out twice.
        $next = ClientInvoice::query()->pluck('invoice_no')
            ->map(fn ($no) => (int) preg_replace('/\D/', '', (string) $no))
            ->max() + 1;

        DB::transaction(fn () => Client::query()->whereHas('invoices')->orderBy('id')->each(function (Client $client) use ($today, $admin, &$next) {
            $base = ['client_id' => $client->id, 'stage' => 'Primary', 'opponent' => 'Oman Equipment LLC'];
            $make = function (array $row) use ($base, $client, &$next) {
                ClientInvoice::query()->create($base + $row + [
                    'invoice_no' => 'INV-'.$next,
                    'file_no' => 'M-'.(5900 + $client->id * 10 + $next % 10),
                    'reason' => $row['description'],
                    'due_date' => CarbonImmutable::parse($row['invoice_date'])->addDays(30),
                ]);
                $next++;
            };

            $make(['description' => 'Legal Consultation Fees', 'invoice_date' => $today->subDays(9), 'amount' => 900, 'paid_amount' => 0]);
            $make(['description' => 'Case Representation', 'invoice_date' => $today->subDays(16), 'amount' => 1400, 'paid_amount' => 700]);
            $make([
                'description' => 'Litigation Fees',
                'invoice_date' => $today->subDays(40),
                'amount' => 650,
                'paid_amount' => 0,
                'cancelled_at' => $today->subDays(38),
                'cancelled_by' => $admin?->name ?? 'Management',
                'cancelled_by_role' => $admin?->employee?->position ?: 'Administrator',
                'cancellation_reason' => 'Duplicate Invoice',
            ]);
        }));
    }

    public function down(): void
    {
        // Test data: kept, or dropped with its table.
    }
};
