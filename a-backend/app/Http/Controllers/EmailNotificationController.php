<?php

namespace App\Http\Controllers;

use App\Services\APIEmail_service;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Auth;


class EmailNotificationController extends Controller
{
   public function send(Request $request)
{
    if (!config('services.vms_email.enabled', true)) {
        Log::info('Email VMS dinonaktifkan sementara.');

        return response()->json([
            'success' => true,
            'message' => 'Pengiriman email sedang dinonaktifkan sementara.',
            'email_sent' => false,
        ], 200);
    }
        $validator = Validator::make($request->all(), [
            'email_to' => 'required|min:1',
            // 'email_cc' => 'nullable|array',
            // 'email_cc.*' => 'email',
            // 'email_bcc' => 'nullable|array',
            // 'email_bcc.*' => 'email',
            'email_subject' => 'required|string|max:255',
            'email_body' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validasi request gagal.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = [
            'app_name' => 'VMS',
            'email_to' => $request->email_to,
            'created_by' => "lidia@gmail.com",
            'email_subject' => $request->email_subject,
            'email_body' => $request->email_body,
            // 'email_attachments' => [],
        ];

        // if ($request->filled('email_cc')) {
        //     $data['email_cc'] = $request->email_cc;
        // }

        // if ($request->filled('email_bcc')) {
        //     $data['email_bcc'] = $request->email_bcc;
        // }

        if (empty($data['created_by'])) {
            return response()->json([
                'success' => false,
                'message' => 'Email pengirim (created_by) wajib diisi.',
            ], 422);
        }
        $email_service = new APIEmail_service();
        try {
            $result = $email_service->posting_email($data);
            
            if (($result['status'] ?? false) === true) {
                return response()->json([
                    'success' => true,
                    'message' => 'Email berhasil dikirim.',
                    'api_response' => $result,
                ], 200);
            }

            Log::warning('VMS Email Test Failed', [
                'result' => $result,
            ]);

            return response()->json([
                'success' => false,
                'message' => 'API Email IBS gagal memproses pengiriman.',
                'api_response' => $result,
            ], 502);
        } catch (\Throwable $e) {
            Log::error('VMS Email Test Exception', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Terjadi kesalahan saat mengirim email.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

   public function testEmail(Request $request)
{
    if (!config('services.vms_email.enabled', true)) {
        Log::info('Email VMS dinonaktifkan sementara.');

        return response()->json([
            'success' => true,
            'message' => 'Pengiriman email sedang dinonaktifkan sementara.',
            'email_sent' => false,
        ], 200);
    }
    $data = [
        'app_name' => 'VMS',
        'email_to' => 'LIDIA.GRATIA@IBSMULTI.COM',
        'created_by' => 'LIDIA.GRATIA@IBSMULTI.COM',
        'email_subject' => 'Testing Email VMS',
        'email_body' => '
            <h3>Testing Email Vendor Management System</h3>
            <p>Jika email ini diterima, integrasi API Email IBS berhasil.</p>
            <p>Pengiriman email dilakukan dari aplikasi VMS.</p>
        ',
    ];

    $emailService = new \App\Services\APIEmail_service();

    $result = $emailService->posting_email($data);

    if (($result['status'] ?? false) === true) {
        return response()->json([
            'success' => true,
            'message' => 'Email berhasil dikirim melalui API Email IBS.',
            'result' => $result,
        ]);
    }

    return response()->json([
        'success' => false,
        'message' => 'Email gagal dikirim.',
        'result' => $result,
    ], 500);
}
}
