<?php

namespace App\Http\Resources;

use App\Models\FirmBranch;
use App\Models\FirmDocument;
use App\Models\FirmPartner;
use App\Models\FirmProfile;
use App\Support\Keys;
use Illuminate\Http\Request;

/**
 * The Firm Profile in one answer: the firm's details, its owner or partners,
 * its branches and the papers on file.
 *
 * @mixin FirmProfile
 */
class FirmProfileResource extends ApiResource
{
    protected array $except = ['id', 'created_at', 'updated_at'];

    protected function extra(Request $request): array
    {
        return [
            'partners' => FirmPartner::orderBy('id')->get()->map(fn (FirmPartner $p) => Keys::camel($p->only(['id', 'name', 'nationality', 'id_number', 'ownership_percent', 'active'])))->all(),
            'branches' => FirmBranch::orderBy('branch_number')->get()->map(fn (FirmBranch $b) => Keys::camel($b->only(['id', 'branch_number', 'name', 'name_ar', 'manager', 'location', 'phone', 'email', 'active'])))->all(),
            'documents' => FirmDocument::orderBy('id')->get()->map(fn (FirmDocument $d) => self::document($d))->all(),
        ];
    }

    public static function document(FirmDocument $document): array
    {
        return [
            'id' => $document->id,
            'type' => $document->type,
            'fileName' => $document->file_name,
            'fileSize' => $document->file_size,
            'uploadedAt' => $document->uploaded_at?->format('Y-m-d H:i'),
            'downloadPath' => 'firm/documents/'.$document->id.'/download',
            // Versions (Part II 9): the copy that replaced this one, if any.
            'replacedById' => $document->replaced_by_id,
            'uploadedByName' => $document->uploaderName(),
        ];
    }
}
