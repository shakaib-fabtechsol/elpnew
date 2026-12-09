<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One month's payroll (Finance > Payroll): every employee paid that month,
 * what they earn, what comes off and what they take home.
 *
 * Draft     calculated from the records, and recalculated as often as needed;
 * Approved  management has approved it - the figures are locked;
 * Paid      the month has been paid, on the date given.
 */
class Payroll extends Model
{
    public const DRAFT = 'Draft';

    public const APPROVED = 'Approved';

    public const PAID = 'Paid';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'calculated_at' => 'datetime',
            'approved_at' => 'datetime',
            'paid_at' => 'datetime',
            'paid_on' => 'date:Y-m-d',
        ];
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
