<?php

namespace App\Http\Resources;

use App\Models\ClientContract;
use Illuminate\Http\Request;

/** @mixin ClientContract */
class ClientContractResource extends ApiResource
{
    protected function extra(Request $request): array
    {
        $paper = $this->document_id ? $this->document : null;

        return [
            'status' => $this->status(),
            'registrationDate' => $this->registrationDate(),
            'document' => $paper ? (new ClientDocumentResource($paper))->toArray($request) : null,
        ];
    }
}
