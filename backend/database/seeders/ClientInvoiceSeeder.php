<?php

namespace Database\Seeders;

use App\Models\Client;
use App\Models\ClientInvoice;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;

/**
 * Test invoices for the Client Invoices window: for every client that has
 * none, a set spread over the ageing bands (over a year, 9, 6, 3 and 1
 * month), one part-paid and a few settled. Dates count back from today, so
 * the bands stay filled whenever it runs.
 *
 *   php artisan db:seed --class=ClientInvoiceSeeder
 */
class ClientInvoiceSeeder extends Seeder
{
    /** [months ago, description, stage, opponent, amount, paid] */
    private const SET = [
        [14, 'Legal Consultation Fees', 'Primary', 'Oman Equipment LLC', 1200, 0],
        [10, 'Contract Drafting', 'Appeal', 'Gulf Construction LLC', 850, 0],
        [7, 'Case Representation', 'Supreme', 'Al Noor Trading LLC', 2500, 1850],
        [4, 'Advising Services', 'Execution', 'Sahara Logistics LLC', 500, 0],
        [2, 'Litigation Fees', 'Primary', 'Muscat Steel LLC', 1000, 0],
        [12, 'Court Filing Fees', 'Pre-Litigation', 'Oman Equipment LLC', 600, 600],
        [8, 'Case Representation', 'Primary', 'Gulf Construction LLC', 1500, 1500],
        [5, 'Legal Memorandum', 'Appeal', 'Al Noor Trading LLC', 750, 750],
    ];

    public function run(): void
    {
        $today = CarbonImmutable::today();
        $next = (int) ClientInvoice::query()->count() + 1049;

        Client::query()->whereDoesntHave('invoices')->orderBy('id')->each(function (Client $client) use ($today, &$next) {
            foreach (self::SET as $i => [$months, $description, $stage, $opponent, $amount, $paid]) {
                $date = $today->subMonths($months)->subDays(3 + $i);
                ClientInvoice::query()->create([
                    'client_id' => $client->id,
                    'invoice_no' => 'INV-'.$next++,
                    'description' => $description,
                    'file_no' => 'M-'.(4900 + $client->id * 10 + $i),
                    'opponent' => $opponent,
                    'stage' => $stage,
                    'reason' => $description,
                    'invoice_date' => $date,
                    'due_date' => $date->addDays(30),
                    'amount' => $amount,
                    'paid_amount' => $paid,
                ]);
            }
        });
    }
}
