<?php

namespace App\Models;

use App\Casts\Money;
use App\Services\Permissions\Access;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A court fee payment (CF-2026-00001): money paid to a judicial authority on
 * a case's behalf. Pending until the finance manager approves it.
 */
class CourtFee extends Model
{
    /** The nine things a court is paid for (judicialData.js). */
    public const EXPENSE_TYPES = [
        'Lawsuit Filing Fees',
        'Supreme Court Deposit',
        'Petition Order Security Deposit',
        'Judicial Announcements',
        'Expert Fees',
        'Translation Expenses',
        'Document Expenses',
        'Prisoner Release Bail',
        'Execution Amount Payment',
    ];

    /** What the case costs besides the court's own charges: Litigation Expenses. */
    public const LITIGATION_TYPES = ['Expert Fees', 'Translation Expenses', 'Document Expenses'];

    public const CATEGORY = 'Judicial Authority Expenses';

    public const LEVELS = ['First Instance', 'Appeal', 'Supreme', 'Execution'];

    public const CASE_KINDS = [
        'Commercial Case', 'Civil Case', 'Labour Case', 'Criminal Case',
        'Real Estate Case', 'Administrative Case', 'Family / Personal Status Case',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'amount' => Money::class,
            'submitted_at' => 'datetime',
            'accountant_approved_at' => 'datetime',
            'finance_approved_at' => 'datetime',
            'rejected_at' => 'datetime',
        ];
    }

    /** Who raised it. */
    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    /** courtFee | litigation */
    public function kind(): string
    {
        return in_array($this->expense_type, self::LITIGATION_TYPES, true) ? 'litigation' : 'courtFee';
    }

    /** Everything for whoever decides, pays or sees the whole firm; their own otherwise. */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if (Access::seesEveryone($user) || Access::allows($user, 'courtFees.approve', 'courtFees.reject', 'courtFees.pay')) {
            return $query;
        }

        return $query->where('submitted_by', $user->id);
    }
}
