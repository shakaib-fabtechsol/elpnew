<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeResource;
use App\Models\Notice;
use App\Models\SecurityEvent;
use App\Models\User;
use App\Models\UserPreference;
use App\Services\Permissions\Access;
use App\Services\Permissions\PermissionCatalog;
use App\Services\Security\LoginGuard;
use App\Services\Security\PasswordPolicy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/** Token sign-in for the React app (Sanctum personal access tokens). */
class AuthController extends Controller
{
    public function login(Request $request, LoginGuard $guard): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'deviceName' => ['nullable', 'string', 'max:100'],
        ]);

        // Part VI 21.3: held off after repeated failures, each one logged.
        $guard->ensureAllowed($data['email'], $request);
        $user = User::with('employee')->where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            $guard->failed($data['email'], $user, $request);
            throw ValidationException::withMessages(['email' => 'The email or password is incorrect.']);
        }

        // An employee who has left cannot sign in.
        if ($user->employee && $user->employee->status === 'Inactive') {
            throw ValidationException::withMessages(['email' => 'This account is inactive. Contact the administration.']);
        }

        $guard->succeeded($data['email'], $user, $request);

        // Part VI 21.5: a password kept the older way moves to Argon2id now;
        // one that turns up in a known breach has to be changed first.
        if (Hash::needsRehash($user->password)) {
            $user->forceFill(['password' => $data['password']])->saveQuietly();
        }
        if (config('security.breach_check_at_sign_in') && ! $user->must_change_password && PasswordPolicy::compromised($data['password'])) {
            $user->forceFill(['must_change_password' => true, 'password_change_reason' => PasswordPolicy::COMPROMISED])->saveQuietly();
            SecurityEvent::record(SecurityEvent::PASSWORD_COMPROMISED, $request, $user);
        }
        $token = $user->createToken($data['deviceName'] ?? 'web')->plainTextToken;

        return response()->json(['data' => ['token' => $token, 'user' => $this->profile($user)]]);
    }

    /**
     * Forgot password (Part VI 21.3): the administration is asked to reset
     * it, and the person then signs in with the one-time password they are
     * given and chooses their own. The answer is the same whether or not the
     * address has an account, so nobody can use it to find accounts; and an
     * account's request is passed on at most once every 15 minutes.
     */
    public function recover(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        $user = User::with('employee')->where('email', $data['email'])->first();

        if ($user && $user->employee?->status !== 'Inactive' && Cache::add('recovery:'.$user->id, true, 900)) {
            SecurityEvent::record(SecurityEvent::RECOVERY_REQUESTED, $request, $user);
            $admins = User::query()->with('employee')->get()
                ->filter(fn (User $admin) => $admin->id !== $user->id && Access::allows($admin, 'permissions.edit'));
            Notice::send($admins, 'account-recovery', 'Password reset requested: '.$user->name,
                $user->name.' cannot sign in and asked for a password reset on '.now()->format('d/m/Y \a\t H:i').' from network '.$request->ip()
                .'. Confirm it is them before giving the new one-time password.',
                $user->employee_id ? '/employees/'.$user->employee_id.'?section=permissions' : null);
        }

        return response()->json(['data' => [
            'message' => 'If the address belongs to an account, the administration has been asked to reset its password. They will confirm it is you and give you a one-time password.',
        ]]);
    }

    /** The signed-in person's own security log: sign-ins, failed attempts and requests. */
    public function securityEvents(Request $request): JsonResponse
    {
        $events = SecurityEvent::query()->where('user_id', $request->user()->id)->latest('created_at')->latest('id')->limit(30)->get();

        return response()->json(['data' => $events->map->toRow()->values()]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->profile($request->user()->load('employee'))]);
    }

    /**
     * The signed-in person's own new password: required after an
     * administrator set one (a new account or a reset), and allowed any time.
     */
    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'currentPassword' => ['required', 'string'],
            'password' => [...PasswordPolicy::rules(), 'confirmed', 'different:currentPassword'],
        ], [
            'password.different' => 'Choose a password different from the one you were given.',
            'password.uncompromised' => 'This password appears in a known data breach. Choose a different one.',
        ]);
        if (! Hash::check($data['currentPassword'], $user->password)) {
            throw ValidationException::withMessages(['currentPassword' => 'The current password is incorrect.']);
        }
        $user->update(['password' => $data['password'], 'must_change_password' => false, 'password_change_reason' => null]);
        SecurityEvent::record(SecurityEvent::PASSWORD_CHANGED, $request, $user);
        // A new password signs out every other device; this one stays signed in.
        $current = $user->currentAccessToken();
        $user->tokens()->when($current instanceof PersonalAccessToken, fn ($q) => $q->whereKeyNot($current->id))->delete();

        return response()->json(['data' => $this->profile($user->load('employee'))]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(null, 204);
    }

    private function profile(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'roleLabel' => $user->role->label(),
            // Signed in with a password an administrator set: a new one must be chosen first.
            'mustChangePassword' => (bool) $user->must_change_password,
            'passwordChangeReason' => $user->must_change_password ? $user->password_change_reason : null,
            'permissions' => [
                'manage' => $user->can('manage'),
                'pay' => $user->can('pay'),
                'decide' => $user->can('decide'),
                'seesEveryone' => Access::seesEveryone($user),
                'scope' => Access::scope($user),
                // Every "module.action" held today, delegated ones included.
                'granted' => $user->employee ? Access::effective($user->employee) : PermissionCatalog::template($user->role->value)['grants'],
            ],
            'employee' => $user->employee ? new EmployeeResource($user->employee) : null,
            // Tables, sidebars: kept on the server, so they follow the person to any device.
            'preferences' => (object) UserPreference::allFor($user),
        ];
    }
}
