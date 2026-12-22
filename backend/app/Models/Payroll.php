<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One month's payroll (Finance > Payroll): every employee paid that month,
 * what they earn, what comes off and what they take home.
 *
 * Draft             calculated from the records, recalculated as often as needed;
 * Pending Approval  submitted to management (by the accountant, or by SADEED
 *                   itself on the 24th) - approved, or returned with a reason;
 * Approved          management has approved it - the figures are locked;
 * Partially Paid    some salaries recorded as paid, others still to pay or held;
 * Paid              every salary in it paid.
 */
class Payroll extends Model
{
    public const DRAFT = 'Draft';

    public const PENDING = 'Pending Approval';

    public const APPROVED = 'Approved';

    public const PARTIALLY_PAID = 'Partially Paid';

    public const PAID = 'Paid';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'calculated_at' => 'datetime',
            'approved_at' => 'datetime',
            'paid_at' => 'datetime',
            'paid_on' => 'date:Y-m-d',
            'submitted_at' => 'datetime',
            'returned_at' => 'datetime',
            'history' => 'array',
            'snapshot' => 'array',
        ];
    }

    /** Locked: approved, and paid or being paid. */
    public function isLocked(): bool
    {
        return in_array($this->status, [self::APPROVED, self::PARTIALLY_PAID, self::PAID], true);
    }

    /** One step of the payroll's history: what was done, by whom, when, and why. */
    public function record(string $action, ?User $user, ?string $note = null): void
    {
        $history = $this->history ?? [];
        $history[] = ['action' => $action, 'by' => $user?->name ?? 'SADEED', 'at' => now()->toIso8601String(), 'note' => $note];
        $this->history = $history;
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function returner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'returned_by');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PayrollLine::class)->orderBy('employee_id');
    }

    public function calculator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'calculated_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function payer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by');
    }

    public function year(): int
    {
        return (int) substr($this->month, 0, 4);
    }

    public function monthNumber(): int
    {
        return (int) substr($this->month, 5, 2);
    }
}
