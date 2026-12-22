<?php

namespace App\Services\Dashboard\Categories;

use App\Models\BankExpense;
use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\DirectExpense;
use App\Models\FirmBankAccount;
use App\Models\SalaryPayment;
use App\Models\User;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Figures;
use App\Services\Permissions\Access;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Financial Overview (Part III 10): what the firm invoiced, collected and
 * spent in the period against the period before, and what clients still owe.
 *
 *   Revenue      invoices raised in the period (cancelled ones left out). Every
 *                invoice is a legal fee - invoices carry no fee lines - so
 *                legal fees are not shown apart from revenue.
 *   Collections  what clients paid on their invoices, dated as Banking books
 *                the payment (BookEntries: the due date, else the invoice
 *                date), so this figure and the deposits on Bank Accounts agree.
 *   Expenses     every actual expense of the firm (client, 19 Dec 2026):
 *                salaries paid in the period (basic + allowances, the firm's
 *                cost before loan and advance recoveries), direct expenses,
 *                approved payment requests (by invoice date, with tax) and
 *                bank charges from statements. Left out:
 *                - court fees and other case expenses paid for clients: they
 *                  are recovered from the client, so they are not the firm's
 *                  cost (the court_fees module is not counted either);
 *                - salary advances and employee loans: money lent, settled by
 *                  later deductions, not spent;
 *                - salaries entered as a direct expense or a payment request:
 *                  payroll already counts them, so they are not counted twice.
 *   Profit       collections − expenses: money in against money out (cash basis).
 *
 * Branch: an invoice belongs to the branch of the firm account its client
 * pays into, a payment request to the branch it names, a bank charge to its
 * account's branch, a salary to the employee's branch, a direct expense to
 * the branch it was recorded for (one recorded before branches were asked
 * for counts under All Branches only). The client filter narrows invoices; expenses are not
 * kept per client, so Expenses and Profit are left out when a client is chosen.
 */
class FinancialOverviewCategory implements Category
{
    private const OPEN = ['Unpaid', 'Partially Paid'];

    /**
     * Ageing by days past the due date, in the bands the client set (Part IV
     * 13.10): Not Yet Due | 1–30 | 31–60 | 61–90 | Over 90 Days.
     */
    private const AGEING = [
        'not-due' => [PHP_INT_MIN, 0, 'Not Yet Due'],
        '1-30' => [1, 30, '1–30 Days'],
        '31-60' => [31, 60, '31–60 Days'],
        '61-90' => [61, 90, '61–90 Days'],
        '90+' => [91, PHP_INT_MAX, 'Over 90 Days'],
    ];

    public function key(): string
    {
        return 'financial-overview';
    }

    public function title(): string
    {
        return 'Financial Overview';
    }

    public function filters(): array
    {
        return ['branch', 'period', 'client'];
    }

    /**
     * Firm-wide money is for those who handle it (Part III: financial data
     * strictly by permission): Banking, or deciding/paying expenses or
     * payment requests - and with access to the whole firm, since these are
     * the whole firm's totals.
     */
    public function allows(User $user): bool
    {
        return Access::seesEveryone($user)
            && Access::allows($user, 'banking.view', 'expenses.approve', 'expenses.pay', 'paymentRequests.approve', 'paymentRequests.pay');
    }

    public function build(DashboardFilters $filters, User $user): array
    {
        $invoices = $this->invoices($filters);
        // The Invoices page narrows by the client's name, so the links carry it.
        $clientName = $filters->clientId ? Client::find($filters->clientId)?->displayName() : null;
        $range = fn (CarbonImmutable $a, CarbonImmutable $b) => [$a->toDateString(), $b->toDateString()];
        [$from, $to] = $range($filters->from, $filters->to);
        [$pFrom, $pTo] = $range($filters->previousFrom, $filters->previousTo);
        $perClient = $filters->clientId !== null;

        $revenue = fn ($a, $b) => Figures::money($invoices->filter(fn ($i) => $i->cancelled_at === null && $this->day($i->invoice_date) >= $a && $this->day($i->invoice_date) <= $b)->sum(fn ($i) => (float) $i->amount));
        $collected = fn ($a, $b) => Figures::money($invoices->filter(fn ($i) => (float) $i->paid_amount > 0 && ($d = $this->paidOn($i)) >= $a && $d <= $b)->sum(fn ($i) => (float) $i->paid_amount));

        $base = ['branch' => $filters->branch?->id, 'client' => $clientName ? [$clientName] : null];
        $period = [...$base, 'from' => $from, 'to' => $to];

        $kpis = [
            Figures::period('revenue', 'Revenue (Invoiced)', $revenue($from, $to), $revenue($pFrom, $pTo), 'money', Figures::link('/finance', $period)),
            Figures::period('collections', 'Collections', $collected($from, $to), $collected($pFrom, $pTo), 'money',
                Figures::link('/finance', [...$period, 'status' => ['Paid', 'Partially Paid']])),
        ];

        $expenses = $this->expenses($filters, $from, $to);
        $previousExpenses = $this->expenses($filters, $pFrom, $pTo);
        if (! $perClient) {
            $kpis[] = Figures::period('expenses', 'Expenses', $expenses['total'], $previousExpenses['total'], 'money',
                Figures::link('/expenses', ['branch' => $filters->branch?->id, 'from' => $from, 'to' => $to]));
            $kpis[] = Figures::period('profit', 'Profit (Collections − Expenses)',
                Figures::money($collected($from, $to) - $expenses['total']), Figures::money($collected($pFrom, $pTo) - $previousExpenses['total']), 'money');
        }

        // Outstanding: invoices raised up to the as-of day and still owed today.
        $asOf = $filters->asOf()->toDateString();
        $open = $invoices->filter(fn ($i) => in_array($i->status(), self::OPEN, true) && $this->day($i->invoice_date) <= $asOf);
        $openLink = Figures::link('/finance', [...$base, 'status' => self::OPEN]);
        $kpis[] = Figures::balance('outstanding', 'Outstanding Invoices', Figures::money($open->sum(fn ($i) => $i->unpaid())), 'money', $openLink, $open->isEmpty() ? 'good' : 'neutral');
        $kpis[] = Figures::balance('outstanding-count', 'Unpaid Invoices', $open->count(), 'number', $openLink);
        $overdue = $open->filter(fn ($i) => ($i->overdueDays() ?? 0) > 0);
        $overdueLink = Figures::link('/finance', [...$base, 'status' => self::OPEN, 'period' => 'overdue']);
        $kpis[] = Figures::balance('overdue', 'Overdue Invoices', Figures::money($overdue->sum(fn ($i) => $i->unpaid())), 'money', $overdueLink, $overdue->isEmpty() ? 'good' : 'bad');

        $charts = [$this->monthsChart($filters, $perClient, $revenue), $this->ageingChart($open, $base)];

        $tables = [[
            'key' => 'largest-overdue',
            'title' => 'Largest Overdue Invoices',
            'columns' => [
                ['key' => 'invoiceNo', 'label' => 'Invoice'],
                ['key' => 'client', 'label' => 'Client'],
                ['key' => 'dueDate', 'label' => 'Due Date', 'format' => 'date'],
                ['key' => 'overdueDays', 'label' => 'Days Overdue', 'format' => 'number'],
                ['key' => 'unpaid', 'label' => 'Unpaid', 'format' => 'money'],
            ],
            'rows' => $overdue->sortByDesc(fn ($i) => $i->unpaid())->take(10)->map(fn (ClientInvoice $i) => [
                'invoiceNo' => $i->invoice_no,
                'client' => $i->client_name ?: $i->client?->displayName(),
                'dueDate' => $i->dueDate()?->toDateString(),
                'overdueDays' => $i->overdueDays(),
                'unpaid' => $i->unpaid(),
                'link' => Figures::link('/finance', ['invoice' => $i->invoice_no]),
            ])->values()->all(),
            'link' => $overdueLink,
        ]];

        return [
            'kpis' => $kpis,
            'charts' => $charts,
            'tables' => $tables,
            'findings' => $this->findings($overdue, $overdueLink, $perClient ? null : [$expenses['total'], $previousExpenses['total']], $filters),
        ];
    }

    /** Invoices within the branch and client chosen, each with its client. @return Collection<int, ClientInvoice> */
    private function invoices(DashboardFilters $filters): Collection
    {
        $query = ClientInvoice::with('client');
        if ($filters->clientId) {
            $query->where('client_id', $filters->clientId);
        }
        $invoices = $query->get();
        if (! $filters->branch) {
            return $invoices;
        }
        $accounts = $this->branchAccounts($filters);

        return $invoices->filter(fn ($i) => in_array($i->paid_into_account_id ?? $i->client?->firm_bank_account_id, $accounts, true))->values();
    }

    /** @return list<int> */
    private function branchAccounts(DashboardFilters $filters): array
    {
        return FirmBankAccount::where('branch_id', $filters->branch->id)->pluck('id')->map(fn ($id) => (int) $id)->all();
    }

    /** As BookEntries dates an invoice payment, so Collections matches the bank book. */
    private function paidOn(ClientInvoice $invoice): ?string
    {
        return $this->day($invoice->due_date ?? $invoice->invoice_date);
    }

    private function day(mixed $date): ?string
    {
        return $date ? CarbonImmutable::parse($date)->toDateString() : null;
    }

    /**
     * Expense types that are not the firm's own cost: case expenses paid for
     * clients (recovered from them) and money lent to employees.
     */
    private const NOT_FIRM_COST = ['court-case', 'advances-loans'];

    /** @return array{total: float, salaries: float, direct: float, requests: float, bank: float} */
    private function expenses(DashboardFilters $filters, string $from, string $to): array
    {
        $branch = $filters->branch;

        // Payroll counts salaries; one entered again as an expense is skipped.
        // (A text match on the stored path, which works the same on MySQL and SQLite.)
        $notSalary = fn ($q, string $path) => $q->where($path, 'not like', '%"Salaries"%');

        $direct = (float) DirectExpense::whereBetween('spent_on', [$from, $to])
            ->whereNotIn('type_key', self::NOT_FIRM_COST)
            ->where(fn ($q) => $notSalary($q, 'path'))
            ->when($branch, fn ($q) => $q->where('branch', $branch->name))
            ->sum('amount');

        $requests = (float) DB::table('payment_request_lines')
            ->join('payment_requests', 'payment_requests.id', '=', 'payment_request_lines.payment_request_id')
            ->whereIn('payment_requests.status', ['approved', 'partiallyPaid', 'paid'])
            ->whereBetween('payment_requests.invoice_date', [$from, $to])
            ->whereNotIn('payment_request_lines.type_key', self::NOT_FIRM_COST)
            ->where(fn ($q) => $notSalary($q, 'payment_request_lines.path'))
            ->when($branch, fn ($q) => $q->where('payment_requests.branch', $branch->name))
            ->sum(DB::raw('payment_request_lines.amount_before_tax + payment_request_lines.tax_amount'));

        // Salaries paid in the period: the firm's cost is basic + allowances;
        // loan and advance deductions only recover money lent earlier.
        $salaries = (float) DB::table('salary_payments')
            ->join('employees', 'employees.id', '=', 'salary_payments.employee_id')
            ->where('salary_payments.status', SalaryPayment::TRANSFERRED)
            ->whereBetween('salary_payments.payment_date', [$from, $to])
            ->when($branch, fn ($q) => $q->where('employees.branch', $branch->name))
            ->sum(DB::raw('salary_payments.basic + salary_payments.allowances'));

        $bank = (float) BankExpense::whereBetween('expense_date', [$from, $to])
            ->when($branch, fn ($q) => $q->whereIn('account_id', $this->branchAccounts($filters)))
            ->sum('amount');

        return [
            'total' => Figures::money($salaries + $direct + $requests + $bank),
            'salaries' => Figures::money($salaries),
            'direct' => Figures::money($direct),
            'requests' => Figures::money($requests),
            'bank' => Figures::money($bank),
        ];
    }

    /** Revenue against expenses for each month of the period (collections beside them). */
    private function monthsChart(DashboardFilters $filters, bool $perClient, callable $revenue): array
    {
        $months = [];
        for ($m = $filters->from->startOfMonth(); $m->lte($filters->to); $m = $m->addMonthNoOverflow()) {
            // A month cut by the period counts only its days inside it.
            $a = max($m->toDateString(), $filters->from->toDateString());
            $b = min($m->endOfMonth()->toDateString(), $filters->to->toDateString());
            $months[] = [$m->format('M Y'), $a, $b];
        }

        $series = [['name' => 'Revenue', 'points' => array_map(fn ($m) => [
            'label' => $m[0], 'value' => $revenue($m[1], $m[2]),
            'link' => Figures::link('/finance', ['branch' => $filters->branch?->id, 'from' => $m[1], 'to' => $m[2]]),
        ], $months)]];
        if (! $perClient) {
            $series[] = ['name' => 'Expenses', 'points' => array_map(fn ($m) => [
                'label' => $m[0], 'value' => $this->expenses($filters, $m[1], $m[2])['total'],
                'link' => Figures::link('/expenses', ['branch' => $filters->branch?->id, 'from' => $m[1], 'to' => $m[2]]),
            ], $months)];
        }

        return ['key' => 'revenue-expenses', 'title' => $perClient ? 'Revenue by Month' : 'Revenue vs Expenses by Month', 'type' => 'columns', 'format' => 'money', 'series' => $series];
    }

    /** What is owed, by days past the due date. */
    private function ageingChart(Collection $open, array $base): array
    {
        $points = [];
        foreach (self::AGEING as $label => [$min, $max, $name]) {
            $in = $open->filter(fn ($i) => ($d = $i->overdueDays() ?? 0) >= $min && $d <= $max);
            $points[] = [
                'label' => $name,
                'value' => Figures::money($in->sum(fn ($i) => $i->unpaid())),
                'link' => Figures::link('/finance', [...$base, 'status' => self::OPEN, 'ageing' => $label]),
            ];
        }

        return ['key' => 'invoice-ageing', 'title' => 'Invoice Ageing (days past due)', 'type' => 'bars', 'format' => 'money', 'series' => [['name' => 'Unpaid', 'points' => $points]]];
    }

    /** Facts the rules find (Part III 10.5); Insights may reword them, never add to them. */
    private function findings(Collection $overdue, array $overdueLink, ?array $expenses, DashboardFilters $filters): array
    {
        $findings = [];

        if ($overdue->isNotEmpty()) {
            $late = $overdue->filter(fn ($i) => $i->overdueDays() > 90);
            $findings[] = Figures::finding(
                $late->isNotEmpty() ? 'risk' : 'attention',
                $overdue->count().' invoice'.($overdue->count() === 1 ? ' is' : 's are').' past due, '.self::omr($overdue->sum(fn ($i) => $i->unpaid())).' unpaid'
                    .($late->isNotEmpty() ? '; '.$late->count().' of them more than 90 days late ('.self::omr($late->sum(fn ($i) => $i->unpaid())).')' : '').'.',
                $overdueLink,
            );
        }

        if ($expenses) {
            [$now, $before] = $expenses;
            if ($before > 0 && abs($now - $before) / $before > 0.2) {
                $change = round(($now - $before) / $before * 100);
                $findings[] = Figures::finding(
                    $change > 0 ? 'attention' : 'watch',
                    'Expenses '.($change > 0 ? 'rose' : 'fell').' by '.abs($change).'% against the previous period ('.self::omr($now).' against '.self::omr($before).').',
                    Figures::link('/expenses', ['branch' => $filters->branch?->id, 'from' => $filters->from->toDateString(), 'to' => $filters->to->toDateString()]),
                );
            }
        }

        return $findings;
    }

    private static function omr(float $value): string
    {
        return 'OMR '.number_format($value, 3);
    }
}
