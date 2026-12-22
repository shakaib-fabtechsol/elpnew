<?php

namespace App\Services\Security;

use Illuminate\Contracts\Validation\UncompromisedVerifier;
use Illuminate\Validation\Rules\Password;

/**
 * What a password must be (Part VI 21.5), after NIST SP 800-63B: long
 * enough, and not one already known from a data breach. Passwords are not
 * changed on a schedule - only when an administrator set one, or when the
 * one in use turns up in a breach.
 *
 * The breach check sends the breach service (Have I Been Pwned) only the
 * first five characters of the password's SHA-1 hash; the password and the
 * account never leave SADEED. If the service cannot be reached the check is
 * passed over rather than stopping anybody signing in.
 */
final class PasswordPolicy
{
    public const MIN_LENGTH = 12;

    public const MAX_LENGTH = 128;

    public const COMPROMISED = 'This password appears in a known data breach. Choose a new one to continue.';

    /** The rules a new password is held to. */
    public static function rules(): array
    {
        return ['required', 'string', Password::min(self::MIN_LENGTH)->max(self::MAX_LENGTH)->uncompromised()];
    }

    /** Whether a password is known from a breach (false if that cannot be told). */
    public static function compromised(string $password): bool
    {
        return ! app(UncompromisedVerifier::class)->verify(['value' => $password, 'threshold' => 0]);
    }
}
