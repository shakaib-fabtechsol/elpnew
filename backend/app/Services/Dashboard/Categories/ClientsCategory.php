<?php

namespace App\Services\Dashboard\Categories;

use App\Models\Client;
use App\Models\ClientInvoice;
use App\Models\User;
use App\Services\Dashboard\Categories\Concerns\ReadsPeriods;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Figures;
use App\Services\Permissions\Access;
use Illuminate\Support\Collection;

/**
 * Clients (Part III 10.1): who the firm acts for, who joined in the period,
 * what they still owe, and whose contract or power of attorney is missing or
 * has run out - each worked out the way the Clients and Invoices lists work
 * it out (Client::contractState / poaState, ClientInvoice::unpaid), so the
 * figure and the list it opens always agree (10.2).
 *
 * Clients are kept for the firm as a whole, not by branch, so the branch
 * filter does not apply here. Case portfolios wait for the Cases module.
 */
class ClientsCategory implements Category
{
    use ReadsPeriods;

    /** Invoices are firm money: only for those who see the firm's finances. */
    public const FINANCE_PERMISSIONS = ['banking.view', 'taxes.view'];

    public function key(): string
    {
        return 'clients';
    }

    public function title(): string
    {
        return 'Clients';
    }

    public function filters(): array
    {
        return ['period', 'client'];
    }

    public function allows(User $user): bool
    {
        return Access::allows($user, 'clients.view');
    }

    public function build(DashboardFilters $filters, User $user): array
    {
        $clients = Client::query()
            ->with(['contracts', 'invoices.client'])
            ->when($filters->clientId, fn ($q, int $id) => $q->whereKey($id))
            ->get();
        $asOf = $filters->asOf();
        $registered = fn (Client $c) => $c->registration_date ?? $c->created_at;
        // On the books by the day balances are read at.
        $onBooks = $clients->filter(fn (Client $c) => ($day = $this->day($registered($c))) === null || $day->lte($asOf));
        $active = $onBooks->where('status', 'Active');
        $inactive = $onBooks->where('status', 'Inactive');
        $new = $clients->filter(fn (Client $c) => $this->inPeriod($registered($c), $filters))->count();
        $newBefore = $clients->filter(fn (Client $c) => $this->inPrevious($registered($c), $filters))->count();
        $only = $filters->clientId ? ['client' => $filters->clientId] : [];

        $contractProblem = $active->filter(fn (Client $c) => in_array($c->contractState()['state'], ['Missing', 'Expired'], true));
        $poaProblem = $active->filter(fn (Client $c) => in_array($c->poaState()['state'], ['Missing', 'Expired'], true));
        $contractExpired = $active->filter(fn (Client $c) => $c->contractState()['state'] === 'Expired');
        $poaExpired = $active->filter(fn (Client $c) => $c->poaState()['state'] === 'Expired');

        $kpis = [
            Figures::balance('active', 'Active Clients', $active->count(), 'number', Figures::link('/clients', ['status' => 'Active', ...$only])),
            Figures::balance('inactive', 'Inactive Clients', $inactive->count(), 'number', Figures::link('/clients', ['status' => 'Inactive', ...$only])),
            Figures::period('new', 'New Clients', $new, $newBefore, 'number', Figures::link('/clients', $this->periodQuery($filters, ['status' => 'all', ...$only])), 'good'),
        ];

        $charts = [];
        $tables = [];
        $findings = [];

        if (Access::allows($user, ...self::FINANCE_PERMISSIONS)) {
            $owing = $this->outstanding($onBooks, $filters);
            $total = Figures::money($owing->sum('outstanding'));
            // The Invoices list picks a client by name.
            $invoices = $only && $owing->isNotEmpty() ? ['client' => [$owing->first()['name']]] : [];
            $kpis[] = Figures::balance('owing', 'Clients with Outstanding Invoices', $owing->count(), 'number', Figures::link('/finance', $invoices));
            $kpis[] = Figures::balance('outstanding', 'Total Outstanding', $total, 'money', Figures::link('/finance', $invoices), $total > 0 ? 'bad' : null);

            $tables[] = [
                'key' => 'topOutstanding',
                'title' => 'Top 5 Outstanding Balances',
                'columns' => [
                    ['key' => 'client', 'label' => 'Client'],
                    ['key' => 'invoices', 'label' => 'Open Invoices', 'format' => 'number'],
                    ['key' => 'overdue', 'label' => 'Overdue', 'format' => 'money'],
                    ['key' => 'outstanding', 'label' => 'Outstanding', 'format' => 'money'],
                ],
                'rows' => $owing->sortByDesc('outstanding')->take(5)->map(fn (array $row) => [
                    'client' => $row['name'],
                    'invoices' => $row['invoices'],
                    'overdue' => $row['overdue'],
                    'outstanding' => $row['outstanding'],
                    'link' => Figures::link('/finance', ['client' => [$row['name']]]),
                ])->values()->all(),
                'link' => Figures::link('/finance'),
            ];

            // Delayed payments: invoices past their due date and still owed.
            $late = $onBooks->flatMap(fn (Client $c) => $c->invoices)->filter(fn (ClientInvoice $i) => ($i->overdueDays() ?? 0) > 0);
            if ($late->isNotEmpty()) {
                $longest = (int) $late->max(fn (ClientInvoice $i) => $i->overdueDays());
                $findings[] = Figures::finding(
                    $longest > 90 ? 'risk' : 'attention',
                    $this->plural($late->count(), 'invoice').' overdue for payment, '.$this->omr(Figures::money($late->sum(fn (ClientInvoice $i) => $i->unpaid()))).' unpaid; the longest is '.$this->plural($longest, 'day').' late.',
                    Figures::link('/finance', ['period' => 'overdue', ...$invoices]),
                );
            }
        }

        $kpis[] = Figures::balance('contracts', 'Contracts Missing or Expired', $contractProblem->count(), 'number', Figures::link('/clients', ['status' => 'Active', 'contract' => ['missing', 'expired'], ...$only]), $contractProblem->isNotEmpty() ? 'bad' : null);
        $kpis[] = Figures::balance('poa', 'POAs Missing or Expired', $poaProblem->count(), 'number', Figures::link('/clients', ['status' => 'Active', 'poa' => ['missing', 'expired'], ...$only]), $poaProblem->isNotEmpty() ? 'bad' : null);

        $charts[] = [
            'key' => 'newByMonth',
            'title' => 'New Clients by Month',
            'type' => 'columns',
            'format' => 'number',
            'series' => [['name' => 'New Clients', 'points' => array_map(fn (array $m) => [
                'label' => $m['label'],
                'value' => $clients->filter(fn (Client $c) => $this->within($registered($c), $m['from'], $m['to']))->count(),
                'link' => Figures::link('/clients', ['status' => 'all', 'from' => $m['from']->toDateString(), 'to' => $m['to']->toDateString(), ...$only]),
            ], $this->months($filters))]],
        ];
        $charts[] = [
            'key' => 'byType',
            'title' => 'Active Clients by Type',
            'type' => 'donut',
            'format' => 'number',
            'series' => [['name' => 'Clients', 'points' => array_map(fn (string $type) => [
                'label' => $type,
                'value' => $active->where('type', $type)->count(),
                'link' => Figures::link('/clients', ['status' => 'Active', 'type' => [$type], ...$only]),
            ], Client::TYPES)]],
        ];

        if ($contractExpired->isNotEmpty() || $poaExpired->isNotEmpty()) {
            $parts = array_filter([
                $contractExpired->isNotEmpty() ? $this->plural($contractExpired->count(), 'active client').' with an expired contract' : null,
                $poaExpired->isNotEmpty() ? $this->plural($poaExpired->count(), 'active client').' with an expired power of attorney' : null,
            ]);
            $findings[] = Figures::finding('attention', ucfirst(implode('; ', $parts)).'.', Figures::link('/clients', array_filter([
                'status' => 'Active',
                'contract' => $contractExpired->isNotEmpty() ? ['expired'] : null,
                'poa' => $poaExpired->isNotEmpty() && $contractExpired->isEmpty() ? ['expired'] : null,
                ...$only,
            ])));
        }

        return ['kpis' => $kpis, 'charts' => $charts, 'tables' => $tables, 'findings' => $findings];
    }

    /**
     * Each client still owed money: open (unpaid or part-paid) invoices raised
     * by the day balances are read at, as the Invoices list counts them.
     *
     * @return Collection<int, array{name: string, invoices: int, outstanding: float, overdue: float}>
     */
    private function outstanding(Collection $clients, DashboardFilters $filters): Collection
    {
        $asOf = $filters->asOf();

        return $clients->map(function (Client $client) use ($asOf) {
            $open = $client->invoices->filter(fn (ClientInvoice $i) => $i->cancelled_at === null
                && $i->unpaid() > 0.0005
                && ($this->day($i->invoice_date)?->lte($asOf) ?? true));

            return [
                'name' => $open->first()?->client_name ?: $client->displayName(),
                'invoices' => $open->count(),
                'outstanding' => Figures::money($open->sum(fn (ClientInvoice $i) => $i->unpaid())),
                'overdue' => Figures::money($open->filter(fn (ClientInvoice $i) => ($i->overdueDays() ?? 0) > 0)->sum(fn (ClientInvoice $i) => $i->unpaid())),
            ];
        })->filter(fn (array $row) => $row['invoices'] > 0)->values();
    }
}
