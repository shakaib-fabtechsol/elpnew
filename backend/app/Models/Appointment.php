<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A hearing, meeting or appointment at a set time (Global Header 2.7). */
class Appointment extends Model
{
    public const KINDS = ['hearing', 'meeting', 'appointment'];

    public const METHODS = ['in_person', 'online', 'phone'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'ends_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'kind' => $this->kind,
            'startsAt' => $this->starts_at?->toIso8601String(),
            'endsAt' => $this->ends_at?->toIso8601String(),
            'location' => $this->location,
            'method' => $this->method,
            'fileNo' => $this->file_no,
            'notes' => $this->notes,
            'userId' => $this->user_id,
        ];
    }
}
