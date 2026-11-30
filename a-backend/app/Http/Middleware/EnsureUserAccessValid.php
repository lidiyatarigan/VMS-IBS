<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserAccessValid
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (!$user instanceof User) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $user->loadMissing('role');

        $today = now()->toDateString();

        // Validasi masa aktif akun
        if (
            !$user->start_date ||
            $user->start_date->toDateString() > $today
        ) {
            return response()->json([
                'message' => 'Akun belum aktif.',
            ], 403);
        }

        if (
            $user->end_date &&
            $user->end_date->toDateString() < $today
        ) {
            return response()->json([
                'message' => 'Masa akses akun telah berakhir.',
            ], 403);
        }

        // Validasi masa berlaku role
        if (!$user->role) {
            return response()->json([
                'message' => 'Role akun belum ditentukan.',
            ], 403);
        }

        if (
            !$user->role->start_date ||
            $user->role->start_date->toDateString() > $today
        ) {
            return response()->json([
                'message' => 'Role belum aktif.',
            ], 403);
        }

        if (
            $user->role->end_date &&
            $user->role->end_date->toDateString() < $today
        ) {
            return response()->json([
                'message' => 'Masa berlaku role telah berakhir.',
            ], 403);
        }

        return $next($request);
    }
}
