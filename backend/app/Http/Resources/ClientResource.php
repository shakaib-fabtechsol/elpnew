<?php

namespace App\Http\Resources;

use App\Models\Client;
use Illuminate\Http\Request;

/** @mixin Client */
class ClientResource extends ApiResource
{
    protected function extra(Request $request): array
    {
        $extra = [
            'name' => $this->displayName(),
            'documentState' => $this->documentState(),
            'requiredDocuments' => $this->requiredDocuments(),
            'hasContract' => $this->hasContract(),
            'hasPoa' => $this->hasPoa(),
            'cancelledAt' => $this->deleted_at?->format('Y-m-d'),
        ];
        if ($this->relationLoaded('contracts')) {
            $extra['contracts'] = ClientContractResource::collection($this->contracts->sortByDesc('effective_date')->values())->toArray($request);
        }
        if ($this->relationLoaded('documents')) {
            $extra['documents'] = ClientDocumentResource::collection($this->documents->sortByDesc('uploaded_at')->values())->toArray($request);
        }
        if ($this->relationLoaded('firmBankAccount') && $this->firmBankAccount) {
            $account = $this->firmBankAccount;
            $extra['firmBank'] = [
                'id' => $account->id,
                'bankName' => $account->bank_name,
                'accountNumber' => $account->account_number,
                'iban' => $account->iban,
                'swift' => $account->swift,
            ];
        }

        return $extra;
    }
}
