<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A work session on a file (Timekeeper, Global Header 2.3): a timer while
 * running or paused, a time entry once saved. Actual seconds, never rounded;
 * billing rules round later, when fees are worked out.
 */
class TimeEntry extends Model
{
    public const RUNNING = 'running';

    public const PAUSED = 'paused';

    public const SAVED = 'saved';

    public const DISCARDED = 'discarded';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'billable' => 'boolean',
            'focused' => 'boolean',
            'work_date' => 'date',
            'started_at' => 'datetime',
            'resumed_at' => 'datetime',
            'ended_at' => 'datetime',
            'long_alerted_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function amendments(): HasMany
    {
        return $this->hasMany(TimeEntryAmendment::class)->latest('id');
    }

    /** Timers: sessions not yet saved or discarded. */
    public function scopeOpen(Builder $query): void
    {
        $query->whereIn('status', [self::RUNNING, self::PAUSED]);
    }

    /** Seconds worked so far, paused periods left out. */
    public function elapsed(): int
    {
        if ($this->status === self::SAVED) {
            return (int) $this->duration_seconds;
        }
        $running = $this->status === self::RUNNING && $this->resumed_at
            ? max(0, (int) $this->resumed_at->diffInSeconds(now(), true))
            : 0;

        return (int) $this->accumulated_seconds + $running;
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'fileNo' => $this->file_no,
            'description' => $this->description,
            'status' => $this->status,
            'billable' => $this->billable,
            'focused' => $this->focused,
            'date' => $this->work_date?->toDateString(),
            'startedAt' => $this->started_at?->toIso8601String(),
            'resumedAt' => $this->resumed_at?->toIso8601String(),
            'endedAt' => $this->ended_at?->toIso8601String(),
            'seconds' => $this->elapsed(),
            'employee' => $this->employee?->name ?? $this->user?->name,
            'userId' => $this->user_id,
            'amended' => $this->relationLoaded('amendments') ? $this->amendments->isNotEmpty() : null,
        ];
    }
}
