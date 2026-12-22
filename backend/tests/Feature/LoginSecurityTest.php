<?php

namespace Tests\Feature;

use App\Models\Notice;
use App\Models\SecurityEvent;
use App\Models\User;

/**
 * Failed sign-ins and account recovery (Part VI 21.3): held off after three
 * failures in a row, for longer each time; only from the network the
 * guessing comes from; every event logged; the owner told at most once an
 * hour; and a forgotten password reset through the administration.
 */
class LoginSecurityTest extends ApiTestCase
{
    private function attempt(string $password, string $ip = '10.0.0.1', string $email = 'aisha@sadeed.om')
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip, 'HTTP_USER_AGENT' => 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0 Safari/537.36'])
            ->postJson($this->api('auth/login'), ['email' => $email, 'password' => $password]);
    }

    public function test_three_failures_hold_off_further_attempts_for_longer_each_time(): void
    {
        $this->attempt('nope')->assertUnprocessable();
        $this->attempt('nope')->assertUnprocessable();
        $this->attempt('nope')->assertUnprocessable();

        // Held off for a minute - even with the right password.
        $this->attempt('password')->assertStatus(429)->assertJsonPath('errors.email.0', 'Too many failed attempts. Try again in 1 minute, or use Forgot password.');

        $this->travel(61)->seconds();
        $this->attempt('nope')->assertUnprocessable();
        $this->attempt('password')->assertStatus(429)->assertJsonPath('errors.email.0', fn ($text) => str_contains($text, '5 minutes'));

        // Somebody else's guessing does not lock the real person out.
        $this->attempt('password', '10.9.9.9')->assertOk();

        $this->travel(301)->seconds();
        $this->attempt('password')->assertOk();
        // A success starts the count again.
        $this->attempt('nope')->assertUnprocessable();
        $this->attempt('password')->assertOk();
    }

    public function test_failures_are_logged_and_the_owner_alerted_once_an_hour(): void
    {
        $aisha = User::where('email', 'aisha@sadeed.om')->firstOrFail();
        foreach (range(1, 3) as $i) {
            $this->attempt('nope');
        }
        $this->travel(61)->seconds();
        $this->attempt('nope');

        $this->assertSame(4, SecurityEvent::where('user_id', $aisha->id)->where('event', SecurityEvent::SIGN_IN_FAILED)->count());
        $this->assertSame(2, SecurityEvent::where('user_id', $aisha->id)->where('event', SecurityEvent::SIGN_IN_RESTRICTED)->count());
        $failed = SecurityEvent::where('event', SecurityEvent::SIGN_IN_FAILED)->firstOrFail();
        $this->assertSame(['10.0.0.1', 'Chrome on macOS'], [$failed->ip, $failed->device]);

        // One alert for the run, with when, where from and on what.
        $alerts = Notice::where('user_id', $aisha->id)->where('kind', 'security-alert')->get();
        $this->assertCount(1, $alerts);
        $this->assertStringContainsString('network 10.0.0.1 (Chrome on macOS)', $alerts[0]->body);
        $this->assertSame('/my-profile?section=security', $alerts[0]->href);

        // An address with no account is held off the same way, and logged.
        foreach (range(1, 3) as $i) {
            $this->attempt('x', '10.0.0.2', 'nobody@sadeed.om');
        }
        $this->attempt('x', '10.0.0.2', 'nobody@sadeed.om')->assertStatus(429);
        $this->assertSame(3, SecurityEvent::where('email', 'nobody@sadeed.om')->where('event', SecurityEvent::SIGN_IN_FAILED)->count());

        // The owner reads their own log on My Profile.
        $log = $this->as('aisha')->getJson($this->api('auth/security-events'))->assertOk()->json('data');
        $this->assertSame('Sign-in temporarily restricted', $log[0]['label']);
        $this->assertNotContains('nobody@sadeed.om', collect($log)->pluck('email')->all());
    }

    public function test_a_forgotten_password_goes_to_the_administration_without_revealing_accounts(): void
    {
        $aisha = User::where('email', 'aisha@sadeed.om')->firstOrFail();
        $known = $this->postJson($this->api('auth/recover'), ['email' => 'aisha@sadeed.om'])->assertOk()->json('data.message');
        $unknown = $this->postJson($this->api('auth/recover'), ['email' => 'nobody@sadeed.om'])->assertOk()->json('data.message');
        $this->assertSame($known, $unknown);

        $admin = User::where('email', 'admin@sadeed.om')->firstOrFail();
        $notice = Notice::where('user_id', $admin->id)->where('kind', 'account-recovery')->firstOrFail();
        $this->assertSame('/employees/'.$aisha->employee_id.'?section=permissions', $notice->href);
        $this->assertSame(1, SecurityEvent::where('event', SecurityEvent::RECOVERY_REQUESTED)->count());

        // Asked again straight away: passed on once.
        $this->postJson($this->api('auth/recover'), ['email' => 'aisha@sadeed.om'])->assertOk();
        $this->assertSame(1, Notice::where('user_id', $admin->id)->where('kind', 'account-recovery')->count());
        // Nobody is told about their own request.
        $this->assertSame(0, Notice::where('user_id', $aisha->id)->where('kind', 'account-recovery')->count());
    }
}
