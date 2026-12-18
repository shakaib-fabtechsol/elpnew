<?php

namespace App\Models;

use App\Enums\RequestStatus;
use App\Support\Numbering;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A business partner: a Vendor (suppliers and service providers), a CSR
 * Partner or a Government entity. Numbered BP-0002.
 */
class Supplier extends Model
{
    use SoftDeletes;

    public const STATUSES = ['Active', 'Inactive'];

    public const VENDOR = 'Vendor';

    public const CSR = 'CSR Partner';

    public const GOVERNMENT = 'Government';

    public const TYPES = [self::VENDOR, self::CSR, self::GOVERNMENT];

    /**
     * The papers each kind of partner is asked for (Add Business Partner,
     * step 1), the required ones first. A Vendor's list is the sheet's; a CSR
     * partner and a government entity are asked only for what backs the
     * details their step 2 holds - the bank account. Every kind may also file
     * its logo or photo (optional), shown in place of its category icon.
     */
    public const DOCUMENT_TYPES = [
        self::VENDOR => [
            'Commercial Registration', 'Tax Registration Certificate', 'VAT Certificate', 'Bank Account Confirmation',
            'Civil ID', 'Passport', 'Power of Attorney', 'Employment Contract', 'Logo',
        ],
        self::CSR => ['Bank Account Confirmation', 'Logo'],
        self::GOVERNMENT => ['Bank Account Confirmation', 'Logo'],
    ];

    public const REQUIRED_DOCUMENTS = [
        self::VENDOR => ['Commercial Registration'],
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
            $supplier->supplier_no ??= Numbering::code('BP', 4);
            $supplier->partner_type ??= self::VENDOR;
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
