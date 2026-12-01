<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A contract between the firm and a client (sheet 8, "Contracts"). */
class ClientContract extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'signing_date' => 'date:Y-m-d',
            'effective_date' => 'date:Y-m-d',
            'expiry_date' => 'date:Y-m-d',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    /** Active until its expiry date has passed; Expired after. */
    public function status(): string
    {
        return $this->expiry_date && $this->expiry_date->lt(CarbonImmutable::today()) ? 'Expired' : 'Active';
    }
}
