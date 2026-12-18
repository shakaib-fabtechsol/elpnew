<?php

namespace App\Services\Dashboard;

use App\Models\User;

/**
 * One of the Firm Dashboard's ten categories (Part III 10). Each works out
 * its own figures from the records and returns them in the one shape every
 * category shares, which the screen, the exports and AI insights all read:
 *
 *   kpis     [{key, label, value, format: number|money|percent, kind: balance|period,
 *              previous: number|null (period kpis), tone?: good|bad|neutral, link?}]
 *   charts   [{key, title, type: bars|columns|line|donut, format,
 *              series: [{name, points: [{label, value, link?}]}]}]
 *   tables   [{key, title, columns: [{key, label, format?}], rows: [{...cells, link?}], link?}]
 *   findings [{level: risk|attention|watch, text, link?}]  facts found by rules in
 *              the records; Insights may reword them, never add to them
 *
 * A link is {to: "/clients", query: {...}}: the list the figure came from,
 * with filters that give exactly the records counted (Part III 10.2).
 * Money is in OMR, as a number with three decimals.
 */
interface Category
{
    /** The key used in the URL: cases, clients, human-resources ... */
    public function key(): string;

    public function title(): string;

    /** The filters that change this category's figures: branch, period, client, department, employee. */
    public function filters(): array;

    /** Whether the user may see this category at all (financial, payroll and legal data stay with those allowed). */
    public function allows(User $user): bool;

    /** @return array{kpis: list<array>, charts: list<array>, tables: list<array>, findings: list<array>} */
    public function build(DashboardFilters $filters, User $user): array;
}
