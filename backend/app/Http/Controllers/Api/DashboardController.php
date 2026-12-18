<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Dashboard\Categories;
use App\Services\Dashboard\Category;
use App\Services\Dashboard\DashboardFilters;
use App\Services\Dashboard\Insights;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The Firm Dashboard (Part III):
 *
 *   GET /dashboard/firm              the categories this user may open, in the agreed order
 *   GET /dashboard/firm/{category}   one category's figures for the chosen filters
 *
 * Every figure is worked out from the records when asked, so it is never
 * behind them, and the same numbers feed the screen and the exports.
 */
class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json(['data' => collect(Categories::all())
            ->map(fn (Category $c) => ['key' => $c->key(), 'title' => $c->title(), 'filters' => $c->filters(), 'allowed' => $c->allows($user)])
            ->values()->all()]);
    }

    public function show(Request $request, string $category, Insights $insights): JsonResponse
    {
        $found = Categories::find($category);
        abort_unless($found, 404);
        abort_unless($found->allows($request->user()), 403, 'This part of the dashboard is not open to you.');

        $filters = DashboardFilters::fromRequest($request);
        $built = $found->build($filters, $request->user());

        return response()->json(['data' => [
            'category' => $found->key(),
            'title' => $found->title(),
            'filters' => $found->filters(),
            'applied' => $filters->describe(),
            'query' => $filters->query(),
            'kpis' => $built['kpis'] ?? [],
            'charts' => $built['charts'] ?? [],
            'tables' => $built['tables'] ?? [],
            'insights' => $insights->write($found->key(), $built['findings'] ?? []),
            'generatedAt' => now()->toIso8601String(),
        ]]);
    }
}
