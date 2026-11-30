<?php

namespace App\Http\Controllers;

use App\Models\VendorApprovalHistory;
use App\Models\VendorRequest;
use Illuminate\Http\JsonResponse;

class VendorVerificationController extends Controller
{
    public function show(string $token): JsonResponse
    {
        $approval = VendorApprovalHistory::with('actor')
            ->where('signature_token', $token)
            ->first();

        if (!$approval) {
            return response()->json([
                'valid' => false,
                'message' => 'QR Code tidak valid atau riwayat approval tidak ditemukan.',
            ], 404);
        }

        // Ambil request berdasarkan foreign key secara langsung.
        $vendorRequest = VendorRequest::find(
            $approval->vendor_request_id
        );

        if (!$vendorRequest) {
            return response()->json([
                'valid' => false,
                'message' => 'Data pengajuan vendor tidak ditemukan.',
            ], 404);
        }

        // Ambil vendor berdasarkan vendor_id.
        $vendor = $vendorRequest->vendor_id
            ? \App\Models\Vendor::find($vendorRequest->vendor_id)
            : null;

        // Ambil data perusahaan dari vendor atau detail pengajuan.
        $details = $vendorRequest->details()
            ->latest('id')
            ->first();

        $newData = $details?->new_data ?? [];

        if (is_string($newData)) {
            $newData = json_decode($newData, true) ?? [];
        }

        $vendorName = $vendor->nama_perusahaan
            ?? $newData['nama_perusahaan']
            ?? null;

        if (!$vendorName) {
            return response()->json([
                'valid' => false,
                'message' => 'Nama perusahaan tidak ditemukan.',
            ], 404);
        }

        $approvalStatus = strtoupper(
            (string) $approval->status
        );

        $requestStatus = strtoupper(
            (string) $vendorRequest->status
        );

        $currentStage = strtoupper(
            (string) $vendorRequest->current_stage
        );

        $isApproved = in_array(
            $approvalStatus,
            ['APPROVED', 'SUBMITTED'],
            true
        );

        $isCompleted =
            $requestStatus === 'COMPLETED'
            && $currentStage === 'COMPLETED';

        return response()->json([
            'valid' => true,
            'message' => 'Token QR cocok dengan riwayat approval di sistem.',

            'approval' => [
                'stage' => $approval->approval_stage,
                'status' => $approval->status,
                'is_approved' => $isApproved,
                'approver' => $approval->actor->name ?? null,
                'acted_at' => $approval->acted_at,
            ],

            'vendor' => [
                'name' => $vendorName,
                'vendor_code' => $vendor->vendor_code ?? null,
            ],

            'request' => [
                'id' => $vendorRequest->id,
                'form_number' => $vendorRequest->form_number,
                'request_type' => $vendorRequest->request_type,
                'status' => $vendorRequest->status,
                'current_stage' => $vendorRequest->current_stage,
                'is_completed' => $isCompleted,
            ],
        ]);
    }
}