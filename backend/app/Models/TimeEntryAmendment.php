<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One change to a saved time entry, kept for the audit log. */
class TimeEntryAmendment extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['before' => 'array', 'after' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'originalSeconds' => $this->original_seconds,
            'amendedSeconds' => $this->amended_seconds,
            'before' => $this->before,
            'after' => $this->after,
            'reason' => $this->reason,
            'by' => $this->user?->name,
            'at' => $this->created_at?->toIso8601String(),
        ];
    }
}
