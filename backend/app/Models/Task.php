<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A task or follow-up: the one record Today, the header's Tasks popup and
 * the Tasks & Follow-ups page all show (Global Header 2.5 and section 3).
 */
class Task extends Model
{
    public const STATUSES = ['open', 'in_progress', 'completed'];

    public const PRIORITIES = ['high', 'medium', 'low'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['due_on' => 'date', 'completed_at' => 'datetime'];
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeNotDone(Builder $query): void
    {
        $query->where('status', '!=', 'completed');
    }

    public function overdue(): bool
    {
        return $this->status !== 'completed' && $this->due_on && $this->due_on->lt(today());
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'details' => $this->details,
            'kind' => $this->kind,
            'fileNo' => $this->file_no,
            'dueOn' => $this->due_on?->toDateString(),
            'dueTime' => $this->due_time ? substr($this->due_time, 0, 5) : null,
            'priority' => $this->priority,
            'status' => $this->status,
            'overdue' => $this->overdue(),
            'assigneeId' => $this->assignee_id,
            'assignee' => $this->assignee?->name,
            'createdBy' => $this->creator?->name,
            'completedAt' => $this->completed_at?->toIso8601String(),
        ];
    }
}
