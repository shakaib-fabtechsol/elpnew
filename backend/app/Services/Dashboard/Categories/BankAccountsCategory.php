<?php

namespace App\Services\Dashboard\Categories;

use App\Models\BankStatement;
use App\Models\BankStatementLine;
use App\Models\FirmBankAccount;
use App\Models\User;
use App\Services\Banking\BookEntries;
use App\Services\Banking\Reconciler;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Figures;
use App\Services\Permissions\Access;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Bank Accounts (Part III 10): each firm account's book balance as of the
 * as-of day, the money in and out of them in the period against the period
 * before, and what is still unreconciled.
 *
 * Everything is read from BookEntries - SADEED's own record of money through
 * the accounts, the same one Banking's pages and reconciliation use - so the
 * balances here are the balances there. Transfers between two accounts both
 * counted here move no money in or out of the firm, so they are left out of
 * deposits and withdrawals.
 *
 * Unreconciled is what Bank Transactions shows as needing review and has not
 * been marked reviewed: a statement line not matched (missing in SADEED,
 * amount mismatch, possible match, unidentified) or a SADEED record the
 * statement did not show, across processed statements of the accounts.
 */
class BankAccountsCategory implements Category
{
    private const NEEDS_REVIEW = [
        BankStatementLine::MISSING_IN_SADEED, BankStatementLine::AMOUNT_MISMATCH,
        BankStatementLine::POSSIBLE_MATCH, BankStatementLine::UNIDENTIFIED, 'not_in_statement',
    ];

    public function __construct(private BookEntries $book, private Reconciler $reconciler) {}

    public function key(): string
    {
        return 'bank-accounts';
    }

    public function title(): string
    {
        return 'Bank Accounts';
    }

    public function filters(): array
    {
        return ['branch', 'period'];
    }

    /** As Banking itself (System Permissions > Finance > Banking). */
    public function allows(User $user): bool
    {
        return Access::allows($user, 'banking.view');
    }

    public function build(DashboardFilters $filters, User $user): array
    {
        $accounts = $this->accounts($filters);
        $ids = $accounts->pluck('id')->map(fn ($id) => (int) $id)->all();
        $asOf = $filters->asOf()->toDateString();
        $from = $filters->from->toDateString();
        $to = $filters->to->toDateString();
        $branch = $filters->branch?->id;

        $balances = $accounts->map(fn (FirmBankAccount $a) => ['account' => $a, 'balance' => $this->book->balance($a, $asOf)]);
        [$in, $out] = $this->flows($ids, $from, $to);
        [$prevIn, $prevOut] = $this->flows($ids, $filters->previousFrom->toDateString(), $filters->previousTo->toDateString());
        $open = $this->unreconciled($ids);
        $worst = $open->groupBy('statementId')->sortByDesc(fn ($rows) => $rows->count())->keys()->first();
        $openLink = $worst ? Figures::link('/banking/transactions', ['statement' => $worst, 'status' => self::NEEDS_REVIEW, 'reviewed' => 'no']) : null;
        $periodLink = Figures::link('/banking/accounts', ['branch' => $branch, 'from' => $from, 'to' => $to]);

        $kpis = [
            Figures::balance('total-balance', 'Total Balance', Figures::money($balances->sum('balance')), 'money', Figures::link('/banking/accounts', ['branch' => $branch])),
            Figures::period('deposits', 'Deposits', $in, $prevIn, 'money', $periodLink),
            Figures::period('withdrawals', 'Withdrawals', $out, $prevOut, 'money', $periodLink),
            Figures::balance('unreconciled-count', 'Unreconciled Transactions', $open->count(), 'number', $openLink, $open->isEmpty() ? 'good' : 'bad'),
            Figures::balance('unreconciled-amount', 'Unreconciled Amount', Figures::money($open->sum(fn ($r) => abs($r['amount']))), 'money', $openLink),
        ];

        $charts = [
            [
                'key' => 'balance-per-account', 'title' => 'Balance per Account', 'type' => 'bars', 'format' => 'money',
                'series' => [['name' => 'Balance', 'points' => $balances->map(fn ($b) => [
                    'label' => self::name($b['account']), 'value' => $b['balance'],
                    'link' => Figures::link('/banking/accounts/'.$b['account']->id),
                ])->values()->all()]],
            ],
            $this->monthsChart($filters, $ids),
        ];

        $tables = [[
            'key' => 'accounts', 'title' => 'Account Balances',
            'columns' => [
                ['key' => 'account', 'label' => 'Account'],
                ['key' => 'number', 'label' => 'Account No.'],
                ['key' => 'balance', 'label' => 'Balance', 'format' => 'money'],
            ],
            'rows' => $balances->map(fn ($b) => [
                'account' => self::name($b['account']),
                'number' => '•••• '.substr($b['account']->account_number, -4),
                'balance' => $b['balance'],
                'link' => Figures::link('/banking/accounts/'.$b['account']->id),
            ])->values()->all(),
            'link' => Figures::link('/banking/accounts', ['branch' => $branch]),
        ]];

        return ['kpis' => $kpis, 'charts' => $charts, 'tables' => $tables, 'findings' => $this->findings($accounts, $open, $filters)];
    }

    /** Active accounts in the branch, and closed ones still holding money. @return Collection<int, FirmBankAccount> */
    private function accounts(DashboardFilters $filters): Collection
    {
        return $this->book->accounts()
            ->when($filters->branch, fn ($all) => $all->where('branch_id', $filters->branch->id))
            ->filter(fn (FirmBankAccount $a) => $a->active || abs($this->book->balance($a)) >= 0.0005)
            ->values();
    }

    /** Money in and out of these accounts between two days, less transfers among them. @return array{float, float} */
    private function flows(array $ids, string $from, string $to): array
    {
        $entries = $this->entries($ids, $from, $to);

        return [Figures::money($entries->where('amount', '>', 0)->sum('amount')), Figures::money(-$entries->where('amount', '<', 0)->sum('amount'))];
    }

    private function entries(array $ids, string $from, string $to): Collection
    {
        $inside = array_flip($ids);
        $internal = $this->internalTransfers($inside);

        return $this->book->all()
            ->filter(fn ($e) => isset($inside[$e['accountId']]) && $e['date'] >= $from && $e['date'] <= $to)
            ->reject(fn ($e) => isset($internal[$e['key']]));
    }

    /** The keys of transfers whose both ends are among the accounts counted. */
    private function internalTransfers(array $inside): array
    {
        $transfers = $this->book->all()->where('flow', 'transfer')->groupBy(fn ($e) => explode(':', $e['key'])[1]);
        $keys = [];
        foreach ($transfers as $pair) {
            if ($pair->count() === 2 && $pair->every(fn ($e) => isset($inside[$e['accountId']]))) {
                foreach ($pair as $e) {
                    $keys[$e['key']] = true;
                }
            }
        }

        return $keys;
    }

    private function monthsChart(DashboardFilters $filters, array $ids): array
    {
        $in = [];
        $out = [];
        for ($m = $filters->from->startOfMonth(); $m->lte($filters->to); $m = $m->addMonthNoOverflow()) {
            $a = max($m->toDateString(), $filters->from->toDateString());
            $b = min($m->endOfMonth()->toDateString(), $filters->to->toDateString());
            [$moneyIn, $moneyOut] = $this->flows($ids, $a, $b);
            $link = Figures::link('/banking/accounts', ['branch' => $filters->branch?->id, 'from' => $a, 'to' => $b]);
            $in[] = ['label' => $m->format('M Y'), 'value' => $moneyIn, 'link' => $link];
            $out[] = ['label' => $m->format('M Y'), 'value' => $moneyOut, 'link' => $link];
        }

        return ['key' => 'money-in-out', 'title' => 'Money In vs Out by Month', 'type' => 'columns', 'format' => 'money',
            'series' => [['name' => 'Money In', 'points' => $in], ['name' => 'Money Out', 'points' => $out]]];
    }

    /** Rows of processed statements still needing review and not marked reviewed. */
    private function unreconciled(array $ids): Collection
    {
        return BankStatement::with('account', 'lines')->where('status', 'Processed')->whereIn('account_id', $ids)->get()
            ->flatMap(fn (BankStatement $s) => $this->reconciler->rows($s)
                ->filter(fn ($r) => in_array($r['status'], self::NEEDS_REVIEW, true) && $r['reviewed'] === null)
                ->map(fn ($r) => ['statementId' => $s->id, 'date' => $r['date'], 'amount' => (float) ($r['bankAmount'] ?? $r['amount'])]))
            ->values();
    }

    private function findings(Collection $accounts, Collection $open, DashboardFilters $filters): array
    {
        $findings = [];
        $cutoff = $filters->asOf()->subDays(30)->toDateString();
        $old = $open->filter(fn ($r) => $r['date'] < $cutoff);
        if ($old->isNotEmpty()) {
            $statement = $old->groupBy('statementId')->sortByDesc(fn ($rows) => $rows->count())->keys()->first();
            $findings[] = Figures::finding('attention',
                $old->count().' bank transaction'.($old->count() === 1 ? ' has' : 's have').' been unreconciled for more than 30 days (OMR '.number_format($old->sum(fn ($r) => abs($r['amount'])), 3).').',
                Figures::link('/banking/transactions', ['statement' => $statement, 'status' => self::NEEDS_REVIEW, 'reviewed' => 'no']));
        }

        // Below zero at any point in the period, not only at its end.
        $from = $filters->from->toDateString();
        $until = min($filters->to->toDateString(), CarbonImmutable::today()->toDateString());
        foreach ($accounts as $account) {
            $running = $this->book->balance($account, $filters->from->subDay()->toDateString());
            $lowest = $running;
            foreach ($this->book->forAccount($account->id, $from, $until) as $entry) {
                $running += $entry['amount'];
                $lowest = min($lowest, $running);
            }
            if ($lowest < -0.0005) {
                $findings[] = Figures::finding('risk',
                    self::name($account).' went below zero in the period (lowest OMR '.number_format($lowest, 3).').',
                    Figures::link('/banking/accounts/'.$account->id, ['from' => $from, 'to' => $filters->to->toDateString()]));
            }
        }

        return $findings;
    }

    /** "Bank Muscat (BM 6789)", as Banking names an account. */
    private static function name(FirmBankAccount $account): string
    {
        return $account->bank_name.' ('.BookEntries::initials($account->bank_name).' '.substr($account->account_number, -4).')';
    }
}
