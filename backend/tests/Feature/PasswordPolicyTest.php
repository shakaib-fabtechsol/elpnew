<?php

namespace Tests\Feature;

use App\Models\SecurityEvent;
use App\Models\User;
use App\Services\Security\PasswordPolicy;

/**
 * Password security (Part VI 21.5): kept with Argon2id, older hashes moved
 * over at sign-in, new passwords long enough and not from a known breach,
 * and a breached password in use has to be changed - with no routine expiry.
 */
class PasswordPolicyTest extends ApiTestCase
{
    /** The breach service, answering that this password has been seen in breaches. */
    private function breached(string $password): void
    {
        $hash = strtoupper(sha1($password));
        static::$breachedRanges[substr($hash, 0, 5)] = substr($hash, 5).":3861493\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:1";
    }

    private function signIn(string $email, string $password)
    {
        $this->app['auth']->forgetGuards();

        return $this->postJson($this->api('auth/login'), ['email' => $email, 'password' => $password]);
    }

    public function test_passwords_are_kept_with_argon2id_and_older_hashes_move_over_at_sign_in(): void
    {
        $aisha = User::where('email', 'aisha@sadeed.om')->firstOrFail();
        $this->assertStringStartsWith('$argon2id$', $aisha->password);

        // A password kept with bcrypt before the change still signs in, and is moved over.
        User::query()->whereKey($aisha->id)->update(['password' => password_hash('password', PASSWORD_BCRYPT)]);
        $this->signIn('aisha@sadeed.om', 'password')->assertOk();
        $this->assertStringStartsWith('$argon2id$', $aisha->fresh()->password);
        $this->signIn('aisha@sadeed.om', 'password')->assertOk();
    }

    public function test_a_new_password_is_long_enough_and_not_from_a_known_breach(): void
    {
        $token = $this->signIn('aisha@sadeed.om', 'password')->json('data.token');
        $change = fn (string $new) => $this->withToken($token)->postJson($this->api('auth/password'), [
            'currentPassword' => 'password', 'password' => $new, 'password_confirmation' => $new,
        ]);

        $change('Short1!')->assertUnprocessable()->assertJsonPath('errors.password.0', 'The password field must be at least '.PasswordPolicy::MIN_LENGTH.' characters.');
        $this->breached('Password123456');
        $change('Password123456')->assertUnprocessable()->assertJsonPath('errors.password.0', 'This password appears in a known data breach. Choose a different one.');

        // No character-class rules: a long passphrase is fine.
        $change('correct horse battery staple')->assertOk();
        $this->assertSame(1, SecurityEvent::where('event', SecurityEvent::PASSWORD_CHANGED)->count());
    }

    public function test_a_breached_password_in_use_must_be_changed_and_nothing_expires_otherwise(): void
    {
        $this->signIn('aisha@sadeed.om', 'password')->assertOk()->assertJsonPath('data.user.mustChangePassword', false);

        $this->breached('password');
        $this->signIn('aisha@sadeed.om', 'password')->assertOk()
            ->assertJsonPath('data.user.mustChangePassword', true)
            ->assertJsonPath('data.user.passwordChangeReason', PasswordPolicy::COMPROMISED);
        $this->assertSame(1, SecurityEvent::where('event', SecurityEvent::PASSWORD_COMPROMISED)->count());

        // A year on, an unbreached password is still good: no routine expiry.
        static::$breachedRanges = [];
        $this->travel(400)->days();
        $this->signIn('ahmed@sadeed.om', 'password')->assertOk()->assertJsonPath('data.user.mustChangePassword', false);
    }
}
