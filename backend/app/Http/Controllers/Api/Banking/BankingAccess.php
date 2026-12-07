<?php

namespace App\Http\Controllers\Api\Banking;

use Illuminate\Support\Facades\Gate;

/**
 * Banking's permissions (System Permissions > Finance > Banking): viewing
 * reads every page; creating records a transfer, a receipt or a statement
 * import; editing is the reconciliation work - matching, notes and reviews.
 */
trait BankingAccess
{
    protected function mayView(): void
    {
        Gate::authorize('permission', 'banking.view');
    }

    protected function mayCreate(): void
    {
        Gate::authorize('permission', 'banking.create');
    }

    protected function mayEdit(): void
    {
        Gate::authorize('permission', 'banking.edit');
    }
}
