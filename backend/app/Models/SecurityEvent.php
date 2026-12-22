<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** One entry in the security log (Part VI 21.3). */
class SecurityEvent extends Model
{
    public const UPDATED_AT = null;

    public const SIGNED_IN = 'signed_in';

    public const SIGN_IN_FAILED = 'sign_in_failed';

    public const SIGN_IN_RESTRICTED = 'sign_in_restricted';

    public const RECOVERY_REQUESTED = 'recovery_requested';

    public const PASSWORD_CHANGED = 'password_changed';

    public const PASSWORD_COMPROMISED = 'password_compromised';

    /** How each event reads. */
    public const LABELS = [
        self::SIGNED_IN => 'Signed in',
        self::SIGN_IN_FAILED => 'Failed sign-in attempt',
        self::SIGN_IN_RESTRICTED => 'Sign-in temporarily restricted',
        self::RECOVERY_REQUESTED => 'Account recovery requested',
        self::PASSWORD_CHANGED => 'Password changed',
        self::PASSWORD_COMPROMISED => 'Password found in a known data breach - change required',
    ];

    protected $fillable = ['user_id', 'email', 'event', 'ip', 'device', 'detail'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function record(string $event, Request $request, ?User $user = null, ?string $email = null, ?string $detail = null): self
    {
        return self::create([
            'user_id' => $user?->id,
            'email' => $email !== null ? Str::lower($email) : $user?->email,
            'event' => $event,
            'ip' => $request->ip(),
            'device' => self::device((string) $request->userAgent()),
            'detail' => $detail,
        ]);
    }

    /** "Chrome on macOS" from a browser's user agent; the raw text is not kept. */
    public static function device(string $agent): ?string
    {
        if ($agent === '') {
            return null;
        }
        $browser = match (true) {
            str_contains($agent, 'Edg/') => 'Edge',
            str_contains($agent, 'OPR/') => 'Opera',
            str_contains($agent, 'Chrome/') => 'Chrome',
            str_contains($agent, 'Firefox/') => 'Firefox',
            str_contains($agent, 'Safari/') => 'Safari',
            default => 'A browser or app',
        };
        $system = match (true) {
            str_contains($agent, 'iPhone') || str_contains($agent, 'iPad') => 'iOS',
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'Windows') => 'Windows',
            str_contains($agent, 'Mac OS X') || str_contains($agent, 'Macintosh') => 'macOS',
            str_contains($agent, 'Linux') => 'Linux',
            default => null,
        };

        return $browser.($system ? ' on '.$system : '');
    }

    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'event' => $this->event,
            'label' => self::LABELS[$this->event] ?? $this->event,
            'at' => $this->created_at->toIso8601String(),
            'ip' => $this->ip,
            'device' => $this->device,
            'detail' => $this->detail,
        ];
    }
}
