<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One SADEED AI conversation, kept for its owner's History. */
class AiConversation extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['messages' => 'array'];
    }

    public function toRow(bool $full = false): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'fileNo' => $this->file_no,
            'updatedAt' => $this->updated_at?->toIso8601String(),
            ...($full ? ['messages' => $this->messages] : []),
        ];
    }
}
