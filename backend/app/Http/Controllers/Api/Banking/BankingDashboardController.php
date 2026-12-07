<?php

namespace App\Http\Controllers\Api\Banking;

use App\Http\Controllers\Controller;
use App\Models\BankStatement;
use App\Services\Banking\BookEntries;
use App\Services\Banking\Reconciler;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The Banking Dashboard's figures, worked out from the records on every read.
 *
 *   Income        client invoice payments and other receipts
 *   Expenses      payments out of the firm's accounts, less transfers
 *                 between its own accounts and recoverable amounts
 *                 (salary advances and employee loans, which come back)
 *   Coverage      income ÷ operating expenses
 *   Cash runway   firm (operating) funds ÷ average monthly expenses over
 *                 the months the chart shows
 */
class BankingDashboardController extends Controller
{
    use BankingAccess;

    public function __invoke(Request $request, BookEntries $book, Reconciler $reconciler): JsonResponse
    {
        $this->mayView();
        $data = $request->validate([
            'month' => ['nullable', 'date_format:Y-m'],
            'months' => ['nullable', 'integer', 'in:3,6,12'],
        ]);
        $month = CarbonImmutable::createFromFormat('!Y-m', $data['month'] ?? now()->format('Y-m'));
        $span = (int) ($data['months'] ?? 6);
        $from = $month->startOfMonth()->format('Y-m-d');
        $to = $month->endOfMonth()->format('Y-m-d');

        $accounts = $book->accounts();
        $balances = $accounts->map(fn ($a) => ['account' => $a, 'balance' => $book->balance($a)]);
        $client = $balances->filter(fn ($b) => BookEntries::holdsClientFunds($b['account']))->sum('balance');
        $total = $balances->sum('balance');

        $totals = function (string $start, string $end) use ($book) {
            $in = $book->all()->filter(fn ($e) => $e['date'] >= $start && $e['date'] <= $end);

            return [
                'income' => round($in->where('flow', 'income')->sum('amount'), 3),
                'expenses' => round(-$in->where('flow', 'expense')->sum('amount'), 3),
            ];
        };
        $current = $totals($from, $to);

        $chart = collect(range($span - 1, 0))->map(function ($back) use ($month, $totals) {
            $m = $month->subMonthsNoOverflow($back);

            return ['month' => $m->format('Y-m'), ...$totals($m->startOfMonth()->format('Y-m-d'), $m->endOfMonth()->format('Y-m-d'))];
        })->values();
        $averageExpenses = round($chart->avg('expenses') ?? 0, 3);
        $firmFunds = round($total - $client, 3);

        // Reconciliation of the month: each active account with a processed
        // statement over it is reconciled when nothing is left to review.
        $active = $accounts->where('active', true);
        $statements = BankStatement::with('account', 'lines')->where('status', 'Processed')
            ->whereDate('period_from', '<=', $to)->whereDate('period_to', '>=', $from)->get()->groupBy('account_id');
        $reconciled = 0;
        $attention = 0;
        foreach ($active as $account) {
            $held = $statements->get($account->id);
            if (! $held) {
                continue;
            }
            $open = $held->sum(fn ($s) => $reconciler->summary($s)['requiringReview']);
            $open ? $attention++ : $reconciled++;
        }

        return response()->json(['data' => [
            'month' => $month->format('Y-m'),
            'balance' => [
                'total' => round($total, 3),
                'firm' => $firmFunds,
                'client' => round($client, 3),
                'accounts' => $accounts->count(),
            ],
            'income' => $current['income'],
            'expenses' => $current['expenses'],
            'net' => round($current['income'] - $current['expenses'], 3),
            'reconciliation' => ['reconciled' => $reconciled, 'accounts' => $active->count(), 'attention' => $attention],
            'coverage' => $current['expenses'] > 0 ? round($current['income'] / $current['expenses'] * 100, 1) : null,
            'runway' => [
                'months' => $averageExpenses > 0 ? round($firmFunds / $averageExpenses, 2) : null,
                'firmFunds' => $firmFunds,
                'averageExpenses' => $averageExpenses,
            ],
            'chart' => $chart,
            'updatedAt' => now()->toIso8601String(),
        ]]);
    }
}
