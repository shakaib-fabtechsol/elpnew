<?php

namespace App\Services\Security;

use App\Models\Notice;
use App\Models\SecurityEvent;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Failed sign-ins (Part VI 21.3).
 *
 * After three failures in a row, further attempts are held off for a while,
 * longer each time (1, 5, 15, then 30 minutes). The count is kept for the
 * address and the network it is tried from together, so somebody guessing
 * from elsewhere cannot lock the real person out: a deliberate lockout
 * reaches only the guesser. Attempts from one network are also capped by
 * the route's own rate limit, against automated guessing across accounts.
 *
 * Every failure and restriction goes into the security log. The account's
 * owner is told - date, time, network and device - at most once an hour,
 * so a run of attempts does not become a run of alerts. (By WhatsApp once
 * a provider is connected, Part VI 21.2; until then as a SADEED notice.)
 */
final class LoginGuard
{
    /** Failures in a row before attempts are held off. */
    public const FAILURES_ALLOWED = 3;

    /** How long attempts are held off, by the failure that set it; then the last. */
    private const HOLD_SECONDS = [3 => 60, 4 => 300, 5 => 900];

    private const LONGEST_HOLD = 1800;

    /** One alert an hour, whatever the number of attempts. */
    private const ALERT_EVERY_SECONDS = 3600;

    /** Failures are forgotten after a quiet day. */
    private const REMEMBER_SECONDS = 86400;

    /** Throws if attempts for this address from this network are held off. */
    public function ensureAllowed(string $email, Request $request): void
    {
        $until = Cache::get($this->key('hold', $email, $request));
        if ($until && now()->lt($until)) {
            $minutes = max(1, (int) ceil(now()->diffInSeconds(CarbonImmutable::parse($until)) / 60));
            throw ValidationException::withMessages([
                'email' => 'Too many failed attempts. Try again in '.$minutes.' '.($minutes === 1 ? 'minute' : 'minutes').', or use Forgot password.',
            ])->status(429);
        }
    }

    public function failed(string $email, ?User $user, Request $request): void
    {
        $countKey = $this->key('count', $email, $request);
        $count = (int) Cache::get($countKey, 0) + 1;
        Cache::put($countKey, $count, self::REMEMBER_SECONDS);
        SecurityEvent::record(SecurityEvent::SIGN_IN_FAILED, $request, $user, $email, 'Attempt '.$count.' in a row');

        if ($count < self::FAILURES_ALLOWED) {
            return;
        }
        $seconds = self::HOLD_SECONDS[$count] ?? self::LONGEST_HOLD;
        Cache::put($this->key('hold', $email, $request), now()->addSeconds($seconds)->toIso8601String(), $seconds);
        SecurityEvent::record(SecurityEvent::SIGN_IN_RESTRICTED, $request, $user, $email, 'Held off for '.($seconds / 60).' min after '.$count.' failed attempts');

        if ($user && Cache::add('login-alert:'.$user->id, true, self::ALERT_EVERY_SECONDS)) {
            $device = SecurityEvent::device((string) $request->userAgent());
            Notice::send([$user], 'security-alert', 'Failed sign-in attempts on your account',
                $count.' failed attempts to sign in to your account, the last on '.now()->format('d/m/Y \a\t H:i')
                .' from network '.$request->ip().($device ? ' ('.$device.')' : '').'. If this was not you, ask the administration to reset your password.',
                '/my-profile?section=security');
        }
    }

    public function succeeded(string $email, User $user, Request $request): void
    {
        Cache::forget($this->key('count', $email, $request));
        Cache::forget($this->key('hold', $email, $request));
        SecurityEvent::record(SecurityEvent::SIGNED_IN, $request, $user);
    }

    private function key(string $what, string $email, Request $request): string
    {
        return 'login-'.$what.':'.sha1(Str::lower(trim($email)).'|'.$request->ip());
    }
}
