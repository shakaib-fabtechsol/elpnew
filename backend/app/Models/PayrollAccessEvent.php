<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One export or download of payroll information (Part V 19.17): who took
 * what out of SADEED, for which month, and when. Shown in the payroll's
 * history beside what was done to it.
 */
class PayrollAccessEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['month', 'action', 'detail', 'user_id', 'ip'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function log(string $month, string $action, ?string $detail, ?User $user, ?string $ip = null): self
    {
        return self::create(['month' => $month, 'action' => $action, 'detail' => $detail, 'user_id' => $user?->id, 'ip' => $ip]);
    }
}
