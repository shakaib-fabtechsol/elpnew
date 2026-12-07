<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Money moved between two of the firm's own accounts: TRF-11094. */
class BankTransfer extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'transfer_date' => 'date:Y-m-d',
            'amount' => Money::class,
        ];
    }

    public function fromAccount(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class, 'from_account_id');
    }

    public function toAccount(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class, 'to_account_id');
    }
}
