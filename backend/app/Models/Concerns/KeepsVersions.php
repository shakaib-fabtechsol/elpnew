<?php

namespace App\Models\Concerns;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Validation\ValidationException;

/**
 * A paper that is replaced, not overwritten (Part II 9).
 *
 * Replacing a copy files the new one and points the old one at it
 * (`replaced_by_id`): the old copy stays on file, downloadable, as an earlier
 * version. The current paper is the one nothing has replaced.
 */
trait KeepsVersions
{
    protected static function bootKeepsVersions(): void
    {
        // Deleting a current copy brings back the one it had replaced.
        static::deleted(function (self $paper) {
            static::query()->where('replaced_by_id', $paper->id)->update(['replaced_by_id' => $paper->replaced_by_id]);
        });
    }

    public function scopeCurrent(Builder $query): void
    {
        $query->whereNull('replaced_by_id');
    }

    public function isCurrent(): bool
    {
        return $this->replaced_by_id === null;
    }

    /**
     * The paper an upload replaces, checked before anything is stored: on
     * the same file, still current, and of the same type. Null when the
     * upload replaces nothing.
     */
    public static function toReplace(Builder|Relation $papers, mixed $id, string $type): ?static
    {
        if (! $id) {
            return null;
        }
        $old = (clone $papers)->whereKey($id)->first();
        if (! $old) {
            throw ValidationException::withMessages(['replaces' => 'The document to replace is not on this file.']);
        }
        if (! $old->isCurrent()) {
            throw ValidationException::withMessages(['replaces' => 'That document has already been replaced.']);
        }
        if ($old->type !== $type) {
            throw ValidationException::withMessages(['replaces' => 'A replacement must be of the same type: '.$old->type.'.']);
        }

        return $old;
    }

    public function replaceWith(self $new): void
    {
        $this->update(['replaced_by_id' => $new->id]);
    }

    /** Who filed it, by name, for the version history. */
    public function uploaderName(): ?string
    {
        if (! $this->uploaded_by) {
            return null;
        }
        $names = once(fn () => User::query()->pluck('name', 'id')->all());

        return $names[$this->uploaded_by] ?? null;
    }
}
