<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A conflict of interest check awaiting, or given, an authorised lawyer's
 * review (Part II 7): pending until cleared or flagged.
 */
class ConflictCheck extends Model
{
    public const PENDING = 'pending';

    public const CLEARED = 'cleared';

    public const FLAGGED = 'flagged';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['query' => 'array', 'matches' => 'array', 'reviewed_at' => 'datetime'];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function toRow(): array
    {
        $at = fn ($time) => $time?->timezone(config('app.timezone'))->toIso8601String();

        return [
            'id' => $this->id,
            'clientId' => $this->client_id,
            'query' => $this->query ?? [],
            'matches' => $this->matches ?? [],
            'status' => $this->status,
            'requestedBy' => $this->requester?->name,
            'requestedAt' => $at($this->created_at),
            'reviewedBy' => $this->reviewer?->name,
            'reviewedAt' => $at($this->reviewed_at),
            'note' => $this->note,
        ];
    }
}
