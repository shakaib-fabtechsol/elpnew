<?php

namespace App\Models;

use App\Casts\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One transaction as the bank's statement gives it. */
class BankStatementLine extends Model
{
    public const MATCHED = 'matched';

    public const AMOUNT_MISMATCH = 'amount_mismatch';

    public const POSSIBLE_MATCH = 'possible_match';

    public const MISSING_IN_SADEED = 'missing_in_sadeed';

    public const UNIDENTIFIED = 'unidentified';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'line_date' => 'date:Y-m-d',
            'amount' => Money::class,
            'balance' => Money::class,
            'suggested_count' => 'integer',
            'matched_manually' => 'boolean',
        ];
    }

    public function statement(): BelongsTo
    {
        return $this->belongsTo(BankStatement::class, 'statement_id');
    }
}
