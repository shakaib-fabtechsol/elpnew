<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SupplierDocumentResource;
use App\Http\Resources\SupplierResource;
use App\Models\EntitlementRequest;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Services\Documents\Standard\OcrUnavailable;
use App\Services\Documents\Standard\PartnerPaperReader;
use App\Services\Duplicates\DuplicateFinder;
use App\Support\Keys;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The business partner directory (Administration > Business Partners).
 * Everyone signed in can read it (an invoice claim names its supplier from
 * it, and registers one that is new); only management adds or changes a
 * partner by hand. A partner is never deleted here - claims already paid
 * name it - it is made Inactive.
 *
 *   GET   /suppliers                                   list (filters: search, status, type)
 *   POST  /suppliers                                   add                (management)
 *   PATCH /suppliers/{supplier}                        change what is sent (management)
 *   POST  /suppliers/duplicate-check                   possible duplicates of one being added (Part II 7)
 *   POST  /suppliers/papers/read                       read a paper into the form's fields
 *   POST  /suppliers/{supplier}/documents              file a paper       (management)
 *   GET   /suppliers/{supplier}/documents/{id}/download
 *   GET   /suppliers/{supplier}/transactions           the claims paid to it and still to be paid
 *
 * A partner is a Supplier, a Service Provider, a CSR Partner or a Government
 * entity, and each asks for its own details (the Business Partners sheet; a
 * supplier and a service provider ask for the same). A partner added without
 * a type - from an invoice form - is checked as suppliers always were.
 */
class SupplierController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = Supplier::query()
            ->with(['documents', 'entitlementRequests:id,supplier_id,status,amount,approved_amount'])
            ->when($request->string('status')->toString(), fn ($q, string $status) => $q->where('status', $status))
            ->when($request->string('type')->toString(), fn ($q, string $type) => $q->where('partner_type', $type))
            ->when($request->string('search')->toString(), function ($q, string $term): void {
                $q->where(fn ($q) => $q->where('name', 'like', "%{$term}%")
                    ->orWhere('supplier_no', 'like', "%{$term}%")
                    ->orWhere('vat_number', 'like', "%{$term}%")
                    ->orWhere('commercial_registration', 'like', "%{$term}%")
                    ->orWhere('account_number', 'like', "%{$term}%"));
            })
            ->orderBy('id');

        return SupplierResource::collection($query->paginate(min($request->integer('perPage', 50), 200)));
    }

    public function store(Request $request): JsonResponse
    {
        Gate::authorize('manage');
        $supplier = Supplier::create($this->validated($request, null));

        return (new SupplierResource($this->loaded($supplier)))->response()->setStatusCode(201);
    }

    public function update(Request $request, Supplier $supplier): SupplierResource
    {
        Gate::authorize('manage');
        $supplier->update($this->validated($request, $supplier));

        return new SupplierResource($this->loaded($supplier));
    }

    /**
     * Partners on record (inactive ones too) with the same CR, VAT or tax
     * number, email or phone, or the same or a near name (Part II 7). A match
     * marked blocking is one saving will refuse: the CR or VAT number is taken.
     */
    public function duplicateCheck(Request $request, DuplicateFinder $finder): JsonResponse
    {
        $data = $request->validate([
            'name' => ['nullable', 'string', 'max:255'],
            'commercialRegistration' => ['nullable', 'string', 'max:30'],
            'vatNumber' => ['nullable', 'string', 'max:30'],
            'taxIdentificationNumber' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'except' => ['nullable', 'integer'],
        ]);

        return response()->json(['data' => ['matches' => $finder->suppliers($data, $data['except'] ?? null)]]);
    }

    /* ------------------------------------------------------------ papers */

    public function readPaper(Request $request, PartnerPaperReader $reader): JsonResponse
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'type' => ['nullable', 'string', 'max:60'],
        ]);
        try {
            $read = $reader->read($request->file('file'), $data['type'] ?? null);
        } catch (OcrUnavailable) {
            throw ValidationException::withMessages(['file' => 'Document reading is not set up on the server yet. Fill the fields in by hand for now.']);
        }

        return response()->json(['data' => $read]);
    }

    public function storeDocument(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'type' => ['required', Rule::in(Supplier::DOCUMENT_TYPES[$supplier->partner_type] ?? Supplier::DOCUMENT_TYPES[Supplier::SUPPLIER])],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'documentNumber' => ['nullable', 'string', 'max:60'],
            'expiry' => ['nullable', 'date_format:Y-m-d'],
            // Replace (Part II 9): the copy this one takes the place of, kept as an earlier version.
            'replaces' => ['nullable', 'integer'],
        ]);
        $replaced = SupplierDocument::toReplace($supplier->documents(), $data['replaces'] ?? null, $data['type']);
        $file = $request->file('file');
        $document = $supplier->documents()->create([
            'type' => $data['type'],
            'document_number' => $data['documentNumber'] ?? null,
            'file_name' => $file->getClientOriginalName(),
            'file_path' => $file->store('suppliers/'.$supplier->id.'/documents', 'local'),
            'file_size' => $file->getSize(),
            'mime_type' => $file->getMimeType(),
            'expiry' => $data['expiry'] ?? null,
            'uploaded_at' => now(),
            'uploaded_by' => $request->user()->id,
        ]);
        $replaced?->replaceWith($document);

        return (new SupplierDocumentResource($document))->response()->setStatusCode(201);
    }

    public function downloadDocument(Supplier $supplier, SupplierDocument $document): StreamedResponse
    {
        abort_unless($document->supplier_id === $supplier->id && $document->file_path, 404);

        return Storage::disk('local')->download($document->file_path, $document->file_name);
    }

    /** The invoice claims that name the partner: paid, and still to be paid. */
    public function transactions(Supplier $supplier): JsonResponse
    {
        $rows = $supplier->entitlementRequests()->with('employee:id,name')->orderByDesc('request_date')->orderByDesc('id')->get()
            ->map(fn (EntitlementRequest $r) => [
                'id' => $r->id,
                'requestNo' => $r->entitlement_no ?: $r->request_no,
                'type' => EntitlementRequest::KINDS[$r->kind][1] ?? $r->kind,
                'employee' => $r->employee?->name,
                'invoiceNo' => $r->invoice_no,
                'date' => $r->request_date?->format('Y-m-d'),
                'amount' => round($r->grantedAmount(), 3),
                'status' => $r->status->value,
                'paymentDate' => $r->payment_date?->format('Y-m-d'),
                'paymentReference' => $r->payment_reference,
            ]);

        return response()->json(['data' => $rows]);
    }

    /* ------------------------------------------------------------ checks */

    private function loaded(Supplier $supplier): Supplier
    {
        return $supplier->refresh()->load(['documents', 'entitlementRequests:id,supplier_id,status,amount,approved_amount']);
    }

    private function validated(Request $request, ?Supplier $existing): array
    {
        // A tax number belongs to one supplier: an invoice is matched to its
        // supplier by it, so two records sharing one could not be told apart.
        $unique = fn (string $column) => Rule::unique('suppliers', $column)->ignore($existing?->id)->withoutTrashed();
        $messages = [
            'commercialRegistration.unique' => 'Another business partner already has this commercial registration.',
            'vatNumber.unique' => 'Another business partner already has this VAT number.',
        ];

        // Every new partner is classified by whoever adds it - never guessed
        // from what it does (Part II 10).
        $request->validate(
            ['partnerType' => [$existing ? 'sometimes' : 'required', Rule::in(Supplier::TYPES)]],
            ['partnerType.required' => 'Choose the business partner type.'],
        );
        $type = $request->input('partnerType') ?? $existing?->partner_type;
        // Add Business Partner (or a change to a typed partner) is checked as
        // its type asks. The short window inside the invoice forms ("brief")
        // asks only for the basics, as it always has, but still for the type.
        $typed = $request->has('partnerType') && ! $request->boolean('brief');

        // On a change, a field is checked only when sent; a required one may not be emptied.
        $need = fn (bool $required) => $existing ? ($required ? ['sometimes', 'required'] : ['nullable']) : ($required ? ['required'] : ['nullable']);

        $common = [
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:255'],
            'notes' => ['nullable', 'string', 'max:500'],
            'address' => ['nullable', 'string', 'max:500'],
            'status' => ['sometimes', Rule::in(Supplier::STATUSES)],
        ];

        if (! $typed) {
            $data = $request->validate([
                'name' => [...$need(true), 'string', 'max:255'],
                'category' => [...$need(true), 'string', 'max:60'],
                'commercialRegistration' => ['nullable', 'string', 'max:30', $unique('commercial_registration')],
                'taxIdentificationNumber' => ['nullable', 'string', 'max:30'],
                'vatNumber' => ['nullable', 'string', 'max:30', $unique('vat_number')],
                'bank' => ['nullable', 'string', 'max:80'],
                'accountNumber' => ['nullable', 'string', 'max:40'],
                'iban' => ['nullable', 'string', 'max:40'],
                'swift' => ['nullable', 'string', 'max:20'],
                'accountHolderName' => ['nullable', 'string', 'max:150'],
                'communicationLanguage' => ['nullable', 'string', 'max:60'],
                ...$common,
            ], $messages);
            if (! $existing) {
                $data['partnerType'] = $type;
            }

            return Keys::snake($data);
        }

        $rules = match ($type) {
            Supplier::CSR => [
                'category' => [...$need(true), 'string', 'max:60'],
                'name' => [...$need(true), 'string', 'max:255'],
                'bank' => [...$need(true), 'string', 'max:80'],
                'accountHolderName' => [...$need(true), 'string', 'max:150'],
                'accountNumber' => [...$need(true), 'string', 'max:40'],
                'iban' => ['nullable', 'string', 'max:40'],
            ],
            Supplier::GOVERNMENT => [
                'name' => [...$need(true), 'string', 'max:255'],
                'bank' => ['nullable', 'string', 'max:80'],
                'accountNumber' => ['nullable', 'string', 'max:40'],
                'iban' => ['nullable', 'string', 'max:40'],
                'swift' => ['nullable', 'string', 'max:20'],
            ],
            default => [
                'category' => [...$need(true), 'string', 'max:60'],
                'name' => [...$need(true), 'string', 'max:255'],
                'commercialRegistration' => ['nullable', 'string', 'max:30', $unique('commercial_registration')],
                'taxIdentificationNumber' => ['nullable', 'string', 'max:30'],
                'vatNumber' => ['nullable', 'string', 'max:30', $unique('vat_number')],
                'bank' => [...$need(true), 'string', 'max:80'],
                'accountNumber' => [...$need(true), 'string', 'max:40'],
                'iban' => [...$need(true), 'string', 'max:40'],
                'swift' => ['nullable', 'string', 'max:20'],
                'accountHolderName' => [...$need(true), 'string', 'max:150'],
                'communicationLanguage' => [...$need(true), 'string', 'max:60'],
            ],
        };

        $data = $request->validate([...$rules, ...$common], $messages);
        $data['partnerType'] = $type;

        // What the type does not ask for is not kept: a partner moved from
        // Supplier to Government keeps no CR, TIN or VAT number of its old kind.
        $all = ['category', 'commercialRegistration', 'taxIdentificationNumber', 'vatNumber', 'iban', 'swift', 'accountHolderName', 'communicationLanguage'];
        foreach (array_diff($all, array_keys($rules)) as $field) {
            $data[$field] = null;
        }

        return Keys::snake($data);
    }
}
