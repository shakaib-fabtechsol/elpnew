<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Collection;

/**
 * Something SADEED tells one person, in the bell in the header: the payroll
 * waiting on their approval, their salary deposited.
 */
class Notice extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scopeUnread(Builder $query): void
    {
        $query->whereNull('read_at');
    }

    /**
     * The same notice to each of these people.
     *
     * One event is told once (Global Header 9.13): a person who still has the
     * very same notice unread is not sent it again. An escalation is a
     * different notice - a new kind or title - and so always goes.
     *
     * @param  iterable<User>|Collection<int, User>  $users
     */
    public static function send(iterable $users, string $kind, string $title, ?string $body = null, ?string $href = null): void
    {
        foreach ($users as $user) {
            $same = ['user_id' => $user->id, 'kind' => $kind, 'title' => $title, 'body' => $body, 'href' => $href];
            if (self::query()->where($same)->unread()->exists()) {
                continue;
            }
            self::query()->create($same);
        }
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'title' => $this->title,
            'body' => $this->body,
            'href' => $this->href,
            'read' => $this->read_at !== null,
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
