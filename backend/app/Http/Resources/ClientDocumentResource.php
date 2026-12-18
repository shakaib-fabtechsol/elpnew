<?php

namespace App\Http\Resources;

use App\Models\ClientDocument;
use Illuminate\Http\Request;

/** @mixin ClientDocument */
class ClientDocumentResource extends ApiResource
{
    protected array $except = ['file_path'];

    protected function extra(Request $request): array
    {
        return [
            'uploaded_at' => $this->uploaded_at?->format('Y-m-d H:i'),
            'downloadPath' => 'clients/'.$this->client_id.'/documents/'.$this->id.'/download',
            // Versions (Part II 9): who filed it, for the version history.
            'uploadedByName' => $this->uploaderName(),
        ];
    }
}
