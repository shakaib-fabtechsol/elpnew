<?php

namespace App\Models;

use App\Casts\Money;
use App\Services\Permissions\Access;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An expense recorded directly (EXP-2026-00001): money already spent, so it
 * carries no invoice, approval or payment route - only its classification,
 * the day, the amount, the receipt and who recorded it.
 */
class DirectExpense extends Model
{
    /** The records a type of expense may be tied to (src/lib/expenses/taxonomy.js). */
    public const LINK_KINDS = ['case', 'employee', 'partner', 'asset'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'path' => 'array',
            'spent_on' => 'date',
            'amount' => Money::class,
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Everything for whoever sees the whole firm or decides on expenses; their own otherwise. */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if (Access::seesEveryone($user) || Access::allows($user, 'expenses.approve', 'expenses.reject', 'expenses.pay')) {
            return $query;
        }

        return $query->where('created_by', $user->id);
    }
}
