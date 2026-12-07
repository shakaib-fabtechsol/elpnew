<?php

namespace Database\Seeders;

use App\Models\BankReconciliationEvent;
use App\Models\BankStatement;
use App\Models\BankTransfer;
use App\Models\FirmBankAccount;
use App\Models\OtherReceipt;
use App\Services\Banking\BookEntries;
use App\Services\Banking\Reconciler;
use App\Support\Numbering;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/**
 * Test data for Banking: a few transfers between the firm's accounts, a few
 * other receipts, and last month's statement for the first account, imported
 * and matched - most lines matched, and one of each exception (an amount
 * mismatch, a possible match, a bank charge missing in SADEED, an
 * unidentified credit, and a SADEED record not on the statement).
 *
 * Dates count back from today. Runs only once: it adds nothing where any
 * transfer or statement is already on file.
 *
 *   php artisan db:seed --class=BankingSeeder
 */
class BankingSeeder extends Seeder
{
    public function run(): void
    {
        if (BankTransfer::exists() || BankStatement::exists() || OtherReceipt::exists()) {
            return;
        }
        $accounts = FirmBankAccount::where('active', true)->orderBy('id')->get();
        if ($accounts->count() < 2) {
            return;
        }
        [$main, $second] = [$accounts[0], $accounts[1]];
        $third = $accounts[2] ?? $second;

        $today = CarbonImmutable::today();
        $last = $today->subMonthNoOverflow()->startOfMonth();
        Numbering::atLeast('TRF', 11088);
        Numbering::atLeast('OR', 10037);

        foreach ([
            [$last->addDays(9), $second, $main, 1500, 'NBO-TRX-11089'],
            [$today->startOfMonth(), $second, $third, 1000, null],
            [$today->subDays(min(2, $today->day - 1)), $main, $second, 650, 'BM-TRX-20931'],
        ] as [$date, $from, $to, $amount, $reference]) {
            BankTransfer::create([
                'transfer_no' => Numbering::code('TRF', 5), 'transfer_date' => $date->format('Y-m-d'), 'from_account_id' => $from->id,
                'to_account_id' => $to->id, 'amount' => $amount, 'reference' => $reference,
            ]);
        }

        foreach ([
            [$last->addDays(3), 'Insurance Refund', $main, 150, 'INS-7781'],
            [$last->addDays(17), 'Bank Interest', $main, 42.5, null],
            [$today->startOfMonth(), 'Refund from Supplier', $second, 250, 'SUP-RF-0412'],
            [$today->subDays(min(1, $today->day - 1)), 'Bank Interest', $second, 38.75, null],
        ] as [$date, $description, $account, $amount, $reference]) {
            OtherReceipt::create([
                'receipt_no' => Numbering::code('OR', 5), 'receipt_date' => $date->format('Y-m-d'), 'description' => $description,
                'account_id' => $account->id, 'amount' => $amount, 'reference' => $reference,
            ]);
        }

        $this->statement($main, $last, $last->endOfMonth()->startOfDay());
    }

    /** Last month's statement for one account, written from SADEED's own records with a few differences. */
    private function statement(FirmBankAccount $account, CarbonImmutable $from, CarbonImmutable $to): void
    {
        $book = new BookEntries;
        $entries = $book->forAccount($account->id, $from->format('Y-m-d'), $to->format('Y-m-d'));
        $opening = $book->balance($account, $from->subDay()->format('Y-m-d'));

        $lines = [];
        foreach ($entries->values() as $i => $entry) {
            $date = CarbonImmutable::parse($entry['date']);
            $lines[] = match (true) {
                // Left off the statement: "Not found in bank statement".
                $i === 1 && $entries->count() > 3 => null,
                // The bank took a different amount: "Amount Mismatch".
                $i === 2 && $entry['amount'] < 0 => [$date, $entry['title'], $entry['reference'], round($entry['amount'] - 25, 3)],
                // No reference, a day or two later: "Possible Match".
                $i === 3 => [$date->addDays(2)->min($to), 'Transfer / payment', null, $entry['amount']],
                default => [$date, $entry['title'], $entry['reference'], $entry['amount']],
            };
        }
        $lines = array_values(array_filter($lines));
        $lines[] = [$to->subDays(2), 'Bank Charges', 'CHG-1120', -15.0];
        $lines[] = [$to->subDays(10), 'Credit - Unknown Transaction', '987654321', 300.0];
        usort($lines, fn ($a, $b) => $a[0] <=> $b[0]);

        $running = $opening;
        $csv = "Date,Description,Reference,Debit,Credit,Balance\n";
        $csv .= $from->format('d/m/Y').',Opening Balance,,,,'.number_format($opening, 3, '.', '')."\n";
        foreach ($lines as &$line) {
            $running = round($running + $line[3], 3);
            $line[4] = $running;
            $csv .= implode(',', [
                $line[0]->format('d/m/Y'), '"'.str_replace('"', "'", $line[1]).'"', $line[2],
                $line[3] < 0 ? number_format(-$line[3], 3, '.', '') : '', $line[3] > 0 ? number_format($line[3], 3, '.', '') : '',
                number_format($running, 3, '.', ''),
            ])."\n";
        }
        unset($line);

        $name = BookEntries::initials($account->bank_name).' – '.$from->format('M Y').'.csv';
        $path = 'banking/statements/seed-'.$account->id.'-'.$from->format('Y-m').'.csv';
        Storage::disk('local')->put($path, $csv);

        $statement = BankStatement::create([
            'account_id' => $account->id, 'period_from' => $from->format('Y-m-d'), 'period_to' => $to->format('Y-m-d'),
            'opening_balance' => $opening, 'closing_balance' => $running, 'status' => 'Processing',
            'extraction_method' => 'csv', 'file_path' => $path, 'file_name' => $name, 'file_size' => strlen($csv),
        ]);
        foreach ($lines as [$date, $description, $reference, $amount, $balance]) {
            $statement->lines()->create([
                'line_date' => $date->format('Y-m-d'), 'description' => $description, 'reference' => $reference,
                'amount' => $amount, 'balance' => $balance, 'match_status' => 'unidentified',
            ]);
        }
        BankReconciliationEvent::create(['statement_id' => $statement->id, 'action' => 'imported', 'note' => count($lines).' transactions extracted from '.$name.' (csv).']);
        (new Reconciler($book))->matchStatement($statement);
        $statement->update(['status' => 'Processed']);
    }
}
