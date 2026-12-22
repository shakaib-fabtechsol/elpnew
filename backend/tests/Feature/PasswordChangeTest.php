<?php

namespace Tests\Feature;

use App\Models\User;

/** A password an administrator set is only for getting in: the employee chooses their own first. */
class PasswordChangeTest extends ApiTestCase
{
    public function test_a_reset_password_must_be_changed_before_anything_else(): void
    {
        $aisha = User::where('email', 'aisha@sadeed.om')->firstOrFail();

        $temporary = $this->as('admin')->postJson($this->api('employees/'.$aisha->employee_id.'/permissions/account/reset'))
            ->assertOk()->json('data.temporaryPassword');
        $this->assertTrue($aisha->fresh()->must_change_password);

        // Signed in with it: told to change it, and nothing else is open.
        $token = $this->postJson($this->api('auth/login'), ['email' => 'aisha@sadeed.om', 'password' => $temporary])
            ->assertOk()
            ->assertJsonPath('data.user.mustChangePassword', true)
            ->json('data.token');
        $headers = ['Authorization' => 'Bearer '.$token];
        $this->app['auth']->forgetGuards();
        $this->getJson($this->api('employees'), $headers)->assertForbidden()->assertJsonPath('code', 'password_change_required');
        $this->getJson($this->api('auth/me'), $headers)->assertOk();

        // The same password again is refused; a new one opens everything.
        $this->postJson($this->api('auth/password'), ['currentPassword' => $temporary, 'password' => $temporary, 'password_confirmation' => $temporary], $headers)
            ->assertStatus(422)->assertJsonValidationErrors('password');
        $this->postJson($this->api('auth/password'), ['currentPassword' => 'wrong', 'password' => 'NewPass123456', 'password_confirmation' => 'NewPass123456'], $headers)
            ->assertStatus(422)->assertJsonValidationErrors('currentPassword');
        $this->postJson($this->api('auth/password'), ['currentPassword' => $temporary, 'password' => 'NewPass123456', 'password_confirmation' => 'NewPass123456'], $headers)
            ->assertOk()->assertJsonPath('data.mustChangePassword', false);
        $this->app['auth']->forgetGuards();
        $this->getJson($this->api('employees'), $headers)->assertOk();
    }
}
