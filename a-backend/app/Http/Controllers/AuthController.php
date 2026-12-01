<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\MasterApproval;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AuthController extends Controller
{
    /**
     * Mengambil hak akses approval berdasarkan NIK.
     */
    private function getApprovalAccess(User $user): array
    {
        $today = now()->toDateString();

        $approval = MasterApproval::where('nik', $user->nik)
            ->whereDate('start_date', '<=', $today)
            ->where(function ($query) use ($today) {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $today);
            })
            ->orderByDesc('start_date')
            ->first();

        if (!$approval) {
            return [
                'has_approval_access' => false,
                'approval_stage' => null,
                'permissions' => [
                    'can_view' => false,
                    'can_edit' => false,
                    'can_approve' => false,
                ],
            ];
        }

        return [
            'has_approval_access' => true,
            'approval_stage' => $approval->approval_stage,
            'permissions' => [
                'can_view' => $approval->can_view,
                'can_edit' => $approval->can_edit,
                'can_approve' => $approval->can_approve,
            ],
        ];
    }

    /**
     * Mengambil kategori vendor yang dapat diakses REQUESTER.
     */
    private function getRequesterCategories(User $user): array
    {
        $roleName = strtoupper(trim($user->role?->name ?? ''));

        // Kategori hanya berlaku untuk REQUESTER.
        if ($roleName !== 'REQUESTER') {
            return [];
        }

        $today = now()->toDateString();

        return $user->requesterCategoryAccess()
            ->whereDate('start_date', '<=', $today)
            ->where(function ($query) use ($today) {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $today);
            })
            ->pluck('category_type')
            ->map(fn($category) => strtoupper(trim($category)))
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Memeriksa masa berlaku akun dan role.
     */
    private function validateAccess(User $user): ?JsonResponse
    {
        $today = now()->toDateString();

        $user->loadMissing('role');

        // Periksa tanggal mulai akun.
        if (!$user->start_date) {
            return response()->json([
                'message' => 'Akun belum memiliki tanggal mulai akses. Silakan hubungi Administrator.',
            ], 403);
        }

        if ($user->start_date->toDateString() > $today) {
            return response()->json([
                'message' => 'Masa akses akun Anda belum dimulai.',
            ], 403);
        }

        // Periksa tanggal berakhir akun.
        if (
            $user->end_date &&
            $user->end_date->toDateString() < $today
        ) {
            return response()->json([
                'message' => 'Masa akses akun Anda telah berakhir.',
            ], 403);
        }

        // Pastikan pengguna memiliki role.
        if (!$user->role) {
            return response()->json([
                'message' => 'Akun Anda belum memiliki role. Silakan hubungi Administrator.',
            ], 403);
        }

        $role = $user->role;

        // Periksa tanggal mulai role.
        if (
            !$role->start_date ||
            $role->start_date->toDateString() > $today
        ) {
            return response()->json([
                'message' => 'Role Anda belum berlaku.',
            ], 403);
        }

        // Periksa tanggal berakhir role.
        if (
            $role->end_date &&
            $role->end_date->toDateString() < $today
        ) {
            return response()->json([
                'message' => 'Masa berlaku role Anda telah berakhir.',
            ], 403);
        }

        return null;
    }

    /**
     * Membuat respons login setelah akun dinyatakan valid.
     */
    private function createLoginResponse(User $user): JsonResponse
    {
        $accessError = $this->validateAccess($user);

        if ($accessError) {
            return $accessError;
        }

        $user->loadMissing('role');

        $isAdmin = $user->isAdmin();

        $roleName = $isAdmin
            ? 'ADMIN'
            : strtoupper(trim($user->role->name));

        $approvalAccess = $this->getApprovalAccess($user);

        $requesterCategories = $this->getRequesterCategories($user);

        $token = $user->createToken('web')->plainTextToken;

        return response()->json([
            'message' => 'Login berhasil',
            'token' => $token,

            'user' => [
                'id' => $user->id,
                'email' => $user->email,
                'name' => $user->name,
                'nik' => $user->nik,

                'role' => $roleName,
                'role_name' => $roleName,
                'is_admin' => $isAdmin,
                'role_id' => $user->role_id,
                'categories' => $requesterCategories,

                'employee_id' => $user->nik,

                // Field lama dipertahankan sementara
                // untuk kompatibilitas frontend.
                'is_active' => true,
                'substitute_nik' => null,

                'division' => '',
                'position' => '',
                'department' => '',

                'depthead' => null,
                'divhead' => null,
                'director' => null,
                'directorate' => '',

                'user_role' => null,
                'access_level' => null,
                'access_employee' => null,
                'img_profile' => null,

                ...$approvalAccess,
            ],
        ]);
    }

    /**
     * Login pengguna.
     */
    public function login(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        
        /*
        |--------------------------------------------------------------------------
        | LOGIN LOKAL UNTUK TESTING
        |--------------------------------------------------------------------------
        */

        if (app()->environment('local')) {
              
            $localUser = User::with('role')
                ->where('email', $request->email)
                ->first();

            if ($localUser) {
                $passwordValid = Hash::check(
                    $request->password,
                    $localUser->password
                );

                // Password bawaan hanya untuk akun testing lokal.
                $testingPasswordValid = in_array(
                    $request->password,
                    ['password', 'password123'],
                    true
                );

                if ($passwordValid || $testingPasswordValid) {
                    return $this->createLoginResponse($localUser);
                }
            }
        }
 
        /*
        |--------------------------------------------------------------------------
        | LOGIN HRIS
        |--------------------------------------------------------------------------
        */
        
        try {
            $response = Http::withOptions([
                
                'timeout' => 30,
                'connect_timeout' => 10,
            ])
                ->withBasicAuth(
                    config('services.hris.basic_username'),
                    config('services.hris.basic_password')
                )
                ->asMultipart()
                ->acceptJson()
                ->post(config('services.hris.api_url'), [
                    'IBSW_KEY' => config('services.hris.ibsw_key'),
                    'datauser' => $request->email,
                    'passcode' => $request->password,
                ]);
            $data = $response->json();

            if (!$response->successful()) {
                return response()->json([
                    'message' => 'Tidak dapat terhubung ke server HRIS.',
                ], 502);
            }

            if (
                !is_array($data) ||
                ($data['status'] ?? false) !== true
            ) {
                return response()->json([
                    'message' => 'Email atau password HRIS salah.',
                ], 401);
            }

            $hrisUser = $data['data'] ?? [];

            if (
                isset($hrisUser['user']) &&
                is_array($hrisUser['user'])
            ) {
                $hrisUser = $hrisUser['user'];
            }

            // Ambil NIK dari hasil autentikasi HRIS.
            $nik = trim((string) ($hrisUser['nik'] ?? ''));

            if ($nik === '') {
                return response()->json([
                    'message' => 'Data NIK tidak ditemukan pada respons HRIS.',
                ], 502);
            }

            /*
            |--------------------------------------------------------------------------
            | VERIFIKASI AKUN LOKAL VENDOR MANAGEMENT
            |--------------------------------------------------------------------------
            */

            // HRIS hanya memverifikasi identitas.
            // Vendor Management menentukan hak akses.
            $localUser = User::with('role')
                ->where('nik', $nik)
                ->first();

            if (!$localUser) {
                return response()->json([
                    'message' => 'Identitas HRIS berhasil diverifikasi, tetapi akun Anda belum terdaftar di Vendor Management. Silakan hubungi Administrator.',
                ], 403);
            }

            // Tidak membuat atau memperbarui akun secara otomatis.
            return $this->createLoginResponse($localUser);
        } catch (\Throwable $e) {
            var_dump($e->getMessage()); // Debugging line to check the exception message
            die();
            Log::error('HRIS Login Exception', [
                'message' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'Terjadi kesalahan saat menghubungi server HRIS.',
            ], 500);
        }
    }
}
