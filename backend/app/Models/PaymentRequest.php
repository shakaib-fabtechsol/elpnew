<?php

namespace App\Models;

use App\Services\Permissions\Access;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A payment request: a business partner's invoice raised for payment
 * (GIN-2026-001, chased as REQ 4/2026 while it is in flight).
 *
 * The route depends on who raised it, not on its value:
 *   Employee -> Accountant -> Finance Manager -> Payment
 *   Admin    -> Finance Manager -> Payment          (never the accountant)
 */
class PaymentRequest extends Model
{
    public const STATUSES = ['draft', 'submitted', 'accountant', 'finance', 'returned', 'rejected', 'approved', 'partiallyPaid', 'paid'];

    public const STATUS_LABELS = [
        'draft' => 'Draft',
        'submitted' => 'Submitted',
        'accountant' => 'Under Accountant Review',
        'finance' => 'Under Finance Manager Review',
        'returned' => 'Returned for Correction',
        'rejected' => 'Rejected',
        'approved' => 'Approved for Payment',
        'partiallyPaid' => 'Partially Paid',
        'paid' => 'Paid',
    ];

    /** What the partners keep to themselves: these never pass the accountant. */
    public const PARTNER_ONLY_TYPES = ['partner', 'employee', 'advances-loans'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'invoice_date' => 'date:Y-m-d',
            'no_invoice' => 'boolean',
            'duplicates' => 'array',
            'vat_recoverable' => 'boolean',
        ];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PaymentRequestLine::class)->orderBy('position')->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(PaymentRequestPayment::class)->orderBy('paid_on')->orderBy('id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(PaymentRequestEvent::class)->orderBy('id');
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Where a request raised by this kind of person goes first. */
    public static function firstReviewFor(string $creatorRole): string
    {
        return $creatorRole === 'admin' ? 'finance' : 'accountant';
    }

    public function net(): float
    {
        return round((float) $this->lines->sum(fn (PaymentRequestLine $line) => $line->amount_before_tax), 3);
    }

    public function tax(): float
    {
        return round((float) $this->lines->sum(fn (PaymentRequestLine $line) => $line->tax_amount), 3);
    }

    public function total(): float
    {
        return round($this->net() + $this->tax(), 3);
    }

    public function paid(): float
    {
        return round((float) $this->payments->sum(fn (PaymentRequestPayment $payment) => $payment->amount), 3);
    }

    /** What was approved for payment (Part IV 13.12): all that was asked unless less was approved. */
    public function approvedAmount(): float
    {
        return $this->approved_amount !== null ? round((float) $this->approved_amount, 3) : $this->total();
    }

    /** What is still to be paid of the approved amount: payments never go past it. */
    public function outstanding(): float
    {
        return round(max(0, $this->approvedAmount() - $this->paid()), 3);
    }

    /** Raised by an admin, or for what only the partners see: read on Pending Disbursements. */
    public function skipsAccountant(): bool
    {
        return $this->creator_role === 'admin'
            || $this->lines->contains(fn (PaymentRequestLine $line) => in_array($line->type_key, self::PARTNER_ONLY_TYPES, true));
    }

    /**
     * The requests a person may read: everything for whoever decides, pays or
     * sees the whole firm; their own otherwise.
     */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if (Access::seesEveryone($user) || Access::allows($user, 'paymentRequests.approve', 'paymentRequests.reject', 'paymentRequests.pay')) {
            return $query;
        }

        return $query->where('created_by', $user->id);
    }
}
