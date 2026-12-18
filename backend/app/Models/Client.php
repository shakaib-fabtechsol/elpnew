<?php

namespace App\Models;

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
    use SoftDeletes;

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

    /** A paper this close to its expiry is "expiring soon". */
    public const EXPIRING_DAYS = 30;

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
        $papers = $this->relationLoaded('documents') ? $this->documents : $this->documents()->get();
        $required = $this->requiredDocuments();
        // An individual's identity paper may be the passport.
        $has = fn (string $type) => $papers->contains('type', $type)
            || ($type === 'Identity Card' && $papers->contains('type', 'Passport'));
        $missing = array_values(array_filter($required, fn ($type) => ! $has($type)));

        $today = CarbonImmutable::today();
        $soon = $today->addDays(self::EXPIRING_DAYS);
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

    /** The next client number: CL-0001, CL-0002 ... */
    public static function nextNumber(): string
    {
        $last = static::withTrashed()->where('client_no', 'like', 'CL-%')->orderByDesc('id')->value('client_no');
        $n = $last ? (int) substr($last, 3) + 1 : 1;

        return 'CL-'.str_pad((string) $n, 4, '0', STR_PAD_LEFT);
    }
}
