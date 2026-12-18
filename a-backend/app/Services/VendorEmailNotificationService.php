<?php

namespace App\Services;

use App\Models\VendorRequest;
use App\Models\FormApproval;
use Illuminate\Support\Facades\Log;
use App\Models\Vendor;
use App\Models\User;

class VendorEmailNotificationService
{
    protected APIEmail_service $emailService;

    public function __construct(APIEmail_service $emailService)
    {
        $this->emailService = $emailService;
    }

    /*
    |--------------------------------------------------------------------------
    | 1. KIRIM EMAIL UMUM
    |--------------------------------------------------------------------------
    */

    public function send(
        ?string $to,
        string $subject,
        string $body,
        ?string $createdBy = null
    ): void 
    { 
        // CEK STATUS PENGIRIMAN EMAIL VMS
        // if (!config('services.vms_email.enabled', true)) {
        //     Log::info('Pengiriman email VMS dinonaktifkan.', [
        //         'subject' => $subject,
        //     ]);

        //     return;
        // }

        if (config('services.vms_email.test_mode')) {
            $to = config('services.vms_email.test_recipient');
        }

        $to = trim((string) $to);

        if (!$to || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
            Log::warning('Email VMS tidak dikirim: penerima tidak valid.', [
                'email_to' => $to,
                'subject' => $subject,
            ]);

            return;
        }

        if (trim($body) === '') {
            Log::warning('Email VMS tidak dikirim karena body kosong.', [
                'email_to' => $to,
                'subject' => $subject,
            ]);

            return;
        }

        try {
            $result = $this->emailService->posting_email([
                'app_name' => 'VMS',
                'email_to' => $to,
                'created_by' => $createdBy ?: 'VMS',
                'email_subject' => $subject,
                'email_body' => $body,
            ]);
            if (($result['status'] ?? false) !== true) {
                Log::error('Pengiriman email VMS gagal.', [
                    'email_to' => $to,
                    'subject' => $subject,
                    'response' => $result,
                ]);
            }
        } catch (\Throwable $e) {
            Log::error('Kesalahan pengiriman email VMS.', [
                'email_to' => $to,
                'subject' => $subject,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | 2. EMAIL SUBMISSION BERHASIL KE REQUESTER
    |--------------------------------------------------------------------------
    */

    public function notifySubmissionSuccessful(
        VendorRequest $vendorRequest,
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);


        $body = $this->renderTemplate(
            'emails.submission-successful',
            [
                'requesterName' => $data['requesterName'],
                'formNumber' => $data['formNumber'],
                'vendorName' => $data['vendorName'],
                'requestType' => $data['requestType'],
                'submittedAt' => $data['submittedAt'],
            ]
        );

        $this->send(
            $data['requesterEmail'],
            '[VMS] - Submission Successful',
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 3. EMAIL KE APPROVER AKTIF
    |--------------------------------------------------------------------------
    */

    public function notifyCurrentApprover(
        VendorRequest $vendorRequest,
        string $subject = '[VMS] - Approval Request',
        string $message = '',
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $approvers = FormApproval::with('approver')
            ->where('vendor_request_id', $vendorRequest->id)
            ->where('stage', $vendorRequest->current_stage)
            ->where('status', 'IN_PROGRESS')
            ->whereNotNull('email')
            ->where('email', '!=', '')
            ->get();

        foreach ($approvers as $approval) {
            $approverName = $approval->approver?->name
                ?: $approval->stage;

            // Jika mode testing aktif, gunakan nama pemilik email testing.
            if (config('services.vms_email.test_mode')) {
                $testRecipient = config('services.vms_email.test_recipient');

                $testUser = User::where('email', $testRecipient)->first();

                $approverName = config('services.vms_email.test_recipient_name')
                    ?: ($testUser?->name ?: $approverName);
            }

            $body = $this->renderTemplate(
                'emails.approval-request',
                [
                    'approverName' => $approverName,
                    'formNumber' => $data['formNumber'],
                    'vendorName' => $data['vendorName'],
                    'requesterName' => $data['requesterName'],
                    'submittedAt' => $data['submittedAt'],
                    'requestType' => $data['requestType'],
                    'approvalStage' => $approval->stage,
                ]
            );

            $this->send(
                $approval->email,
                $subject,
                $body,
                $createdBy
            );
        }
    }

    /*
    |--------------------------------------------------------------------------
    | 4. NOTIFIKASI APPROVAL UPDATE KE REQUESTER
    |--------------------------------------------------------------------------
    */

    public function notifyApprovalUpdate(
        VendorRequest $vendorRequest,
        string $stage,
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $stageLabelMap = [
            'ASISTEN_KADIV' => 'Asisten Kadiv',
            'KADIV' => 'Kadiv SCM',
            'ACCOUNTING' => 'Accounting',
            'TAX' => 'Tax',
            'SAP' => 'SAP',
        ];

        $currentStage = strtoupper($vendorRequest->current_stage ?? '');

        $nextStage = $stageLabelMap[$currentStage] ?? $currentStage;

        if ($vendorRequest->status === 'FORM_APPROVED') {
            $nextStage = 'Menunggu Vendor Code';
        }

        $body = $this->renderTemplate(
            'emails.approval-update',
            [
                'requesterName' => $data['requesterName'],
                'formNumber' => $data['formNumber'],
                'vendorName' => $data['vendorName'],
                'requestType' => $data['requestType'],
                'approvedStage' => $stageLabelMap[strtoupper($stage)] ?? $stage,
                'nextStage' => $nextStage ?: '-',
                'statusLabel' => $vendorRequest->status ?: '-',
            ]
        );

        $this->send(
            $data['requesterEmail'],
            '[VMS] - Approval Update',
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 5. NOTIFIKASI REJECT KE REQUESTER
    |--------------------------------------------------------------------------
    */

    public function notifyRejected(
        VendorRequest $vendorRequest,
        string $stage,
        ?string $reason = null,
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $body = $this->renderTemplate(
            'emails.rejected',
            [
                'requesterName' => $data['requesterName'],
                'formNumber' => $data['formNumber'],
                'vendorName' => $data['vendorName'],
                'requestType' => $data['requestType'],
                'rejectedAt' => now()->translatedFormat('d F Y'),
                'rejectedStage' => $stage,
                'rejectionReason' => $reason ?: '-',
            ]
        );

        $this->send(
            $data['requesterEmail'],
            '[VMS] - Request Rejected',
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 6. NOTIFIKASI CANCEL APPROVAL
    |--------------------------------------------------------------------------
    */

    public function notifyCancelled(
        VendorRequest $vendorRequest,
        ?string $createdBy = null,
        ?string $cancelledStage = null,
        ?string $returnedStage = null,
        ?string $cancellationReason = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $body = $this->renderTemplate(
            'emails.cancelled',
            [
                'recipientName' => $data['requesterName'],
                'formNumber' => $data['formNumber'],
                'vendorName' => $data['vendorName'],
                'requestType' => $data['requestType'],
                'cancelledStage' => $cancelledStage
                    ?: $vendorRequest->current_stage
                    ?: '-',
                'returnedStage' => $returnedStage ?: '-',
                'cancelledAt' => now()->translatedFormat('d F Y'),
                'statusLabel' => $vendorRequest->status ?: '-',
                'cancellationReason' => $cancellationReason
                    ?: $vendorRequest->cancellation_reason
                    ?: '-',
            ]
        );

        $this->send(
            $data['requesterEmail'],
            '[VMS] - Approval Cancelled',
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 7. NEW VENDOR COMPLETED
    |--------------------------------------------------------------------------
    */

    public function notifyNewVendorCompleted(
        VendorRequest $vendorRequest,
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $body = $this->renderTemplate(
            'emails.new-vendor-completed',
            [
                'requesterName' => $data['requesterName'],
                'formNumber' => $data['formNumber'],
                'vendorName' => $data['vendorName'],
                'vendorCode' => $data['vendorCode'],
                'completedAt' => $data['completedAt'],
            ]
        );

        $this->send(
            $data['requesterEmail'],
            '[VMS] - New Vendor Completed',
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 8. UPDATE VENDOR COMPLETED
    |--------------------------------------------------------------------------
    */

    public function notifyUpdateVendorCompleted(
        VendorRequest $vendorRequest,
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $body = $this->renderTemplate(
            'emails.update-vendor-completed',
            [
                'requesterName' => $data['requesterName'],
                'formNumber' => $data['formNumber'],
                'vendorName' => $data['vendorName'],
                'vendorCode' => $data['vendorCode'],
                'completedAt' => $data['completedAt'],
                'updateDescription' => $this->getUpdateDescription(
                    $vendorRequest
                ),
            ]
        );

        $this->send(
            $data['requesterEmail'],
            '[VMS] - Vendor Update Completed',
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 9. FUNGSI COMPLETED LAMA - DIPERTAHANKAN
    |--------------------------------------------------------------------------
    */

    public function notifyCompleted(
        VendorRequest $vendorRequest,
        ?string $createdBy = null
    ): void {
        if (strtoupper($vendorRequest->request_type) === 'UPDATE') {
            $this->notifyUpdateVendorCompleted(
                $vendorRequest,
                $createdBy
            );

            return;
        }

        $this->notifyNewVendorCompleted(
            $vendorRequest,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 10. FUNGSI REQUESTER LAMA - DIPERTAHANKAN SEMENTARA
    |--------------------------------------------------------------------------
    */

    public function notifyRequester(
        VendorRequest $vendorRequest,
        string $subject,
        string $message,
        ?string $createdBy = null
    ): void {
        $data = $this->getTemplateData($vendorRequest);

        $body = '
        <html>
        <body style="font-family: Arial, sans-serif; color: #333;">
            <h2>Vendor Management System</h2>
            <p>Yth. ' . e($data['requesterName']) . ',</p>
            <p>' . nl2br(e($message)) . '</p>
            <p>
                <strong>Nomor Pengajuan:</strong>
                ' . e($data['formNumber']) . '
            </p>
            <p>
                <strong>Nama Vendor:</strong>
                ' . e($data['vendorName']) . '
            </p>
            <p>Terima kasih.</p>
            <p>Vendor Management System - IBS</p>
        </body>
        </html>
    ';

        $this->send(
            $data['requesterEmail'],
            $subject,
            $body,
            $createdBy
        );
    }

    /*
    |--------------------------------------------------------------------------
    | 11. RENDER TEMPLATE BLADE
    |--------------------------------------------------------------------------
    */

    private function renderTemplate(
        string $template,
        array $data
    ): string {
        try {
            return view($template, $data)->render();
        } catch (\Throwable $e) {
            Log::error('Gagal merender template email VMS.', [
                'template' => $template,
                'error' => $e->getMessage(),
            ]);

            return '';
        }
    }

    /*
    |--------------------------------------------------------------------------
    | 12. AMBIL DATA REQUEST DAN VENDOR
    |--------------------------------------------------------------------------
    */

    private function getTemplateData(
        VendorRequest $vendorRequest
    ): array {
        $vendorRequest->loadMissing([
            'requester',
            'vendor',
        ]);

        $detail = $vendorRequest->details()
            ->latest('id')
            ->first();

        $newData = $this->normalizeData($detail?->new_data);
        $oldData = $this->normalizeData($detail?->old_data);

        $vendorName = $vendorRequest->vendor?->nama_perusahaan
            ?: ($newData['nama_perusahaan'] ?? null)
            ?: ($oldData['nama_perusahaan'] ?? '-');

        $requesterName = $vendorRequest->requester?->name
            ?: $vendorRequest->requested_by_nik
            ?: 'Requester';

        $requesterEmail = $vendorRequest->requested_by_email
            ?: $vendorRequest->requester?->email;

        $vendorCode = $vendorRequest->sap_vendor_code
            ?: $vendorRequest->vendor?->vendor_code
            ?: $vendorRequest->internal_vendor_code
            ?: '-';

        $requestType = strtoupper($vendorRequest->request_type) === 'UPDATE'
            ? 'Update Vendor'
            : 'New Vendor';

        return [
            'requesterName' => $requesterName,
            'requesterEmail' => $requesterEmail,
            'formNumber' => $vendorRequest->form_number ?: '-',
            'vendorName' => $vendorName,
            'vendorCode' => $vendorCode,
            'requestType' => $requestType,
            'submittedAt' => (
                $vendorRequest->submitted_at
                ?? $vendorRequest->created_at
            )?->translatedFormat('d F Y')?? '-',

            'completedAt' => $vendorRequest->completed_at
                ? $vendorRequest->completed_at->translatedFormat('d F Y')
                : '-',
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | 13. NORMALISASI DATA JSON
    |--------------------------------------------------------------------------
    */

    private function normalizeData($data): array
    {
        if (is_array($data)) {
            return $data;
        }

        if (is_string($data)) {
            $decoded = json_decode($data, true);

            return is_array($decoded) ? $decoded : [];
        }

        return [];
    }

    /*
    |--------------------------------------------------------------------------
    | 14. RINGKASAN PERUBAHAN UPDATE VENDOR
    |--------------------------------------------------------------------------
    */

    private function getUpdateDescription(
        VendorRequest $vendorRequest
    ): string {
        $detail = $vendorRequest->details()
            ->latest('id')
            ->first();

        $diffData = $this->normalizeData($detail?->diff_data);

        if (empty($diffData)) {
            return 'Pembaruan data vendor';
        }

        return 'Pembaruan pada ' . count($diffData)
            . ' bagian data vendor';
    }
    /*
|--------------------------------------------------------------------------
| EMAIL UPDATE DATA UMUM TANPA APPROVAL
|--------------------------------------------------------------------------
*/

    public function notifyDirectUpdateToRequester(
        Vendor $vendor,
        User $requester,
        ?string $createdBy = null
    ): void {
        $body = $this->renderTemplate(
            'emails.direct-vendor-update',
            [
                'requesterName' => $requester->name ?: 'Requester',
                'vendorName' => $vendor->nama_perusahaan ?: '-',
                'vendorCode' => $vendor->vendor_code ?: '-',
            ]
        );

        $this->send(
            $requester->email,
            '[VMS] - Vendor Data Updated',
            $body,
            $createdBy
        );
    }
}
