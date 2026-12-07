<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Money received that is not an invoice payment: OR-10042. */
class OtherReceipt extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'receipt_date' => 'date:Y-m-d',
            'amount' => Money::class,
        ];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class, 'account_id');
    }
}
