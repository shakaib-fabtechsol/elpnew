<?php

namespace App\Models;

use App\Enums\RequestStatus;
use App\Support\Numbering;
use App\Models\Concerns\HasPermanentId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A business partner, classed explicitly as a Supplier, a Service Provider,
 * a CSR Partner or a Government entity (Part II 10) - never guessed from its
 * business activity. The class decides where it appears as a payee
 * (Financial Requests' Payee Type). Numbered BP0002.
 */
class Supplier extends Model
{
    use HasPermanentId, SoftDeletes;

    // Every change to the profile is kept (Part II 8).
    use Concerns\LogsProfileChanges;

    public const STATUSES = ['Active', 'Inactive'];

    public const SUPPLIER = 'Supplier';

    public const SERVICE_PROVIDER = 'Service Provider';

    public const CSR = 'CSR Partner';

    public const GOVERNMENT = 'Government';

    public const TYPES = [self::SUPPLIER, self::SERVICE_PROVIDER, self::CSR, self::GOVERNMENT];

    /** Suppliers and service providers are asked for the same details and papers. */
    public const TRADING = [self::SUPPLIER, self::SERVICE_PROVIDER];

    /**
     * The papers each kind of partner is asked for (Add Business Partner,
     * step 1), the required ones first. A supplier's and a service provider's
     * list is the sheet's Vendor list; a CSR
     * partner and a government entity are asked only for what backs the
     * details their step 2 holds - the bank account. Every kind may also file
     * its logo or photo (optional), shown in place of its category icon.
     */
    public const DOCUMENT_TYPES = [
        self::SUPPLIER => self::TRADING_PAPERS,
        self::SERVICE_PROVIDER => self::TRADING_PAPERS,
        self::CSR => ['Bank Account Confirmation', 'Logo'],
        self::GOVERNMENT => ['Bank Account Confirmation', 'Logo'],
    ];

    private const TRADING_PAPERS = [
        'Commercial Registration', 'Tax Registration Certificate', 'VAT Certificate', 'Bank Account Confirmation',
        'Civil ID', 'Passport', 'Power of Attorney', 'Employment Contract', 'Logo',
    ];

    public const REQUIRED_DOCUMENTS = [
        self::SUPPLIER => ['Commercial Registration'],
        self::SERVICE_PROVIDER => ['Commercial Registration'],
        self::CSR => [],
        self::GOVERNMENT => [],
    ];

    /** Requests named against a partner that are still to be paid. */
    public const PENDING = [RequestStatus::Pending, RequestStatus::Returned, RequestStatus::Approved];

    protected $guarded = ['id', 'supplier_no'];

    protected function casts(): array
    {
        return ['auto_registered' => 'boolean'];
    }

    protected static function booted(): void
    {
        static::creating(function (Supplier $supplier): void {
            $supplier->supplier_no ??= Numbering::record('BP');
            $supplier->partner_type ??= self::SUPPLIER;
        });
    }

    public function documents(): HasMany
    {
        return $this->hasMany(SupplierDocument::class)->orderBy('id');
    }

    /** The invoice claims that name this partner (medical, travel...). */
    public function entitlementRequests(): HasMany
    {
        return $this->hasMany(EntitlementRequest::class);
    }

    /** The supplier an invoice names: by VAT number first, then by name. */
    public static function matching(?string $vatNumber, string $name): ?self
    {
        return self::query()
            ->when($vatNumber, fn ($q) => $q->where('vat_number', $vatNumber))
            ->when(! $vatNumber, fn ($q) => $q->whereRaw('lower(name) = ?', [mb_strtolower($name)]))
            ->first()
            ?? self::query()->whereRaw('lower(name) = ?', [mb_strtolower($name)])->first();
    }
}
