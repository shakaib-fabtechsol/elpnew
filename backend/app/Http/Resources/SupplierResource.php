<?php

namespace App\Http\Resources;

use App\Models\Supplier;
use Illuminate\Http\Request;

/**
 * A business partner as the directory lists it: its number, type, names, tax
 * numbers and bank account - and, where they were loaded, its papers and the
 * money paid to it and still to be paid (the invoice claims that name it).
 *
 * @mixin Supplier
 */
class SupplierResource extends ApiResource
{
    protected array $except = ['deleted_at'];

    protected function extra(Request $request): array
    {
        $extra = [];
        if ($this->resource->relationLoaded('documents')) {
            $extra['documents'] = SupplierDocumentResource::collection($this->documents)->resolve($request);
        }
        if ($this->resource->relationLoaded('entitlementRequests')) {
            $paid = $this->entitlementRequests->filter(fn ($r) => $r->status->value === 'Paid');
            $pending = $this->entitlementRequests->filter(fn ($r) => in_array($r->status, Supplier::PENDING, true));
            $extra['payments_total'] = round($paid->sum(fn ($r) => $r->grantedAmount()), 3);
            $extra['pending_count'] = $pending->count();
            $extra['pending_amount'] = round($pending->sum(fn ($r) => $r->grantedAmount()), 3);
        }

        return $extra;
    }
}
