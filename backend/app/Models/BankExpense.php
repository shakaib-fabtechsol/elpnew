<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Money the bank took out that SADEED had no record of, added from a bank
 * statement line: BE-00001. amount is positive for money out.
 */
class BankExpense extends Model
{
    public const BANK_CHARGES = 'Bank Charges';

    public const OTHER = 'Other';

    public const CATEGORIES = [self::BANK_CHARGES, self::OTHER];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'expense_date' => 'date:Y-m-d',
            'amount' => Money::class,
        ];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(FirmBankAccount::class, 'account_id');
    }
}
