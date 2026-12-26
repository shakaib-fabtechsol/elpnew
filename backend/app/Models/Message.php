<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One piece of correspondence in the Inbox (Global Header 2.6): internal,
 * or - once those accounts are connected - email or WhatsApp.
 */
class Message extends Model
{
    public const CHANNELS = ['internal', 'email', 'whatsapp'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    public function recipient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recipient_id');
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'channel' => $this->channel,
            'from' => $this->sender?->name ?? $this->sender_label,
            'fromId' => $this->sender_id,
            'to' => $this->recipient?->name,
            'toId' => $this->recipient_id,
            'subject' => $this->subject,
            'body' => $this->body,
            'relatedType' => $this->related_type,
            'relatedRef' => $this->related_ref,
            'read' => $this->read_at !== null,
            'sentAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
