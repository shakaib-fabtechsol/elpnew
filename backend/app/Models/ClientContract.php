<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A contract between the firm and a client (sheet 8, "Contracts"). */
class ClientContract extends Model
{
    public const KINDS = ['General', 'Case-Specific'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'signing_date' => 'date:Y-m-d',
            'effective_date' => 'date:Y-m-d',
            'expiry_date' => 'date:Y-m-d',
            'case_closed_at' => 'date:Y-m-d',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    /** The copy it was signed on, a paper on the client's file. */
    public function document(): BelongsTo
    {
        return $this->belongsTo(ClientDocument::class);
    }

    /**
     * As the Client Contracts window defines it: Closed once its linked case
     * is closed (kept for the record); Expired once its validity has ended;
     * Active while it is valid and its case, if any, is open.
     */
    public function status(): string
    {
        return match (true) {
            $this->case_closed_at !== null => 'Closed',
            $this->expiry_date && $this->expiry_date->lt(CarbonImmutable::today()) => 'Expired',
            default => 'Active',
        };
    }

    /** The day it was registered: signed, else in force, else entered. */
    public function registrationDate(): ?string
    {
        return ($this->signing_date ?? $this->effective_date)?->format('Y-m-d') ?? $this->created_at?->format('Y-m-d');
    }
}
