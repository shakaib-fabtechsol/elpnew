<?php

namespace App\Models;

use App\Models\Concerns\HasPermanentId;
use App\Support\Numbering;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A client of the firm: an individual, a company or another entity.
 *
 * The papers a client must have depend on its type (the client's Clients
 * sheet 5, "Documents by Client Type"); whether they are all there, any is
 * running out or has run out, and whether the client has a contract and a
 * power of attorney, are worked out here for the list and its cards.
 */
class Client extends Model
{
    // Every change to the profile is kept (Part II 8).
    use Concerns\LogsProfileChanges;

    use HasPermanentId, SoftDeletes;

    public const TYPES = ['Individual', 'Company', 'Other Entity'];

    public const CONTRACT_TYPES = ['Standing Agreement', 'Matter-Specific Agreement', 'No Contract Currently'];

    public const POA_STATUSES = ['Available', 'Not Available'];

    public const BRANCHES = ['All Branches', 'Muscat', 'Salalah'];

    public const LANGUAGES = ['Arabic', 'English'];

    /** The steps of Add New Client, in order. */
    public const STEPS = ['conflict', 'documents', 'information', 'billing', 'contracts', 'poa'];

    /** Papers each type of client must have (sheet 5). */
    public const REQUIRED_DOCUMENTS = [
        'Individual' => ['Identity Card', 'Power of Attorney', 'Contract', 'Bank Account Confirmation Letter'],
        'Company' => ['Commercial Registration', 'Power of Attorney', 'Chamber of Commerce Certificate', 'Tax Certificate', 'VAT Certificate', 'Contract', 'Bank Account Confirmation Letter'],
        'Other Entity' => ['Commercial Registration', 'Power of Attorney', 'Contract', 'Bank Account Confirmation Letter'],
    ];

    /** Every paper a client can have filed. */
    public const DOCUMENT_TYPES = ['Profile Photo', 'Company Logo', 'Entity Logo', 'Identity Card', 'Passport', 'Commercial Registration', 'Power of Attorney', 'Chamber of Commerce Certificate', 'Tax Certificate', 'VAT Certificate', 'Contract', 'Bank Account Confirmation Letter', 'Other'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'registration_date' => 'date:Y-m-d',
            'reference_expiry' => 'date:Y-m-d',
            'vat_expiry' => 'date:Y-m-d',
            'tin_expiry' => 'date:Y-m-d',
            'poa_expiry' => 'date:Y-m-d',
            'inactive_since' => 'date:Y-m-d',
            'languages' => 'array',
            'emails' => 'array',
            'phones' => 'array',
            'conflict_check' => 'array',
            'steps_done' => 'array',
            'notify_email' => 'boolean',
            'notify_whatsapp' => 'boolean',
            'vat_registered' => 'boolean',
        ];
    }

    public function documents(): HasMany
    {
        return $this->hasMany(ClientDocument::class);
    }

    public function contracts(): HasMany
    {
        return $this->hasMany(ClientContract::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(ClientInvoice::class);
    }

    /** Made inactive or active again: why, by whom and when, newest first. */
    public function statusEvents(): HasMany
    {
        return $this->hasMany(ClientStatusEvent::class)->orderByDesc('id');
    }

    /** Possible conflicts of interest sent for a lawyer's review, newest first (Part II 7). */
    public function conflictChecks(): HasMany
    {
        return $this->hasMany(ConflictCheck::class)->orderByDesc('id');
    }

    /**
     * What is still open for this client, to be weighed before it is made
     * inactive (Part II 7.1): active cases, invoices not fully paid, contracts
     * and a power of attorney still in force. Nothing here is changed by
     * deactivating - the records stay exactly as they are.
     *
     * @return list<array{key: string, label: string, count: int, detail: string}>
     */
    public function openCommitments(): array
    {
        $today = now()->toDateString();
        $unpaid = $this->invoices()->get()->filter(fn ($invoice) => $invoice->unpaid() > 0.0005);
        $contracts = $this->contracts()->where(fn ($q) => $q->whereNull('expiry_date')->orWhere('expiry_date', '>=', $today))->count();
        $poa = $this->poa_status === 'Available' && (! $this->poa_expiry || $this->poa_expiry->toDateString() >= $today) ? 1 : 0;
        // Cases are not kept in SADEED yet (see ClientController::cases).
        $cases = 0;

        return array_values(array_filter([
            $cases ? ['key' => 'cases', 'label' => $cases === 1 ? 'Active case' : 'Active cases', 'count' => $cases, 'detail' => ''] : null,
            $unpaid->isNotEmpty() ? [
                'key' => 'invoices',
                'label' => $unpaid->count() === 1 ? 'Outstanding invoice' : 'Outstanding invoices',
                'count' => $unpaid->count(),
                'detail' => number_format($unpaid->sum(fn ($invoice) => $invoice->unpaid()), 3).' OMR unpaid',
            ] : null,
            $contracts ? ['key' => 'contracts', 'label' => $contracts === 1 ? 'Valid contract' : 'Valid contracts', 'count' => $contracts, 'detail' => ''] : null,
            $poa ? ['key' => 'poa', 'label' => 'Valid power of attorney', 'count' => 1, 'detail' => $this->poa_expiry ? 'Valid until '.$this->poa_expiry->format('d M Y') : ''] : null,
        ]));
    }

    public function firmBankAccount(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class);
    }

    /** The name it is known by: English where there is one, else Arabic. */
    public function displayName(): string
    {
        return (string) ($this->name_en ?: $this->name_ar);
    }

    /** @return list<string> */
    public function requiredDocuments(): array
    {
        return self::REQUIRED_DOCUMENTS[$this->type] ?? [];
    }

    /**
     * Where the client's papers stand: how many of the required ones are on
     * file, which are missing, and whether any is running out or has run out.
     *
     * @return array{required:int, filed:int, missing:list<string>, expiring:int, expired:int, state:string}
     */
    public function documentState(): array
    {
        // Only the current copies count: a replaced one is an earlier version (Part II 9).
        $papers = ($this->relationLoaded('documents') ? $this->documents : $this->documents()->get())
            ->filter(fn ($paper) => $paper->replaced_by_id === null);
        $required = $this->requiredDocuments();
        // An individual's identity paper may be the passport.
        $has = fn (string $type) => $papers->contains('type', $type)
            || ($type === 'Identity Card' && $papers->contains('type', 'Passport'));
        $missing = array_values(array_filter($required, fn ($type) => ! $has($type)));

        $today = CarbonImmutable::today();
        $soon = $today->addDays(FirmProfile::expiryReminderDays());
        // The latest paper of each type is the one that counts.
        $latest = $papers->sortByDesc('uploaded_at')->unique('type')->filter(fn ($paper) => $paper->expiry);
        $expired = $latest->filter(fn ($paper) => $paper->expiry->lt($today))->count();
        $expiring = $latest->filter(fn ($paper) => $paper->expiry->gte($today) && $paper->expiry->lte($soon))->count();

        return [
            'required' => count($required),
            'filed' => count($required) - count($missing),
            'missing' => $missing,
            'expiring' => $expiring,
            'expired' => $expired,
            // As the list shows it: Complete, Expiring Soon, Expired or Incomplete.
            'state' => match (true) {
                $missing !== [] => 'Incomplete',
                $expired > 0 => 'Expired',
                $expiring > 0 => 'Expiring Soon',
                default => 'Complete',
            },
        ];
    }

    /** Whether the client has a contract with the firm. */
    public function hasContract(): bool
    {
        if ($this->contract_type === 'No Contract Currently') {
            return false;
        }

        return $this->relationLoaded('contracts') ? $this->contracts->isNotEmpty() : $this->contracts()->exists();
    }

    /** Whether the firm holds the client's power of attorney. */
    public function hasPoa(): bool
    {
        return $this->poa_status === 'Available' && filled($this->poa_no);
    }

    /**
     * Where the client's contract stands (Part II 6): Missing when there is
     * none, Expired when none is in force any more, Expiring Soon when every
     * one in force runs out within the warning, else Valid. A contract whose
     * case is closed is no longer in force; one with no expiry never lapses.
     * A client may be registered without one - this only says so.
     *
     * @return array{state: string, expiry: ?string}
     */
    public function contractState(): array
    {
        if (! $this->hasContract()) {
            return ['state' => 'Missing', 'expiry' => null];
        }
        $contracts = $this->relationLoaded('contracts') ? $this->contracts : $this->contracts()->get();
        $today = CarbonImmutable::today();
        $open = $contracts->filter(fn (ClientContract $contract) => $contract->case_closed_at === null);
        $inForce = $open->filter(fn (ClientContract $contract) => ! $contract->expiry_date || $contract->expiry_date->gte($today));
        if ($inForce->isEmpty()) {
            $last = $contracts->max(fn (ClientContract $contract) => ($contract->expiry_date ?? $contract->case_closed_at)?->format('Y-m-d'));

            return ['state' => 'Expired', 'expiry' => $last];
        }
        if ($inForce->contains(fn (ClientContract $contract) => ! $contract->expiry_date)) {
            return ['state' => 'Valid', 'expiry' => null];
        }
        $last = $inForce->max(fn (ClientContract $contract) => $contract->expiry_date->format('Y-m-d'));

        return ['state' => self::expiryState($last), 'expiry' => $last];
    }

    /**
     * Where the client's power of attorney stands (Part II 6): Missing,
     * Expired, Expiring Soon or Valid - one with no expiry stays Valid.
     *
     * @return array{state: string, expiry: ?string}
     */
    public function poaState(): array
    {
        if (! $this->hasPoa()) {
            return ['state' => 'Missing', 'expiry' => null];
        }
        $expiry = $this->poa_expiry?->format('Y-m-d');

        return ['state' => $expiry ? self::expiryState($expiry) : 'Valid', 'expiry' => $expiry];
    }

    /** Expired, Expiring Soon or Valid, for a paper running out on this day. */
    private static function expiryState(string $date): string
    {
        $today = CarbonImmutable::today();

        return match (true) {
            $date < $today->format('Y-m-d') => 'Expired',
            $date <= $today->addDays(FirmProfile::expiryReminderDays())->format('Y-m-d') => 'Expiring Soon',
            default => 'Valid',
        };
    }

    /** What the next client's number will be (CL0001, CL0002 ...), without taking it. */
    public static function nextNumber(): string
    {
        return Numbering::peek('CL');
    }
}
