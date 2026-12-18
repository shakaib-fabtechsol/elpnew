<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\FirmProfileResource;
use App\Models\FirmBranch;
use App\Models\FirmDocument;
use App\Models\FirmPartner;
use App\Models\FirmProfile;
use App\Services\Documents\Standard\FirmPaperReader;
use App\Services\Documents\Standard\OcrUnavailable;
use App\Support\Keys;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The Firm Profile: the firm's details, its owner or partners, its branches
 * and the papers it was set up from. Everyone signed in reads it (the firm's
 * name heads every page, the branches are offered all over); only management
 * sets it up or changes it - the three steps are saved together on Finish.
 */
class FirmProfileController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['data' => new FirmProfileResource(FirmProfile::current())]);
    }

    public function update(Request $request): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'companyType' => ['required', Rule::in(FirmProfile::TYPES)],
            'nameEn' => ['nullable', 'string', 'max:160'],
            'tradeName' => ['nullable', 'string', 'max:160'],
            'nameAr' => ['nullable', 'string', 'max:160'],
            // Firm Branding (Part II 11): the name the header shows, which may
            // differ from the legal name above. Empty falls back to it.
            'displayNameEn' => ['nullable', 'string', 'max:160'],
            'displayNameAr' => ['nullable', 'string', 'max:160'],
            'mojLicenseNo' => ['nullable', 'string', 'max:60'],
            'mojLicenseExpiry' => ['nullable', 'date_format:Y-m-d'],
            'mainPhone' => ['required', 'string', 'max:40'],
            'mainEmail' => ['required', 'email', 'max:160'],
            'crNumber' => ['nullable', 'string', 'max:40'],
            'crExpiry' => ['nullable', 'date_format:Y-m-d'],
            'taxRegistrationNo' => ['nullable', 'string', 'max:60'],
            'taxExpiry' => ['nullable', 'date_format:Y-m-d'],
            'vatRegistrationNo' => ['nullable', 'string', 'max:60'],
            'vatExpiry' => ['nullable', 'date_format:Y-m-d'],
            'chamberNo' => ['nullable', 'string', 'max:60'],
            'chamberExpiry' => ['nullable', 'date_format:Y-m-d'],

            'partners' => ['present', 'array', 'max:50'],
            'partners.*.id' => ['nullable', 'integer'],
            'partners.*.name' => ['required', 'string', 'max:160'],
            'partners.*.nationality' => ['nullable', 'string', 'max:60'],
            'partners.*.idNumber' => ['nullable', 'string', 'max:40'],
            'partners.*.ownershipPercent' => ['required', 'numeric', 'min:0', 'max:100'],
            'partners.*.active' => ['boolean'],

            'branches' => ['present', 'array', 'max:100'],
            'branches.*.id' => ['nullable', 'integer'],
            'branches.*.name' => ['required', 'string', 'max:120'],
            'branches.*.nameAr' => ['nullable', 'string', 'max:120'],
            'branches.*.manager' => ['nullable', 'string', 'max:160'],
            'branches.*.location' => ['nullable', 'string', 'max:160'],
            'branches.*.phone' => ['nullable', 'string', 'max:40'],
            'branches.*.email' => ['nullable', 'email', 'max:160'],
            'branches.*.active' => ['boolean'],
        ], [
            'mainPhone.required' => 'Enter the main phone number.',
            'mainEmail.required' => 'Enter the main email address.',
            'mainEmail.email' => 'Enter a valid email address.',
            'partners.*.name.required' => 'Every partner needs a name.',
            'branches.*.name.required' => 'Every branch needs a name.',
        ]);

        // Shares of one capital: together they cannot come to more than all of it.
        $total = collect($data['partners'])->sum(fn ($p) => (float) $p['ownershipPercent']);
        if ($total > 100.001) {
            throw ValidationException::withMessages(['partners' => 'The ownership percentages come to '.number_format($total, 2).'%. Together they cannot exceed 100%.']);
        }

        $profile = FirmProfile::current();
        DB::transaction(function () use ($data, $profile) {
            $profile->update(Keys::snake(collect($data)->except(['partners', 'branches'])->all()));

            // The partners are the list as sent: one left off the list is no longer one.
            $kept = [];
            foreach ($data['partners'] as $row) {
                $values = [
                    'name' => $row['name'], 'nationality' => $row['nationality'] ?? null,
                    'id_number' => $row['idNumber'] ?? null, 'ownership_percent' => $row['ownershipPercent'],
                    'active' => $row['active'] ?? true,
                ];
                $partner = ! empty($row['id']) ? FirmPartner::find($row['id']) : null;
                $partner ? $partner->update($values) : $partner = FirmPartner::create($values);
                $kept[] = $partner->id;
            }
            FirmPartner::whereNotIn('id', $kept)->delete();

            // Branches are added or changed, never deleted: case files carry
            // their numbers, so one is made inactive instead.
            foreach ($data['branches'] as $row) {
                $values = [
                    'name' => $row['name'], 'name_ar' => $row['nameAr'] ?? null, 'manager' => $row['manager'] ?? null,
                    'location' => $row['location'] ?? null, 'phone' => $row['phone'] ?? null,
                    'email' => $row['email'] ?? null, 'active' => $row['active'] ?? true,
                ];
                $branch = ! empty($row['id']) ? FirmBranch::find($row['id']) : null;
                $branch
                    ? $branch->update($values)
                    : FirmBranch::create([...$values, 'branch_number' => (int) FirmBranch::max('branch_number') + 1]);
            }
        });

        return response()->json(['data' => new FirmProfileResource($profile->refresh())]);
    }

    /* ------------------------------------------------------------ papers */

    public function storeDocument(Request $request): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'type' => ['required', Rule::in(FirmDocument::TYPES)],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ]);
        if ($data['type'] === 'logo') {
            $request->validate(['file' => ['mimes:jpg,jpeg,png']], ['file.mimes' => 'The logo must be a JPG or PNG image.']);
        }

        // Every card but Other Documents holds one paper: a new one replaces it,
        // and the old one is kept as an earlier version (Part II 9). An Other
        // Document is replaced only when asked to.
        $request->validate(['replaces' => ['nullable', 'integer']]);
        $replaced = $data['type'] === 'other'
            ? FirmDocument::toReplace(FirmDocument::query(), $request->input('replaces'), 'other')
            : null;

        $file = $request->file('file');
        $document = FirmDocument::create([
            'type' => $data['type'],
            'file_name' => $file->getClientOriginalName(),
            'file_path' => $file->store('firm/documents', 'local'),
            'file_size' => $file->getSize(),
            'mime_type' => $file->getMimeType(),
            'uploaded_at' => now(),
            'uploaded_by' => $request->user()->id,
        ]);
        if ($data['type'] !== 'other') {
            FirmDocument::query()->current()->where('type', $data['type'])->whereKeyNot($document->id)->update(['replaced_by_id' => $document->id]);
        } else {
            $replaced?->replaceWith($document);
        }

        return response()->json(['data' => FirmProfileResource::document($document)], 201);
    }

    public function downloadDocument(FirmDocument $document): StreamedResponse
    {
        return Storage::disk('local')->download($document->file_path, $document->file_name);
    }

    /**
     * Firm Profile > Settings (Part II 9): how many days before a paper's
     * expiry it counts as Expiring Soon and is brought up in the bell.
     */
    public function updateSettings(Request $request): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'expiryReminderDays' => ['required', 'integer', 'min:1', 'max:365'],
        ], [
            'expiryReminderDays.*' => 'Enter a number of days from 1 to 365.',
        ]);
        $profile = FirmProfile::current();
        $profile->update(['expiry_reminder_days' => $data['expiryReminderDays']]);

        return response()->json(['data' => new FirmProfileResource($profile->refresh())]);
    }

    /** One paper read into the Company Information fields. Nothing is saved. */
    public function readPaper(Request $request, FirmPaperReader $reader): JsonResponse
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'typeKey' => ['nullable', 'string', 'max:40'],
        ]);
        try {
            $read = $reader->read($request->file('file'), $data['typeKey'] ?? null);
        } catch (OcrUnavailable) {
            throw ValidationException::withMessages(['file' => 'Document reading is not set up on the server yet. Fill the fields in by hand for now.']);
        }

        return response()->json(['data' => $read]);
    }
}
