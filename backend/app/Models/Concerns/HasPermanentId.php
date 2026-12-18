<?php

namespace App\Models\Concerns;

use Illuminate\Support\Str;

/**
 * A permanent internal identifier (UUID) for the record (Part II 17.1),
 * given when it is created and never changed - whatever happens to its
 * number, name or branch.
 */
trait HasPermanentId
{
    public static function bootHasPermanentId(): void
    {
        static::creating(function ($model): void {
            $model->uuid ??= (string) Str::uuid();
        });
    }
}
