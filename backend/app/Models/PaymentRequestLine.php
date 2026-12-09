<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;

/** One expense on a payment request: its classification and amounts. */
class PaymentRequestLine extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'path' => 'array',
            'amount_before_tax' => Money::class,
            'tax_amount' => Money::class,
        ];
    }
}
