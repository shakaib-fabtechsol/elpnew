<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One status change of a client: written once, never changed (Part II 7.2). */
class ClientStatusEvent extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['warnings' => 'array', 'created_at' => 'datetime'];
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'from' => $this->from_status,
            'to' => $this->to_status,
            'reason' => $this->reason,
            'warnings' => $this->warnings ?? [],
            'by' => $this->by_name,
            'at' => $this->created_at?->timezone(config('app.timezone'))->toIso8601String(),
        ];
    }
}
