<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class HrisController extends Controller
{
    public function employees()
    {
        try {
            // AMBIL KONFIGURASI HRIS
            $url = config('services.hris.employee_url');
            $username = config('services.hris.basic_username');
            $password = config('services.hris.basic_password');
            $apiKey = config('services.hris.ibsw_key');

            // CEK KONFIGURASI TANPA MEMBUKA PASSWORD
            Log::info('HRIS Configuration Check', [
                'url_exists' => !empty($url),
                'username_exists' => !empty($username),
                'password_exists' => !empty($password),
                'api_key_exists' => !empty($apiKey),
            ]);

            if (!$url || !$username || !$password || !$apiKey) {
                return response()->json([
                    'success' => false,
                    'message' => 'Konfigurasi HRIS belum lengkap.',
                ], 500);
            }

            // REQUEST KE HRIS
            $response = Http::timeout(30)
                ->acceptJson()
                ->withBasicAuth($username, $password)
                ->get($url, [
                    'IBSW_KEY' => $apiKey,
                ]);

            // JIKA REQUEST GAGAL
            if (!$response->successful()) {
                Log::error('HRIS employee API gagal.', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'Gagal mengambil data karyawan dari HRIS.',
                    'debug_status' => $response->status(),
                ], 502);
            }

            // BACA RESPONSE HRIS
            $result = $response->json();

            if (
                !is_array($result) ||
                !($result['status'] ?? false) ||
                !is_array($result['data'] ?? null)
            ) {
                Log::error('Format response HRIS tidak sesuai.', [
                    'response' => $result,
                ]);

                return response()->json([
                    'success' => false,
                    'message' => 'Format response HRIS tidak sesuai.',
                ], 502);
            }

            // FORMAT DATA KARYAWAN
            $employees = collect($result['data'])
                ->map(function ($employee) {
                    return [
                        'nik' => trim($employee['nik'] ?? ''),
                        'name' => trim($employee['complete_name'] ?? ''),
                        'email' => trim($employee['email'] ?? ''),
                    ];
                })
                ->filter(function ($employee) {
                    return $employee['nik'] !== ''
                        && $employee['name'] !== ''
                        && $employee['email'] !== '';
                })
                ->unique('nik')
                ->values();

            return response()->json([
                'success' => true,
                'data' => $employees,
            ]);
        } catch (\Throwable $e) {

            Log::error('HRIS employee API exception.', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Tidak dapat terhubung ke server HRIS.',
            ], 502);
        }
    }
}
