<?php

namespace Database\Seeders;

use App\Http\Controllers\Api\PaymentRequestController;
use App\Models\Client;
use App\Models\CourtFee;
use App\Models\DirectExpense;
use App\Models\FirmBankAccount;
use App\Models\PaymentRequest;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Numbering;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;

/**
 * Test data for Payment Requests, Court Fee Payments and direct expenses: a handful of
 * business partners' invoices at every stage of their route (with the
 * accountant, with the finance manager, returned, approved, paid, rejected)
 * and court payments on the firm's clients' cases - court fees and
 * litigation expenses, pending, approved and rejected - and a few expenses
 * recorded directly on Add Expense (money already spent, no route).
 *
 * Dates count back from today. Each half runs only once and only where what
 * it refers to is on file: payment requests need the business partners and
 * the users, court payments need clients, direct expenses the users.
 *
 *   php artisan db:seed --class=ExpenseRequestSeeder
 */
class ExpenseRequestSeeder extends Seeder
{
    private CarbonImmutable $today;

    public function run(): void
    {
        $users = $this->users();
        if (! $users) {
            return;
        }

        if (! PaymentRequest::exists()) {
            $this->paymentRequests($users);
        }
        if (! CourtFee::exists() && Client::exists()) {
            $this->courtFees($users);
        }
        if (! DirectExpense::exists()) {
            $this->directExpenses($users);
        }
    }

    /** Only the direct expenses (the one-time migration that adds them on live). */
    public function runDirectExpenses(): void
    {
        $users = $this->users();
        if ($users && ! DirectExpense::exists()) {
            $this->directExpenses($users);
        }
    }

    /** @return array<string, User>|null  the demo users, or null when any is missing */
    private function users(): ?array
    {
        $this->today = CarbonImmutable::today();
        $users = [
            'admin' => User::where('email', 'admin@sadeed.om')->first(),
            'accounts' => User::where('email', 'accounts@sadeed.om')->first(),
            'aisha' => User::where('email', 'aisha@sadeed.om')->first(),
            'ahmed' => User::where('email', 'ahmed@sadeed.om')->first(),
        ];

        return in_array(null, $users, true) ? null : $users;
    }

    /** @param  array<string, User>  $u */
    private function directExpenses(array $u): void
    {
        // [type, path, description, amount, days ago, recorded by]
        $expenses = [
            ['office', ['Food & Hospitality', 'Meeting & Visitor Hospitality'], 'Coffee and dates for the client meeting room', 18.5, 2, 'accounts'],
            ['office', ['Postage & Courier', 'Delivery Services'], 'Courier of signed contracts to Sohar', 6.75, 5, 'accounts'],
            ['admin-financial', ['Licenses & Renewals', 'Commercial Registration Renewal'], 'Commercial registration renewal fee', 120, 11, 'admin'],
            ['marketing', ['Business Development', 'Client Meetings'], 'Business lunch with a prospective client', 34.25, 16, 'admin'],
            ['other', ['Miscellaneous Expenses', 'Miscellaneous Expense'], 'Parking fines settled for the firm car', 15, 22, 'accounts'],
        ];

        foreach ($expenses as $i => [$type, $path, $description, $amount, $ago, $by]) {
            $spentOn = $this->today->subDays($ago);
            DirectExpense::create([
                'expense_no' => Numbering::yearly('EXP', 5, (int) $spentOn->format('Y')),
                'type_key' => $type,
                'path' => $path,
                'spent_on' => $spentOn->toDateString(),
                'amount' => $amount,
                'description' => $description,
                'created_by' => $u[$by]->id,
                'created_by_name' => $u[$by]->name,
                'created_at' => $spentOn->setTime(12 + $i, 10),
                'updated_at' => $spentOn->setTime(12 + $i, 10),
            ]);
        }
    }

    /** @param  array<string, User>  $u */
    private function paymentRequests(array $u): void
    {
        $account = FirmBankAccount::where('active', true)->orderBy('id')->first();

        // [partner, invoice no, days ago, raised by, lines, route]
        // route: list of [step, by, days ago, reason/transfer]
        $requests = [
            ['Omantel', 'OT-INV-558210', 6, 'aisha', [['office', ['Internet & Telecommunications', 'Internet'], 'Office fibre internet - monthly', 180, 9]], []],
            ['Muscat Stationery Est.', 'MSE-2291', 9, 'ahmed', [
                ['office', ['Stationery & Printing', 'Printing Paper'], 'A4 paper, 40 reams', 96, 4.8],
                ['office', ['Stationery & Printing', 'Printer Ink & Toner'], 'Toner for the Muscat office printers', 148.5, 7.425],
            ], [['approve', 'accounts', 7]]],
            ['Al Maha Properties', 'AMP-R-1207', 4, 'admin', [['office', ['Rent', 'Office Annex'], 'Office annex rent - this month', 650, 0]], []],
            ['Gulf Cleaning Services', 'GCS-0942', 12, 'aisha', [['office', ['Cleaning', 'Cleaning Services'], 'Monthly office cleaning', 220, 11]], [
                ['return', 'accounts', 10, 'The invoice is addressed to the Sohar branch; attach the Muscat invoice.'],
            ]],
            ['Oman Electricity Distribution', 'OED-77120456', 15, 'ahmed', [['office', ['Utilities & Services', 'Electricity'], 'Electricity - Muscat office', 312.75, 15.638]], [
                ['approve', 'accounts', 13], ['approve', 'admin', 11],
            ]],
            ['Ooredoo', 'OOR-3381902', 25, 'aisha', [['office', ['Internet & Telecommunications', 'Mobile Phones'], 'Staff mobile lines', 140, 7]], [
                ['approve', 'accounts', 23], ['pay', 'admin', 20, 'TRX-2026-88213'],
            ]],
            ['Bank Muscat', 'BM-CHG-0412', 30, 'ahmed', [['admin-financial', ['Bank Charges', 'Bank Transfer Fees'], 'Charges for salary transfers', 42, 0]], [
                ['reject', 'accounts', 28, 'Bank charges are recorded from the bank statement, not raised as a request.'],
            ]],
        ];

        foreach ($requests as [$partner, $invoiceNo, $daysAgo, $by, $lines, $route]) {
            $supplier = Supplier::where('name', $partner)->first();
            if (! $supplier) {
                continue;
            }
            $raisedOn = $this->today->subDays($daysAgo);
            $creatorRole = $u[$by]->role->value === 'admin' ? 'admin' : 'employee';
            $year = (int) $raisedOn->format('Y');

            $one = PaymentRequest::create([
                'reference' => Numbering::yearly('GIN', 3, $year),
                'request_no' => PaymentRequestController::requestNo($year),
                'invoice_date' => $raisedOn->subDays(2)->toDateString(),
                'invoice_number' => $invoiceNo,
                'supplier_id' => $supplier->id,
                'supplier_name' => $supplier->name,
                'creator_role' => $creatorRole,
                'status' => PaymentRequest::firstReviewFor($creatorRole),
                'created_by' => $u[$by]->id,
                'created_by_name' => $u[$by]->name,
                'created_at' => $raisedOn->setTime(9, 30),
                'updated_at' => $raisedOn->setTime(9, 30),
            ]);
            foreach ($lines as $position => [$type, $path, $description, $net, $vat]) {
                $one->lines()->create([
                    'position' => $position, 'type_key' => $type, 'path' => $path,
                    'description' => $description, 'amount_before_tax' => $net, 'tax_amount' => $vat,
                ]);
            }
            $this->event($one, $u[$by], $raisedOn, $creatorRole === 'admin' ? 'Submitted by Admin - accountant step skipped' : 'Submitted', null, $one->status);

            foreach ($route as $step) {
                [$kind, $who, $ago] = $step;
                $on = $this->today->subDays($ago);
                $from = $one->status;
                $one->load('lines', 'payments');
                [$status, $action, $reason] = match ($kind) {
                    'approve' => $from === 'accountant' ? ['finance', 'Approved by Accountant', null] : ['approved', 'Approved for Payment', null],
                    'return' => ['returned', 'Returned for Correction', $step[3]],
                    'reject' => ['rejected', 'Rejected', $step[3]],
                    'pay' => ['paid', 'Approved for Payment - payment processed', 'Transaction '.$step[3]],
                };
                if ($kind === 'pay') {
                    $one->payments()->create([
                        'paid_on' => $on->toDateString(), 'amount' => $one->total(), 'method' => 'Bank Transfer',
                        'reference' => $step[3], 'account_id' => $account?->id,
                        'from_account' => $account ? $account->bank_name.' - '.$account->account_number : null,
                        'recorded_by' => $u[$who]->id,
                    ]);
                }
                $one->update(['status' => $status, 'request_no' => $status === 'paid' ? null : $one->request_no]);
                $this->event($one, $u[$who], $on, $action, $from, $status, $reason);
            }
        }
    }

    private function event(PaymentRequest $one, User $user, CarbonImmutable $on, string $action, ?string $from, string $to, ?string $reason = null): void
    {
        $one->events()->create([
            'happened_on' => $on->toDateString(), 'action' => $action, 'reason' => $reason,
            'from_status' => $from, 'to_status' => $to, 'user_id' => $user->id, 'by_name' => $user->name,
            'created_at' => $on->setTime(10, 15),
        ]);
    }

    /** @param  array<string, User>  $u */
    private function courtFees(array $u): void
    {
        $clients = Client::orderBy('id')->get();
        $banks = FirmBankAccount::where('active', true)->orderBy('id')->get();
        $bank = fn (int $i) => $banks->isEmpty() ? [null, null] : [$banks[$i % $banks->count()]->bank_name, $banks[$i % $banks->count()]->account_number];

        // [case no, court, level, location, type, subcategory, amount, opponent, branch, days ago, by, status]
        $fees = [
            ['125/2026', 'Muscat Primary Court', 'First Instance', 'Muscat', 'Lawsuit Filing Fees', 'Commercial Case', 150, 'Al Noor Trading LLC', 'Muscat', 3, 'aisha', 'Pending'],
            ['125/2026', 'Muscat Primary Court', 'First Instance', 'Muscat', 'Expert Fees', 'Commercial Case', 400, 'Al Noor Trading LLC', 'Muscat', 18, 'aisha', 'Approved'],
            ['88/2026', 'Muscat Court of Appeal', 'Appeal', 'Muscat', 'Translation Expenses', 'Labour Case', 75.5, 'Gulf Contracting Co.', 'Muscat', 9, 'ahmed', 'Pending'],
            ['88/2026', 'Muscat Court of Appeal', 'Appeal', 'Muscat', 'Judicial Announcements', 'Labour Case', 30, 'Gulf Contracting Co.', 'Muscat', 21, 'ahmed', 'Approved'],
            ['412/2026', 'Sohar Primary Court', 'First Instance', 'Sohar', 'Document Expenses', 'Civil Case', 45, 'Hamad Al Saadi', 'Sohar', 14, 'aisha', 'Rejected'],
            ['19/2026', 'Supreme Court', 'Supreme', 'Muscat', 'Supreme Court Deposit', 'Civil Case', 500, 'Hamad Al Saadi', 'Muscat', 27, 'ahmed', 'Approved'],
        ];

        foreach ($fees as $i => [$caseNo, $court, $level, $location, $type, $subcategory, $amount, $opponent, $branch, $ago, $by, $status]) {
            $client = $clients[$i % $clients->count()];
            $submitted = $this->today->subDays($ago)->setTime(9 + $i, 20);
            [$bankName, $accountNo] = $bank($i);
            $decided = $submitted->addDays(2)->setTime(11, 5);

            CourtFee::create([
                'fee_no' => Numbering::yearly('CF', 5, (int) $submitted->format('Y')),
                'branch' => $branch,
                'client_id' => $client->id,
                'client_name' => $client->displayName(),
                'opponent' => $opponent,
                'court' => $court,
                'level' => $level,
                'case_no' => $caseNo,
                'location' => $location,
                'expense_type' => $type,
                'category' => CourtFee::CATEGORY,
                'subcategory' => $subcategory,
                'amount' => $amount,
                'payment_method' => 'Bank Transfer',
                'bank' => $bankName,
                'account_no' => $accountNo,
                'status' => $status,
                'rejection_reason' => $status === 'Rejected' ? 'Document expenses on this file are billed to the client directly.' : null,
                'submitted_by' => $u[$by]->id,
                'submitted_by_name' => $u[$by]->name,
                'submitted_at' => $submitted,
                'accountant_approved_by' => $status === 'Approved' ? $u['accounts']->id : null,
                'accountant_approved_by_name' => $status === 'Approved' ? $u['accounts']->name : null,
                'accountant_approved_at' => $status === 'Approved' ? $submitted->addDay()->setTime(10, 40) : null,
                'finance_approved_by' => $status === 'Approved' ? $u['admin']->id : null,
                'finance_approved_by_name' => $status === 'Approved' ? $u['admin']->name : null,
                'finance_approved_at' => $status === 'Approved' ? $decided : null,
                'rejected_by' => $status === 'Rejected' ? $u['admin']->id : null,
                'rejected_by_name' => $status === 'Rejected' ? $u['admin']->name : null,
                'rejected_at' => $status === 'Rejected' ? $decided : null,
            ]);
        }
    }
}
