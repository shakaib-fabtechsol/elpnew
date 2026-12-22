<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ClientContractResource;
use App\Http\Resources\ClientDocumentResource;
use App\Http\Resources\ClientResource;
use App\Models\Client;
use App\Models\ClientContract;
use App\Models\ClientDocument;
use App\Models\ConflictCheck;
use App\Models\Notice;
use App\Models\User;
use App\Services\Documents\Standard\ClientPaperReader;
use App\Services\Documents\Standard\OcrUnavailable;
use App\Services\Duplicates\DuplicateFinder;
use App\Services\Permissions\Access;
use App\Support\Numbering;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Clients (the client's Clients sheets, December 2026).
 *
 *   GET    /clients                  the list, with what its cards count
 *   POST   /clients/conflict-check   step 1 of Add New Client (Part II 7)
 *   GET    /clients/{id}/conflict-checks              possible conflicts sent for review
 *   POST   /clients/{id}/conflict-checks/{check}/review  cleared or flagged by an authorised lawyer
 *   POST   /clients                  Finish: the client, its contract and POA
 *   GET    /clients/{id}             one client, with papers and contracts
 *   PATCH  /clients/{id}             any of its details
 *   DELETE /clients/{id}             cancels the client (kept, findable)
 *
 *   GET    /clients/{id}/cases       the client's cases (Cases window)
 *   GET    /clients/{id}/invoices    the client's invoices (Client Invoices window)
 *
 * Papers and contracts have their own routes, so a paper is filed the moment
 * it is uploaded on a saved client.
 */
class ClientController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return ClientResource::collection(Client::with(['documents', 'contracts.document', 'invoices'])->orderByDesc('id')->get());
    }

    public function show(Client $client): ClientResource
    {
        return new ClientResource($client->load(['documents', 'contracts.document', 'firmBankAccount', 'invoices']));
    }

    public function nextNumber(): JsonResponse
    {
        return response()->json(['data' => ['clientNo' => Client::nextNumber()]]);
    }

    public function store(Request $request, DuplicateFinder $finder): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate($this->rules($request, null));

        // Checked again on saving, on everything entered (Part II 7): a
        // possible conflict is saved only once the person adding has seen it,
        // and is then sent to an authorised lawyer for review.
        $query = [
            'nameAr' => $data['nameAr'] ?? null, 'nameEn' => $data['nameEn'] ?? null, 'reference' => $data['referenceNo'] ?? null,
            'vatNo' => $data['vatNo'] ?? null, 'tin' => $data['tin'] ?? null, 'emails' => $data['emails'] ?? [], 'phones' => $data['phones'] ?? [],
        ];
        $matches = $this->conflicts($finder, $query, null);
        if ($matches && ! ($data['conflictCheck']['acknowledged'] ?? false)) {
            return response()->json([
                'message' => 'Possible duplicate or conflict of interest found. Review the matches before saving.',
                'errors' => ['conflictCheck' => ['Possible duplicate or conflict of interest found.']],
                'matches' => $matches,
            ], 422);
        }

        $client = DB::transaction(function () use ($data, $request, $matches, $query) {
            $client = Client::create([
                ...$this->columns($data),
                'client_no' => Numbering::record('CL'),
                'registration_date' => $data['registrationDate'] ?? now()->format('Y-m-d'),
                'status' => 'Active',
                'steps_done' => Client::STEPS,
                'created_by' => $request->user()->id,
            ]);
            if ($matches) {
                $check = $client->conflictChecks()->create([
                    'query' => array_filter($query),
                    'matches' => $matches,
                    'status' => ConflictCheck::PENDING,
                    'requested_by' => $request->user()->id,
                ]);
                $client->update(['conflict_check' => ['result' => 'review', 'checkId' => $check->id, 'checkedAt' => now()->toIso8601String()]]);
                // Part II 12: the review waits with whoever may decide it.
                Notice::send(
                    User::query()->with('employee')->get()->filter(fn (User $user) => Access::allows($user, 'clients.approve')),
                    'client-conflict-review',
                    Str::limit('Possible conflict of interest: '.$client->displayName(), 157),
                    'Client '.$client->client_no.' was added with '.count($matches).' possible match(es). Review and clear or flag it.',
                    '/clients/'.$client->id,
                );
            }
            if (($data['contractType'] ?? null) !== 'No Contract Currently' && filled($data['contract']['name'] ?? null)) {
                $client->contracts()->create($this->contractColumns([
                    // A matter-specific agreement is a contract for one case.
                    'kind' => $data['contractType'] === 'Matter-Specific Agreement' ? 'Case-Specific' : 'General',
                    ...$data['contract'],
                ]));
            }

            return $client;
        });

        return (new ClientResource($client->load(['documents', 'contracts.document', 'firmBankAccount', 'invoices'])))->response()->setStatusCode(201);
    }

    public function update(Request $request, Client $client): ClientResource
    {
        Gate::authorize('manage');
        $data = $request->validate($this->rules($request, $client));
        $columns = $this->columns($data);
        // A check sent for review keeps its link and decision; an edit's own step does not replace it.
        if (isset($client->conflict_check['checkId'])) {
            unset($columns['conflict_check']);
        }
        $changing = array_key_exists('status', $data) && $data['status'] !== $client->status;
        if ($changing) {
            // Made inactive or active again only with a reason, kept with who and when (Part II 7.1, 7.2).
            $reason = trim((string) $request->input('statusReason', ''));
            if ($reason === '') {
                throw ValidationException::withMessages(['statusReason' => 'Give the reason for '.($data['status'] === 'Inactive' ? 'deactivating' : 'reactivating').' this client.']);
            }
        }
        if (array_key_exists('status', $data)) {
            $columns['status'] = $data['status'];
            $columns['inactive_since'] = $data['status'] === 'Inactive' ? ($client->inactive_since ?? now()->format('Y-m-d')) : null;
        }
        DB::transaction(function () use ($client, $columns, $changing, $data, $request) {
            if ($changing) {
                $client->statusEvents()->create([
                    'from_status' => $client->status,
                    'to_status' => $data['status'],
                    'reason' => trim((string) $request->input('statusReason')),
                    'warnings' => $data['status'] === 'Inactive' ? $client->openCommitments() : null,
                    'user_id' => $request->user()->id,
                    'by_name' => $request->user()->name,
                ]);
            }
            $client->update($columns);
        });

        return new ClientResource($client->load(['documents', 'contracts.document', 'firmBankAccount', 'invoices']));
    }

    /**
     * Before a client is made inactive (Part II 7.1): what is still open for
     * them, to warn of, and their status history (7.2).
     *
     *   { open: [{ key, label, count, detail }], history: [{ from, to, reason, by, at }] }
     */
    public function statusCheck(Client $client): JsonResponse
    {
        return response()->json(['data' => [
            'open' => $client->openCommitments(),
            'history' => $client->statusEvents()->get()->map->toRow()->all(),
        ]]);
    }

    public function destroy(Client $client): JsonResponse
    {
        Gate::authorize('manage');
        $client->delete();

        return response()->json(null, 204);
    }

    /**
     * Step 1: is the firm free to act? Clients already on record (or that
     * were, and were cancelled) with the same identifier or the same or a
     * near name in Arabic or English, and parties named on other clients'
     * contracts (Part II 7). Opponents of cases are matched once the Cases
     * module keeps them.
     *
     *   { result: none | previous, matches: [...], client: first client match, checkedAt }
     */
    public function conflictCheck(Request $request, DuplicateFinder $finder): JsonResponse
    {
        $data = $request->validate([
            'nameAr' => ['nullable', 'string', 'max:200', 'required_without_all:nameEn,reference'],
            'nameEn' => ['nullable', 'string', 'max:200'],
            'reference' => ['nullable', 'string', 'max:40'],
            'vatNo' => ['nullable', 'string', 'max:40'],
            'tin' => ['nullable', 'string', 'max:40'],
            'emails' => ['nullable', 'array'],
            'emails.*' => ['nullable', 'string', 'max:120'],
            'phones' => ['nullable', 'array'],
            'phones.*' => ['nullable', 'string', 'max:30'],
            'exceptId' => ['nullable', 'integer'],
        ]);
        $matches = $this->conflicts($finder, $data, $data['exceptId'] ?? null);
        $client = collect($matches)->firstWhere('kind', 'client');

        return response()->json(['data' => [
            'result' => $matches ? 'previous' : 'none',
            'matches' => $matches,
            'client' => $client,
            'checkedAt' => now()->toIso8601String(),
        ]]);
    }

    /** Possible conflicts: clients on record first, then related parties. */
    private function conflicts(DuplicateFinder $finder, array $input, ?int $exceptId): array
    {
        return [...$finder->clients($input, $exceptId), ...$finder->relatedParties($input, $exceptId)];
    }

    /**
     * A client's conflict of interest checks sent for review, newest first,
     * and whether the person asking may decide them (Part II 7).
     */
    public function conflictChecks(Request $request, Client $client): JsonResponse
    {
        return response()->json([
            'data' => $client->conflictChecks()->with(['requester:id,name', 'reviewer:id,name'])->get()->map->toRow(),
            'meta' => ['canReview' => Gate::allows('permission', 'clients.approve')],
        ]);
    }

    /**
     * An authorised lawyer's decision on a possible conflict (Part II 7):
     * cleared - the firm may act - or flagged, with a note. Who may decide
     * is the Clients "approve" permission (management by default, given to
     * a lawyer in System Permissions).
     */
    public function reviewConflict(Request $request, Client $client, ConflictCheck $check): JsonResponse
    {
        Gate::authorize('permission', 'clients.approve');
        abort_unless($check->client_id === $client->id, 404);
        $data = $request->validate([
            'decision' => ['required', Rule::in([ConflictCheck::CLEARED, ConflictCheck::FLAGGED])],
            'note' => [Rule::requiredIf($request->input('decision') === ConflictCheck::FLAGGED), 'nullable', 'string', 'max:1000'],
        ]);
        $check->update([
            'status' => $data['decision'],
            'note' => $data['note'] ?? null,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ]);
        // The client's list row shows the latest decision (Clients filter "Conflict Review").
        if (($client->conflict_check['checkId'] ?? null) === $check->id) {
            $client->update(['conflict_check' => [...$client->conflict_check, 'result' => $data['decision'], 'reviewedAt' => now()->toIso8601String()]]);
        }
        $requester = $check->requester;
        if ($requester && $requester->id !== $request->user()->id) {
            Notice::send(
                [$requester],
                'client-conflict-decided',
                Str::limit('Conflict check '.$data['decision'].': '.$client->displayName(), 157),
                $data['decision'] === ConflictCheck::FLAGGED ? ($data['note'] ?? null) : 'The firm may act for this client.',
                '/clients/'.$client->id,
            );
        }

        return response()->json(['data' => $check->load(['requester:id,name', 'reviewer:id,name'])->toRow()]);
    }

    /**
     * A client's paper read into Add New Client's fields, without AI: a
     * commercial registration, a power of attorney, an identity card or a
     * passport. Nothing is saved.
     */
    public function readPaper(Request $request, ClientPaperReader $reader): JsonResponse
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

    /* ------------------------------------------------------------ papers */

    public function storeDocument(Request $request, Client $client): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([
            'type' => ['required', Rule::in(Client::DOCUMENT_TYPES)],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'documentNumber' => ['nullable', 'string', 'max:60'],
            'expiry' => ['nullable', 'date_format:Y-m-d'],
            // Replace (Part II 9): the copy this one takes the place of, kept as an earlier version.
            'replaces' => ['nullable', 'integer'],
        ]);
        $replaced = ClientDocument::toReplace($client->documents(), $data['replaces'] ?? null, $data['type']);
        $file = $request->file('file');
        $document = $client->documents()->create([
            'type' => $data['type'],
            'document_number' => $data['documentNumber'] ?? null,
            'file_name' => $file->getClientOriginalName(),
            'file_path' => $file->store('clients/'.$client->id.'/documents', 'local'),
            'file_size' => $file->getSize(),
            'mime_type' => $file->getMimeType(),
            'expiry' => $data['expiry'] ?? null,
            'uploaded_at' => now(),
            'uploaded_by' => $request->user()->id,
        ]);
        $replaced?->replaceWith($document);
        // A contract's copy, filed after the contract was entered: it is the
        // copy of the latest contract that has none yet.
        if ($data['type'] === 'Contract') {
            $client->contracts()->whereNull('document_id')->latest('id')->first()?->update(['document_id' => $document->id]);
        }

        return (new ClientDocumentResource($document))->response()->setStatusCode(201);
    }

    public function downloadDocument(Client $client, ClientDocument $document): StreamedResponse
    {
        abort_unless($document->client_id === $client->id && $document->file_path, 404);

        return Storage::disk('local')->download($document->file_path, $document->file_name);
    }

    public function destroyDocument(Client $client, ClientDocument $document): JsonResponse
    {
        Gate::authorize('manage');
        abort_unless($document->client_id === $client->id, 404);
        Storage::disk('local')->delete($document->file_path);
        $document->delete();

        return response()->json(null, 204);
    }

    /* ------------------------------------------------------------ contracts */

    public function storeContract(Request $request, Client $client): JsonResponse
    {
        Gate::authorize('manage');
        $data = $request->validate([...$this->contractRules(), 'file' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240']]);
        $columns = $this->contractColumns($data);
        if ($file = $request->file('file')) {
            $columns['document_id'] = $client->documents()->create([
                'type' => 'Contract',
                'document_number' => $data['contractNo'] ?? null,
                'file_name' => $file->getClientOriginalName(),
                'file_path' => $file->store('clients/'.$client->id.'/documents', 'local'),
                'file_size' => $file->getSize(),
                'mime_type' => $file->getMimeType(),
                'expiry' => $data['expiryDate'] ?? null,
                'uploaded_at' => now(),
                'uploaded_by' => $request->user()->id,
            ])->id;
        }
        $contract = $client->contracts()->create($columns);

        return (new ClientContractResource($contract->load('document')))->response()->setStatusCode(201);
    }

    public function updateContract(Request $request, Client $client, ClientContract $contract): ClientContractResource
    {
        Gate::authorize('manage');
        abort_unless($contract->client_id === $client->id, 404);
        $contract->update($this->contractColumns($request->validate($this->contractRules())));

        return new ClientContractResource($contract->load('document'));
    }

    public function destroyContract(Client $client, ClientContract $contract): JsonResponse
    {
        Gate::authorize('manage');
        abort_unless($contract->client_id === $client->id, 404);
        $contract->delete();

        return response()->json(null, 204);
    }

    /* ------------------------------------------------- cases and invoices */

    /**
     * The client's cases, for the Cases window. Cases are not kept in SADEED
     * yet, so the list is empty until the Cases module is; the window counts
     * its cards from these rows. Each row, once there are some:
     *
     *   id, fileNo, subject, caseNo, court, opponent,
     *   registrationDate (Y-m-d),
     *   stage   Pre-Litigation | Primary | Appeal | Supreme | Execution
     *   status  Active | Closed
     *
     * meta.executionOrders counts the client's execution orders (the
     * window's Execution card), which are not cases of their own.
     */
    public function cases(Client $client): JsonResponse
    {
        return response()->json(['data' => [], 'meta' => ['clientNo' => $client->client_no, 'executionOrders' => 0]]);
    }

    /**
     * The client's invoices, for the Client Invoices window, newest first.
     * Each row: id, invoiceNo, description, fileNo, opponent, stage, reason
     * (the case it was raised on), invoiceDate, dueDate (Y-m-d), amount and
     * unpaid (OMR, 3 decimals) - a part-paid invoice is unpaid, for its
     * outstanding balance.
     */
    public function invoices(Client $client): JsonResponse
    {
        $rows = $client->invoices()->orderByDesc('invoice_date')->orderByDesc('id')->get()
            ->each(fn ($invoice) => $invoice->setRelation('client', $client))
            ->map->toRow();

        return response()->json(['data' => $rows, 'meta' => ['clientNo' => $client->client_no]]);
    }

    /* ------------------------------------------------------------ helpers */

    /**
     * The sheets' required fields (marked *): on Finish all of them; on an
     * edit, only the ones sent.
     */
    private function rules(Request $request, ?Client $client): array
    {
        $creating = $client === null;
        $type = $request->input('type', $client?->type);
        $vat = $request->has('vatRegistered') ? $request->boolean('vatRegistered') : (bool) $client?->vat_registered;
        $poa = $request->input('poaStatus', $client?->poa_status);
        $req = fn (bool $when = true) => $creating && $when ? 'required' : 'sometimes';
        $business = $type !== 'Individual';

        return [
            'type' => [$req(), Rule::in(Client::TYPES)],
            'registrationDate' => ['nullable', 'date_format:Y-m-d'],
            'nameAr' => [$req(), 'string', 'max:200'],
            'nameEn' => ['sometimes', 'nullable', 'string', 'max:200'],
            'referenceNo' => [$req(), 'string', 'max:40'],
            'referenceExpiry' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'languages' => [$req(), 'array', $creating ? 'min:1' : 'min:0'],
            'languages.*' => [Rule::in(Client::LANGUAGES)],
            'emails' => ['sometimes', 'array'],
            'emails.*' => ['email', 'max:120'],
            'phones' => ['sometimes', 'array'],
            'phones.*' => ['string', 'max:30'],
            'notifyEmail' => ['sometimes', 'boolean'],
            'notifyWhatsapp' => ['sometimes', 'boolean'],
            'vatRegistered' => [$req(), 'boolean'],
            'vatNo' => [$req($vat), 'nullable', 'string', 'max:40'],
            'vatExpiry' => [$req($vat), 'nullable', 'date_format:Y-m-d'],
            'tin' => [$req($business), 'nullable', 'string', 'max:40'],
            'tinExpiry' => [$req($business), 'nullable', 'date_format:Y-m-d'],
            'firmBankAccountId' => [$req(), 'nullable', 'integer', 'exists:firm_bank_accounts,id'],
            'bankName' => [$req(), 'nullable', 'string', 'max:80'],
            'accountNo' => [$req(), 'nullable', 'string', 'max:40'],
            'iban' => [$req(), 'nullable', 'string', 'max:40'],
            'accountWithIban' => [$req(), 'nullable', 'string', 'max:60'],
            'swift' => [$req(), 'nullable', 'string', 'max:20'],
            'paymentTermsDays' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:365'],
            'contractType' => [$req(), Rule::in(Client::CONTRACT_TYPES)],
            'contract' => ['sometimes', 'nullable', 'array'],
            ...collect($this->contractRules())->mapWithKeys(fn ($rule, $key) => ['contract.'.$key => $key === 'name'
                ? [$creating && $request->input('contractType') !== 'No Contract Currently' ? 'required' : 'nullable', 'string', 'max:200']
                : $rule])->all(),
            'poaStatus' => [$req(), Rule::in(Client::POA_STATUSES)],
            'poaNo' => [$req($poa === 'Available'), 'nullable', 'string', 'max:40'],
            'poaExpiry' => [$req($poa === 'Available'), 'nullable', 'date_format:Y-m-d'],
            'poaBranch' => [$req($poa === 'Available'), 'nullable', Rule::in(Client::BRANCHES)],
            'conflictCheck' => ['sometimes', 'nullable', 'array'],
            'status' => ['sometimes', Rule::in(['Active', 'Inactive'])],
        ];
    }

    /** The request's fields as the table's columns (only those sent). */
    private function columns(array $data): array
    {
        $map = [
            'type' => 'type', 'registrationDate' => 'registration_date', 'nameAr' => 'name_ar', 'nameEn' => 'name_en',
            'referenceNo' => 'reference_no', 'referenceExpiry' => 'reference_expiry', 'languages' => 'languages',
            'emails' => 'emails', 'phones' => 'phones', 'notifyEmail' => 'notify_email', 'notifyWhatsapp' => 'notify_whatsapp',
            'vatRegistered' => 'vat_registered', 'vatNo' => 'vat_no', 'vatExpiry' => 'vat_expiry', 'tin' => 'tin',
            'tinExpiry' => 'tin_expiry', 'firmBankAccountId' => 'firm_bank_account_id', 'bankName' => 'bank_name',
            'accountNo' => 'account_no', 'iban' => 'iban', 'accountWithIban' => 'account_with_iban', 'swift' => 'swift',
            'paymentTermsDays' => 'payment_terms_days',
            'contractType' => 'contract_type', 'poaStatus' => 'poa_status', 'poaNo' => 'poa_no', 'poaExpiry' => 'poa_expiry',
            'poaBranch' => 'poa_branch', 'conflictCheck' => 'conflict_check',
        ];
        $out = [];
        foreach ($map as $key => $column) {
            if (array_key_exists($key, $data)) {
                $out[$column] = $data[$key];
            }
        }
        // No VAT registration, no VAT number to keep.
        if (($out['vat_registered'] ?? null) === false) {
            $out['vat_no'] = null;
            $out['vat_expiry'] = null;
        }
        if (($out['poa_status'] ?? null) === 'Not Available') {
            $out['poa_no'] = null;
            $out['poa_expiry'] = null;
            $out['poa_branch'] = null;
        }

        return $out;
    }

    private function contractRules(): array
    {
        return [
            'kind' => ['nullable', Rule::in(ClientContract::KINDS)],
            'fileNo' => ['nullable', 'string', 'max:40'],
            'party' => ['nullable', 'string', 'max:200'],
            'caseClosedAt' => ['nullable', 'date_format:Y-m-d'],
            'name' => ['required', 'string', 'max:200'],
            'contractNo' => ['nullable', 'string', 'max:40'],
            'signingDate' => ['nullable', 'date_format:Y-m-d'],
            'effectiveDate' => ['nullable', 'date_format:Y-m-d'],
            'expiryDate' => ['nullable', 'date_format:Y-m-d'],
            'renewalType' => ['nullable', 'string', 'max:80'],
            'paymentTerms' => ['nullable', 'string', 'max:200'],
        ];
    }

    private function contractColumns(array $data): array
    {
        return [
            'kind' => $data['kind'] ?? 'General',
            'file_no' => $data['fileNo'] ?? null,
            'party' => $data['party'] ?? null,
            'case_closed_at' => $data['caseClosedAt'] ?? null,
            'name' => $data['name'],
            'contract_no' => $data['contractNo'] ?? null,
            'signing_date' => $data['signingDate'] ?? null,
            'effective_date' => $data['effectiveDate'] ?? null,
            'expiry_date' => $data['expiryDate'] ?? null,
            'renewal_type' => $data['renewalType'] ?? null,
            'payment_terms' => $data['paymentTerms'] ?? null,
        ];
    }
}
