<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One thing a person keeps for themselves: a table's layout, a sidebar folded. */
class UserPreference extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    /** key => value, everything the person keeps. */
    public static function allFor(User $user): array
    {
        return static::query()->where('user_id', $user->id)->pluck('value', 'key')
            ->map(fn ($value) => is_string($value) ? json_decode($value, true) : $value)
            ->all();
    }
}
