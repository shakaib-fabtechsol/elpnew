<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A form its author chose to Save Draft: theirs alone, until submitted or discarded. */
class Draft extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['payload' => 'array'];
    }

    public function toRow(): array
    {
        return [
            'key' => $this->key,
            'label' => $this->label,
            'payload' => $this->payload,
            'savedAt' => $this->updated_at?->toIso8601String(),
        ];
    }
}
