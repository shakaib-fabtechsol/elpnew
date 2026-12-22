<?php

namespace App\Services\Banking;

use App\Models\BankExpense;
use App\Models\BankTransfer;
use App\Models\ClientInvoice;
use App\Models\FirmBankAccount;
use App\Models\OtherReceipt;
use App\Models\SalaryPayment;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * SADEED's own record of money through the firm's bank accounts - the book
 * side of every bank balance and of reconciliation.
 *
 * Nothing here is stored: each entry is read from the record it comes from
 * (a paid request, a transferred salary, a client's paid invoice, a transfer
 * between accounts, another receipt, a bank expense added from a statement), so a balance can never disagree with
 * the records behind it.
 *
 * One entry:
 *   key        "transfer-out:12" - unique, and what a statement line is matched to
 *   accountId  the firm account the money went through
 *   date       Y-m-d
 *   amount     signed: in positive, out negative
 *   reference  the payment or document reference
 *   title      what it was ("Client Payment – Legal Fees")
 *   details    short facts under the title ["INV-4587", "File: M5658", "Client: …"]
 *   kind       the SADEED record it came from ("Invoice Payment", "Expense", …)
 *   flow       income | expense | recoverable | transfer
 *   recordPath where the record is opened in the app
 */
class BookEntries
{
    /** Request tables paid from a firm account: table => [kind, flow, amount column, number column]. */
    private const PAID_REQUESTS = [
        'salary_advances' => ['Salary Advance', 'recoverable', 'amount', 'request_no'],
        'loans' => ['Employee Loan', 'recoverable', 'loan_amount', 'request_no'],
        'entitlement_requests' => ['Entitlement', 'expense', 'amount', 'request_no'],
        'assistance_requests' => ['Financial Assistance', 'expense', 'amount', 'request_no'],
        'bonuses' => ['Bonus', 'expense', 'amount', 'request_no'],
        'commissions' => ['Commission', 'expense', 'amount', 'commission_no'],
    ];

    /** @var Collection<int, FirmBankAccount>|null */
    private ?Collection $accounts = null;

    private ?Collection $all = null;

    /** Every entry, for every account. @return Collection<int, array> */
    public function all(): Collection
    {
        return $this->all ??= collect()
            ->merge($this->transfers())
            ->merge($this->receipts())
            ->merge($this->bankExpenses())
            ->merge($this->invoicePayments())
            ->merge($this->salaries())
            ->merge($this->paidRequests())
            ->filter(fn ($entry) => $entry['accountId'] && $entry['date'])
            ->sortBy([['date', 'asc'], ['key', 'asc']])
            ->values();
    }

    /** One account's entries, optionally within dates (inclusive). */
    public function forAccount(int $accountId, ?string $from = null, ?string $to = null): Collection
    {
        return $this->all()
            ->where('accountId', $accountId)
            ->filter(fn ($e) => (! $from || $e['date'] >= $from) && (! $to || $e['date'] <= $to))
            ->values();
    }

    public function find(string $key): ?array
    {
        return $this->all()->firstWhere('key', $key);
    }

    /** The book balance: the opening balance and everything recorded since, up to a date. */
    public function balance(FirmBankAccount $account, ?string $asOf = null): float
    {
        $moved = $this->forAccount($account->id, null, $asOf)->sum('amount');

        return round((float) $account->opening_balance + $moved, 3);
    }

    /** The firm's accounts, once. */
    public function accounts(): Collection
    {
        return $this->accounts ??= FirmBankAccount::orderBy('id')->get();
    }

    /**
     * Client money held, rather than the firm's own: an account named or
     * typed as holding client funds (a client or trust account).
     */
    public static function holdsClientFunds(FirmBankAccount $account): bool
    {
        return (bool) preg_match('/client|trust/i', $account->account_name.' '.$account->account_type);
    }

    /**
     * The firm account a payment names. Payment forms write it as
     * "Bank Muscat — •••• 6789", older records as "NBO (5678)": the last
     * four digits decide, then the bank's name or its initials.
     */
    public function resolveAccount(?string $label): ?int
    {
        $label = trim((string) $label);
        if ($label === '') {
            return null;
        }
        $accounts = $this->accounts();
        if (preg_match_all('/\d{4,}/', $label, $m)) {
            $digits = substr(end($m[0]), -4);
            $hits = $accounts->filter(fn ($a) => str_ends_with(preg_replace('/\D/', '', $a->account_number), $digits));
            if ($hits->count() === 1) {
                return $hits->first()->id;
            }
        }
        $text = mb_strtolower($label);
        foreach ($accounts as $account) {
            $name = mb_strtolower($account->bank_name);
            $initials = self::initials($account->bank_name);
            $first = strtok($name, ' ');
            if (str_contains($text, $name) || preg_match('/\b'.preg_quote(mb_strtolower($initials), '/').'\b/', $text)
                || ($first && strlen($first) > 3 && str_starts_with($text, $first))) {
                return $account->id;
            }
        }

        return null;
    }

    /** "National Bank of Oman" -> "NBO". */
    public static function initials(string $name): string
    {
        $words = array_filter(explode(' ', $name), fn ($w) => $w !== '' && ! in_array(strtolower($w), ['of', 'the', 'and', 'for'], true));

        return strtoupper(implode('', array_map(fn ($w) => $w[0], $words)));
    }

    private function transfers(): Collection
    {
        $accounts = $this->accounts()->keyBy('id');
        $name = fn ($id) => ($a = $accounts->get($id)) ? $a->bank_name.' ('.self::initials($a->bank_name).' '.substr($a->account_number, -4).')' : 'another account';

        return BankTransfer::orderBy('id')->get()->flatMap(fn (BankTransfer $t) => [
            [
                'key' => 'transfer-out:'.$t->id, 'accountId' => $t->from_account_id, 'date' => $t->transfer_date->format('Y-m-d'),
                'amount' => -(float) $t->amount, 'reference' => $t->reference ?: $t->transfer_no,
                'title' => 'Transfer to '.$name($t->to_account_id), 'details' => array_values(array_filter([$t->transfer_no, $t->reference ? 'Ref: '.$t->reference : null, 'Internal Transfer'])),
                'kind' => 'Account Transfer', 'flow' => 'transfer', 'recordPath' => '/banking/transfers',
            ],
            [
                'key' => 'transfer-in:'.$t->id, 'accountId' => $t->to_account_id, 'date' => $t->transfer_date->format('Y-m-d'),
                'amount' => (float) $t->amount, 'reference' => $t->reference ?: $t->transfer_no,
                'title' => 'Transfer from '.$name($t->from_account_id), 'details' => array_values(array_filter([$t->transfer_no, $t->reference ? 'Ref: '.$t->reference : null, 'Internal Transfer'])),
                'kind' => 'Account Transfer', 'flow' => 'transfer', 'recordPath' => '/banking/transfers',
            ],
        ]);
    }

    private function receipts(): Collection
    {
        return OtherReceipt::orderBy('id')->get()->map(fn (OtherReceipt $r) => [
            'key' => 'receipt:'.$r->id, 'accountId' => $r->account_id, 'date' => $r->receipt_date->format('Y-m-d'),
            'amount' => (float) $r->amount, 'reference' => $r->reference ?: $r->receipt_no,
            'title' => $r->description, 'details' => array_values(array_filter([$r->receipt_no, $r->reference ? 'Ref: '.$r->reference : null])),
            'kind' => 'Other Receipt', 'flow' => 'income', 'recordPath' => '/banking/receipts',
        ]);
    }

    /** Bank charges and other payments added to SADEED from a bank statement line. */
    private function bankExpenses(): Collection
    {
        return BankExpense::orderBy('id')->get()->map(fn (BankExpense $x) => [
            'key' => 'bank-expense:'.$x->id, 'accountId' => $x->account_id, 'date' => $x->expense_date->format('Y-m-d'),
            'amount' => -(float) $x->amount, 'reference' => $x->reference ?: $x->expense_no,
            'title' => $x->description, 'details' => array_values(array_filter([$x->expense_no, $x->category, $x->reference ? 'Ref: '.$x->reference : null])),
            'kind' => 'Bank Expense', 'flow' => 'expense', 'recordPath' => '/banking/accounts/'.$x->account_id,
        ]);
    }

    /**
     * What clients have paid on their invoices, into the firm account set on
     * the client when the payment came in (kept on the invoice, so a later
     * change of the client's account does not move it - Part II 8). The invoice keeps no date of payment, so the payment is
     * dated at the invoice's due date (its issue date where it has none).
     */
    private function invoicePayments(): Collection
    {
        return ClientInvoice::with('client')->where('paid_amount', '>', 0)->orderBy('id')->get()
            ->map(fn (ClientInvoice $i) => [
                'key' => 'invoice:'.$i->id, 'accountId' => $i->paid_into_account_id ?? $i->client?->firm_bank_account_id,
                'date' => ($i->due_date ?? $i->invoice_date)?->format('Y-m-d'),
                'amount' => (float) $i->paid_amount, 'reference' => $i->invoice_no,
                'title' => 'Client Payment – '.$i->description,
                'details' => array_values(array_filter([$i->invoice_no, $i->file_no ? 'File: '.$i->file_no : null, ($name = $i->client_name ?: $i->client?->displayName()) ? 'Client: '.$name : null])),
                'kind' => 'Invoice Payment', 'flow' => 'income', 'recordPath' => $i->client ? '/clients/'.$i->client_id : null,
            ]);
    }

    /**
     * Salaries. Those paid together by a payroll (Part V 19) leave the bank as
     * one transfer, so they are one entry here - "Payroll – Oct 2026", every
     * salary of that payment in it - and match the single debit on the
     * statement. A salary paid on its own is an entry of its own.
     */
    private function salaries(): Collection
    {
        $paid = SalaryPayment::with('employee')->where('status', SalaryPayment::TRANSFERRED)->whereNotNull('payment_date')->orderBy('id')->get();
        $months = self::payrollMonths($paid->pluck('id')->all());
        [$batched, $alone] = $paid->partition(fn (SalaryPayment $s) => isset($months[$s->id]));

        $single = $alone->map(fn (SalaryPayment $s) => [
            'key' => 'salary:'.$s->id, 'accountId' => $this->resolveAccount($s->bank_account), 'date' => $s->payment_date->format('Y-m-d'),
            'amount' => -$s->net(), 'reference' => $s->payment_reference ?: $s->salary_no,
            'title' => 'Salary – '.date('M Y', mktime(0, 0, 0, $s->month, 1, $s->year)),
            'details' => array_values(array_filter([$s->salary_no, ($name = $s->paid_to['name'] ?? $s->employee?->name) ? 'Employee: '.$name : null])),
            'kind' => 'Salary', 'flow' => 'expense', 'recordPath' => '/finance/salaries', 'salaryIds' => [$s->id],
        ]);

        $grouped = $batched
            ->groupBy(fn (SalaryPayment $s) => self::batchKey($months[$s->id], $s))
            ->map(function (Collection $group, string $key) use ($months) {
                $first = $group->first();
                $month = $months[$first->id];

                return [
                    'key' => $key, 'accountId' => $this->resolveAccount($first->bank_account), 'date' => $first->payment_date->format('Y-m-d'),
                    'amount' => -round($group->sum(fn (SalaryPayment $s) => $s->net()), 3), 'reference' => $first->payment_reference,
                    'title' => 'Payroll – '.date('M Y', strtotime($month.'-01')),
                    'details' => array_values(array_filter([$group->count().' '.($group->count() === 1 ? 'salary' : 'salaries'), $first->payment_reference ? 'Ref: '.$first->payment_reference : null])),
                    'kind' => 'Payroll', 'flow' => 'expense', 'recordPath' => '/payroll?month='.$month, 'salaryIds' => $group->pluck('id')->values()->all(),
                ];
            })
            ->values();

        return $single->concat($grouped)->values();
    }

    /** salary payment id => the month of the payroll that paid it, for those paid by one. */
    private static function payrollMonths(array $salaryIds): array
    {
        return $salaryIds ? DB::table('payroll_lines')->join('payrolls', 'payrolls.id', '=', 'payroll_lines.payroll_id')
            ->whereIn('payroll_lines.salary_payment_id', $salaryIds)
            ->pluck('payrolls.month', 'payroll_lines.salary_payment_id')->all() : [];
    }

    /** One payroll payment: the month, the day, the account and the transfer reference. */
    private static function batchKey(string $month, SalaryPayment $s): string
    {
        return 'payroll:'.$month.':'.$s->payment_date->format('Y-m-d').':'.substr(md5($s->bank_account.'|'.$s->payment_reference), 0, 8);
    }

    /** The book entry a salary payment is part of, by its key. */
    public function keyForSalary(int $salaryId): ?string
    {
        return $this->all()->first(fn ($e) => in_array($salaryId, $e['salaryIds'] ?? [], true))['key'] ?? null;
    }

    private function paidRequests(): Collection
    {
        $names = DB::table('employees')->pluck('name', 'id');
        $entries = collect();
        foreach (self::PAID_REQUESTS as $table => [$kind, $flow, $amountColumn, $numberColumn]) {
            $rows = DB::table($table)->where('status', 'Paid')->whereNotNull('payment_date')->orderBy('id')->get();
            foreach ($rows as $row) {
                $amount = (float) ($row->approved_amount ?? $row->{$amountColumn} ?? 0);
                if ($amount <= 0) {
                    continue;
                }
                $entries->push([
                    'key' => $table.':'.$row->id, 'accountId' => $this->resolveAccount($row->bank_account),
                    'date' => substr((string) $row->payment_date, 0, 10), 'amount' => -$amount,
                    'reference' => $row->payment_reference ?: $row->{$numberColumn},
                    // Named as when it was paid (Part II 8).
                    'title' => $kind.' – '.(json_decode($row->paid_to ?? 'null', true)['name'] ?? $names[$row->employee_id] ?? 'Employee'),
                    'details' => array_values(array_filter([$row->{$numberColumn}, $row->payment_reference ? 'Ref: '.$row->payment_reference : null])),
                    'kind' => $kind, 'flow' => $flow, 'recordPath' => '/employees/'.$row->employee_id,
                ]);
            }
        }

        return $entries;
    }
}
