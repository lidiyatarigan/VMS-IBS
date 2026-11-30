<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckRole
{
    public function handle(
        Request $request,
        Closure $next,
        string ...$roles
    ): Response {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $user->loadMissing('role');

        // Pemeriksaan khusus ADMIN
        if (in_array('ADMIN', $roles, true) && $user->isAdmin()) {
            return $next($request);
        }

        $roleName = strtoupper(trim($user->role?->name ?? ''));

        if (!$roleName || !in_array($roleName, $roles, true)) {
            return response()->json([
                'message' => 'Anda tidak memiliki izin untuk mengakses fitur ini.',
            ], 403);
        }

        return $next($request);
    }
}
