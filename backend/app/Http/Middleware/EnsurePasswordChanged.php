<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Someone signed in with a password an administrator set may do one thing
 * before anything else: choose their own. Every other request is refused
 * until then (auth/me, auth/logout and auth/password stay open).
 */
class EnsurePasswordChanged
{
    private const OPEN = ['api/v1/auth/me', 'api/v1/auth/logout', 'api/v1/auth/password'];

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user && $user->must_change_password && ! in_array($request->path(), self::OPEN, true)) {
            return response()->json([
                'message' => 'Choose a new password before going on.',
                'code' => 'password_change_required',
            ], 403);
        }

        return $next($request);
    }
}
