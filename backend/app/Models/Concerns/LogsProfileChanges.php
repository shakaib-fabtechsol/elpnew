<?php

namespace App\Models\Concerns;

use App\Models\ProfileChange;
use BackedEnum;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A profile whose every change is kept (Part II 8): each field changed on a
 * save is written to profile_changes - from what, to what, by whom, when.
 * Bookkeeping columns are left out (`profileNoise()`), and so are each
 * profile's own working columns (ProfileChange::IGNORED).
 */
trait LogsProfileChanges
{
    public static function bootLogsProfileChanges(): void
    {
        static::updated(function (Model $model): void {
            $ignore = [...self::profileNoise(), ...ProfileChange::ignoredFor($model)];
            $user = auth()->user();
            $rows = [];
            foreach (array_keys($model->getChanges()) as $field) {
                if (in_array($field, $ignore, true)) {
                    continue;
                }
                $old = self::profileValue($model->getOriginal($field));
                $new = self::profileValue($model->getAttribute($field));
                if ($old === $new) {
                    continue;
                }
                $rows[] = [
                    'subject_type' => ProfileChange::typeOf($model),
                    'subject_id' => $model->getKey(),
                    'field' => $field,
                    'old_value' => $old,
                    'new_value' => $new,
                    'user_id' => $user?->id,
                    'by_name' => $user?->name ?? 'SADEED',
                    'created_at' => now(),
                ];
            }
            if ($rows) {
                ProfileChange::insert($rows);
            }
        });
    }

    /** The profile's change log, newest first. */
    public function profileChanges(): HasMany
    {
        return $this->hasMany(ProfileChange::class, 'subject_id')
            ->where('subject_type', ProfileChange::typeOf($this))->orderByDesc('id');
    }

    /** Columns that record the save itself, not the profile. */
    private static function profileNoise(): array
    {
        return ['created_at', 'updated_at', 'deleted_at', 'remember_token', 'password', 'created_by', 'updated_by'];
    }

    /** A value as the log keeps it: plain text, null for empty. */
    private static function profileValue(mixed $value): ?string
    {
        $text = match (true) {
            $value === null => null,
            is_bool($value) => $value ? 'Yes' : 'No',
            $value instanceof DateTimeInterface => $value->format('Y-m-d'),
            $value instanceof BackedEnum => (string) $value->value,
            is_array($value) => implode(', ', array_map(fn ($one) => is_scalar($one) ? (string) $one : json_encode($one), $value)),
            default => (string) $value,
        };

        return $text === '' ? null : $text;
    }
}
