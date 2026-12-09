<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Money paid against a payment request, and how it went out. */
class PaymentRequestPayment extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'paid_on' => 'date:Y-m-d',
            'amount' => Money::class,
        ];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class, 'account_id');
    }
}
