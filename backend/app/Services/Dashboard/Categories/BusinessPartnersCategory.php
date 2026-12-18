<?php

namespace App\Services\Dashboard\Categories;

use App\Enums\RequestStatus;
use App\Http\Controllers\Api\FinancialRequestController;
use App\Models\EntitlementRequest;
use App\Models\PaymentRequest;
use App\Models\PaymentRequestPayment;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Models\User;
use App\Services\Dashboard\Categories\Concerns\ReadsPeriods;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Figures;
use App\Services\Permissions\Access;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Business Partners (Part III 10.1): the partners on the register by their
 * class (Part II 10), what was paid to them in the period, what is still to
 * be paid, and whose papers have run out.
 *
 * A partner is paid two ways: an invoice claim that names it (medical,
 * travel ... - EntitlementRequest, as the partner's Financial Transactions
 * window and SupplierResource count it: paid once Paid, still to pay while
 * Pending, Returned or Approved) and a payment request raised against its
 * invoice (PaymentRequest, its payments and what is outstanding). Both are
 * counted here. Partners are kept for the firm as a whole, not by branch.
 */
class BusinessPartnersCategory implements Category
{
    use ReadsPeriods;

    /** A payment still owed after this many days is brought up. */
    public const LONG_PENDING_DAYS = 30;

    /** Payment requests that are still to be paid: submitted and not refused. */
    private const OPEN_PAYMENT_REQUESTS = ['submitted', 'accountant', 'finance', 'returned', 'approved', 'partiallyPaid'];

    public function key(): string
    {
        return 'business-partners';
    }

    public function title(): string
    {
        return 'Business Partners';
    }

    public function filters(): array
    {
        return ['period'];
    }

    public function allows(User $user): bool
    {
        return Access::allows($user, 'suppliers.view');
    }

    public function build(DashboardFilters $filters, User $user): array
    {
        $partners = Supplier::query()->with(['documents' => fn ($q) => $q->whereNull('replaced_by_id')])->get();
        $active = $partners->where('status', 'Active');
        $payments = $this->payments($filters);
        $now = $payments->filter(fn (array $p) => $this->inPeriod($p['date'], $filters));
        $before = $payments->filter(fn (array $p) => $this->inPrevious($p['date'], $filters));
        $pending = $this->pending($filters->asOf());
        $paidQuery = $this->periodQuery($filters, ['stage' => 'approved']);

        $kpis = [
            Figures::balance('active', 'Active Partners', $active->count(), 'number', Figures::link('/business-partners', ['status' => 'Active'])),
            Figures::balance('inactive', 'Inactive Partners', $partners->where('status', 'Inactive')->count(), 'number', Figures::link('/business-partners', ['status' => 'Inactive'])),
            Figures::period('payments', 'Payments Made', Figures::money($now->sum('amount')), Figures::money($before->sum('amount')), 'money', Figures::link('/financial-requests', $paidQuery)),
            Figures::balance('pendingCount', 'Payments Pending', $pending->count(), 'number', Figures::link('/financial-requests', ['period' => 'all'])),
            Figures::balance('pendingAmount', 'Pending Amount', Figures::money($pending->sum('amount')), 'money', Figures::link('/financial-requests', ['period' => 'all']), $pending->isNotEmpty() ? 'bad' : null),
        ];

        $charts = [[
            'key' => 'byClass',
            'title' => 'Active Partners by Class',
            'type' => 'donut',
            'format' => 'number',
            'series' => [['name' => 'Partners', 'points' => array_map(fn (string $type) => [
                'label' => $type,
                'value' => $active->where('partner_type', $type)->count(),
                'link' => Figures::link('/business-partners', ['status' => 'Active', 'type' => [$type]]),
            ], Supplier::TYPES)]],
        ], [
            'key' => 'paymentsByMonth',
            'title' => 'Payments by Month',
            'type' => 'columns',
            'format' => 'money',
            'series' => [['name' => 'Paid', 'points' => array_map(fn (array $m) => [
                'label' => $m['label'],
                'value' => Figures::money($now->filter(fn (array $p) => $this->within($p['date'], $m['from'], $m['to']))->sum('amount')),
                'link' => Figures::link('/financial-requests', ['stage' => 'approved', 'from' => $m['from']->toDateString(), 'to' => $m['to']->toDateString()]),
            ], $this->months($filters))]],
        ]];

        $tables = [[
            'key' => 'topPayees',
            'title' => 'Top Payees in the Period',
            'columns' => [
                ['key' => 'partner', 'label' => 'Business Partner'],
                ['key' => 'class', 'label' => 'Class'],
                ['key' => 'payments', 'label' => 'Payments', 'format' => 'number'],
                ['key' => 'amount', 'label' => 'Amount Paid', 'format' => 'money'],
            ],
            'rows' => $now->groupBy('supplier_id')->map(function (Collection $group, int $id) use ($partners, $paidQuery) {
                $partner = $partners->firstWhere('id', $id);

                return [
                    'partner' => $partner?->name,
                    'class' => $partner?->partner_type,
                    'payments' => $group->count(),
                    'amount' => Figures::money($group->sum('amount')),
                    'link' => Figures::link('/financial-requests', [...$paidQuery, 'payeeType' => FinancialRequestController::payeeTypeOf($partner), 'payeeName' => $partner?->name]),
                ];
            })->sortByDesc('amount')->take(10)->values()->all(),
            'link' => Figures::link('/financial-requests', $paidQuery),
        ]];

        $findings = [];
        $expired = $active->filter(fn (Supplier $s) => $this->expiredPapers($s) > 0);
        if ($expired->isNotEmpty()) {
            $findings[] = Figures::finding(
                'attention',
                $this->plural($expired->count(), 'active partner').' with expired papers: '.$expired->take(3)->pluck('name')->implode(', ').($expired->count() > 3 ? ' and others' : '').'.',
                Figures::link('/business-partners', ['status' => 'Active', 'documents' => ['expired']]),
            );
        }
        $long = $pending->filter(fn (array $p) => $p['waiting'] > self::LONG_PENDING_DAYS);
        if ($long->isNotEmpty()) {
            $findings[] = Figures::finding(
                $long->max('waiting') > 60 ? 'risk' : 'attention',
                $this->plural($long->count(), 'payment').' to business partners pending for more than '.self::LONG_PENDING_DAYS.' days, '.$this->omr(Figures::money($long->sum('amount'))).' in all.',
                Figures::link('/financial-requests', ['period' => 'all']),
            );
        }

        return ['kpis' => $kpis, 'charts' => $charts, 'tables' => $tables, 'findings' => $findings];
    }

    /**
     * Every payment made to a partner, with its day: paid invoice claims and
     * the payments recorded against payment requests.
     *
     * @return Collection<int, array{supplier_id: int, date: ?string, amount: float}>
     */
    private function payments(DashboardFilters $filters): Collection
    {
        $from = $filters->previousFrom->toDateString();
        $to = $filters->to->toDateString();

        $claims = EntitlementRequest::query()->whereNotNull('supplier_id')
            ->where('status', RequestStatus::Paid->value)
            ->get()
            ->map(fn (EntitlementRequest $r) => [
                'supplier_id' => (int) $r->supplier_id,
                'date' => ($r->payment_date ?? $r->paid_at)?->toDateString(),
                'amount' => round($r->grantedAmount(), 3),
            ]);
        $requests = PaymentRequestPayment::query()
            ->join('payment_requests', 'payment_requests.id', '=', 'payment_request_payments.payment_request_id')
            ->whereNotNull('payment_requests.supplier_id')
            ->whereBetween('payment_request_payments.paid_on', [$from, $to])
            ->get(['payment_requests.supplier_id', 'payment_request_payments.paid_on', 'payment_request_payments.amount'])
            ->map(fn ($p) => [
                'supplier_id' => (int) $p->supplier_id,
                'date' => $this->day($p->paid_on)?->toDateString(),
                'amount' => round((float) $p->amount, 3),
            ]);

        return $claims->concat($requests)->values();
    }

    /**
     * What is still to be paid to partners, as the partner list counts it
     * (Supplier::PENDING on invoice claims), plus payment requests still open.
     *
     * @return Collection<int, array{supplier_id: int, amount: float, waiting: int}>
     */
    private function pending(CarbonImmutable $asOf): Collection
    {
        $waiting = fn ($date) => ($day = $this->day($date)) ? max(0, (int) $day->diffInDays($asOf, false)) : 0;

        $claims = EntitlementRequest::query()->whereNotNull('supplier_id')
            ->whereIn('status', array_map(fn (RequestStatus $s) => $s->value, Supplier::PENDING))
            ->get()
            ->map(fn (EntitlementRequest $r) => [
                'supplier_id' => (int) $r->supplier_id,
                'amount' => round($r->grantedAmount(), 3),
                'waiting' => $waiting($r->request_date),
            ]);
        $requests = PaymentRequest::query()->whereNotNull('supplier_id')
            ->whereIn('status', self::OPEN_PAYMENT_REQUESTS)
            ->with(['lines', 'payments'])
            ->get()
            ->map(fn (PaymentRequest $r) => [
                'supplier_id' => (int) $r->supplier_id,
                'amount' => $r->outstanding(),
                'waiting' => $waiting($r->invoice_date ?? $r->created_at),
            ])
            ->filter(fn (array $r) => $r['amount'] > 0);

        return $claims->concat($requests)->values();
    }

    /** Current papers past their expiry, as the partner list's Documents filter reads them. */
    private function expiredPapers(Supplier $supplier): int
    {
        $today = CarbonImmutable::today();

        return $supplier->documents->filter(fn (SupplierDocument $d) => $d->expiry && $d->expiry->lt($today))->count();
    }
}
