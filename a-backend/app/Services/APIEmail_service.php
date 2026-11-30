<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Http\Client\ConnectionException;

class APIEmail_service
{
    public function posting_email($data)
    {
        $data['ip_address'] = $this->get_client_ip();

        // Konversi attachment menjadi Base64
        if (
            !empty($data['email_attachments']) &&
            is_array($data['email_attachments'])
        ) {
            foreach ($data['email_attachments'] as $i => $attachment) {
                if (
                    isset($attachment['path']) &&
                    file_exists($attachment['path'])
                ) {
                    $data['email_attachments'][$i]['content'] =
                        base64_encode(file_get_contents($attachment['path']));
                }
            }
        }

        $username = config('services.email_service.username');
        $password = config('services.email_service.password');

        $endpoint = trim(
            (string) config('services.email_service.endpoint')
        );

        if (!$endpoint) {
            return [
                'status' => false,
                'message' => 'Endpoint API Email IBS belum dikonfigurasi.',
            ];
        }

        if (!preg_match('~^https?://~i', $endpoint)) {
            $endpoint = 'http://' . $endpoint;
        }

        try {
            $response = Http::withOptions([
                'timeout' => 30,
                'connect_timeout' => 10,
            ])
                ->withBasicAuth($username, $password)
                ->asJson()
                ->acceptJson()
                ->post($endpoint, $data);

            // Catat respons API untuk debugging
            Log::info('API EMAIL IBS RESPONSE', [
                'http_code' => $response->status(),
                'response_body' => $response->body(),
            ]);

            // Decode respons JSON
            $result = $response->json();

            if (!is_array($result)) {
                return [
                    'status' => false,
                    'message' => 'Respons API Email IBS tidak valid.',
                    'http_code' => $response->status(),
                    'raw_response' => $response->body(),
                ];
            }

            $result['http_code'] = $response->status();

            return $result;

        } catch (ConnectionException $e) {
            Log::error('API Email IBS Connection Error', [
                'error' => $e->getMessage(),
                'endpoint' => $endpoint,
            ]);

            return [
                'status' => false,
                'message' => 'Koneksi ke API Email IBS gagal.',
            ];

        } catch (\Throwable $e) {
            Log::error('API Email IBS Error', [
                'error' => $e->getMessage(),
            ]);

            return [
                'status' => false,
                'message' => 'Terjadi kesalahan saat mengirim email.',
            ];
        }
    }

    private function get_client_ip()
    {
        $ipKeys = [
            'HTTP_CF_CONNECTING_IP',
            'HTTP_X_FORWARDED_FOR',
            'HTTP_X_REAL_IP',
            'HTTP_CLIENT_IP',
            'REMOTE_ADDR',
        ];

        foreach ($ipKeys as $key) {
            if (!empty($_SERVER[$key])) {
                foreach (explode(',', $_SERVER[$key]) as $ip) {
                    $ip = trim($ip);

                    if (filter_var($ip, FILTER_VALIDATE_IP)) {
                        return $ip;
                    }
                }
            }
        }

        return 'UNKNOWN';
    }
}
