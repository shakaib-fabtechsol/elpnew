<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One imported bank statement: one account, one period, the original file. */
class BankStatement extends Model
{
    public const STATUSES = ['Processing', 'Processed', 'Failed'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'period_from' => 'date:Y-m-d',
            'period_to' => 'date:Y-m-d',
            'opening_balance' => Money::class,
            'closing_balance' => Money::class,
            'file_size' => 'integer',
        ];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class, 'account_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(BankStatementLine::class, 'statement_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(BankReconciliationEvent::class, 'statement_id');
    }

    public function importer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'imported_by');
    }

    /**
     * The balance the bank gives at the closing date: stated on the
     * statement, else the last running balance, else opening plus the lines.
     */
    public function bankClosingBalance(): ?float
    {
        if ($this->closing_balance !== null) {
            return (float) $this->closing_balance;
        }
        $lines = $this->relationLoaded('lines') ? $this->lines : $this->lines()->get();
        $last = $lines->sortBy([['line_date', 'asc'], ['id', 'asc']])->last();
        if ($last?->balance !== null) {
            return (float) $last->balance;
        }
        if ($this->opening_balance === null) {
            return null;
        }

        return round((float) $this->opening_balance + (float) $lines->sum('amount'), 3);
    }
}
