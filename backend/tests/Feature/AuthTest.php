<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;

class AuthTest extends ApiTestCase
{
    public function test_signs_in_and_returns_a_token_with_the_profile(): void
    {
        $response = $this->postJson($this->api('auth/login'), ['email' => 'aisha@sadeed.om', 'password' => 'password'])
            ->assertOk()
            ->assertJsonPath('data.user.role', 'lawyer')
            ->assertJsonPath('data.user.employee.empNo', 'EMP0007')
            ->assertJsonPath('data.user.permissions.manage', false);

        $this->withToken($response->json('data.token'))
            ->getJson($this->api('auth/me'))
            ->assertOk()
            ->assertJsonPath('data.email', 'aisha@sadeed.om');
    }

    public function test_a_wrong_password_is_refused(): void
    {
        $this->postJson($this->api('auth/login'), ['email' => 'aisha@sadeed.om', 'password' => 'nope'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    public function test_an_employee_who_has_left_cannot_sign_in(): void
    {
        User::create(['name' => 'Rajesh Kumar', 'email' => 'rajesh@sadeed.om', 'password' => 'password', 'role' => 'accounting', 'employee_id' => Employee::where('emp_no', 'EMP0005')->value('id')]);

        $this->postJson($this->api('auth/login'), ['email' => 'rajesh@sadeed.om', 'password' => 'password'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');
    }

    private function signIn(string $who = 'aisha'): string
    {
        return $this->postJson($this->api('auth/login'), ['email' => $who.'@sadeed.om', 'password' => 'password'])->assertOk()->json('data.token');
    }

    /** Each request authenticates afresh, as a new page load would. */
    private function me(string $token)
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token)->getJson($this->api('auth/me'));
    }

    public function test_a_sign_in_ends_after_hours_without_use_and_after_a_week_in_any_case(): void
    {
        $token = $this->signIn();
        $this->me($token)->assertOk();

        $this->travel(7)->hours();
        $this->me($token)->assertOk();

        $this->travel(9)->hours();
        $this->me($token)->assertUnauthorized();

        // Used every few hours, it still ends a week after sign-in.
        $this->travelBack();
        $token = $this->signIn();
        foreach (range(1, 27) as $_) {
            $this->travel(6)->hours();
            $this->me($token)->assertOk();
        }
        $this->travel(7)->hours();
        $this->me($token)->assertUnauthorized();
    }

    public function test_an_employee_marked_inactive_is_signed_out_at_once(): void
    {
        $token = $this->signIn();
        $this->me($token)->assertOk();

        User::where('email', 'aisha@sadeed.om')->first()->employee->update(['status' => 'Inactive']);
        $this->me($token)->assertUnauthorized();
    }

    public function test_a_new_password_signs_out_the_other_devices(): void
    {
        $phone = $this->signIn();
        $laptop = $this->signIn();

        $this->app['auth']->forgetGuards();
        $this->withToken($laptop)->postJson($this->api('auth/password'), [
            'currentPassword' => 'password', 'password' => 'new-password-1', 'password_confirmation' => 'new-password-1',
        ])->assertOk();

        $this->me($laptop)->assertOk();
        $this->me($phone)->assertUnauthorized();
    }

    public function test_every_other_route_needs_a_token(): void
    {
        $this->getJson($this->api('employees'))->assertUnauthorized();
        $this->getJson($this->api('salary-advances'))->assertUnauthorized();
    }
}
