<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\EmployeeResource;
use App\Models\User;
use App\Models\UserPreference;
use App\Services\Permissions\Access;
use App\Services\Permissions\PermissionCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/** Token sign-in for the React app (Sanctum personal access tokens). */
class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'deviceName' => ['nullable', 'string', 'max:100'],
        ]);

        $user = User::with('employee')->where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['email' => 'The email or password is incorrect.']);
        }

        // An employee who has left cannot sign in.
        if ($user->employee && $user->employee->status === 'Inactive') {
            throw ValidationException::withMessages(['email' => 'This account is inactive. Contact the administration.']);
        }

        $token = $user->createToken($data['deviceName'] ?? 'web')->plainTextToken;

        return response()->json(['data' => ['token' => $token, 'user' => $this->profile($user)]]);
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
            'password' => ['required', 'string', 'min:8', 'confirmed', 'different:currentPassword'],
        ], [
            'password.different' => 'Choose a password different from the one you were given.',
        ]);
        if (! Hash::check($data['currentPassword'], $user->password)) {
            throw ValidationException::withMessages(['currentPassword' => 'The current password is incorrect.']);
        }
        $user->update(['password' => $data['password'], 'must_change_password' => false]);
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
