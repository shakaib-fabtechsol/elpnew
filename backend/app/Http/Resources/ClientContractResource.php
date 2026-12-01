<?php

namespace App\Http\Resources;

use App\Models\ClientContract;
use Illuminate\Http\Request;

/** @mixin ClientContract */
class ClientContractResource extends ApiResource
{
    protected function extra(Request $request): array
    {
        return ['status' => $this->status()];
    }
}
