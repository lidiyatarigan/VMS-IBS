<?php

namespace App\Http\Controllers;

use App\Models\VendorDocument;
use App\Models\VendorRequest;
use App\Models\MasterApproval;
use App\Models\PaymentTerm;
use App\Models\AccountGroup;
use App\Models\ReconAccount;
use App\Models\WithholdingTax;
use App\Models\VendorCategory;
use App\Models\User;
use App\Models\Vendor;
use App\Models\ApprovalSubstitution;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;
use Endroid\QrCode\QrCode;
use Endroid\QrCode\Writer\PngWriter;

class VendorRequestController extends Controller
{
    /*
    |--------------------------------------------------------------------------
    | RELATIONSHIP
    |--------------------------------------------------------------------------
    */


    private function vendorRelations()
    {
        return [
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'vendor.bankAccounts',
            'vendor.documents',
            'vendor.accountGroup',
            'vendor.reconAccount',
            'vendor.paymentTerm',
            'vendor.withholdingTaxes',

            // Tambahkan dua relasi ini:
            'bankAccounts.documents',
            'documents',

            'requester',
            'details',
            'approvalHistories',
        ];
    }



    /**
     * Menyimpan kombinasi kategori dan subkategori vendor.
     */
    private function saveVendorSubcategories($vendor, array $items): void
    {
        foreach ($items as $item) {
            $vendor->vendorSubcategories()->create([
                'category_id' => $item['category_id'],
                'subcategory' => $item['subcategory'],
            ]);
        }
    }

    /**
     * Memastikan kombinasi kategori dan subkategori tidak duplikat.
     */
    private function validateVendorSubcategories(array $items): ?string
    {
        $combinations = [];

        foreach ($items as $item) {
            $key = $item['category_id'] . '-' . $item['subcategory'];

            if (in_array($key, $combinations, true)) {
                return 'Kombinasi kategori dan subkategori tidak boleh dipilih lebih dari satu kali.';
            }

            $combinations[] = $key;
        }

        return null;
    }


/*
|--------------------------------------------------------------------------
| MASTER APPROVAL ACCESS
|--------------------------------------------------------------------------
*/

    /**
     * Mengambil konfigurasi akses pegawai yang masih berlaku.
     */
    private function getMasterApproval(
        Request $request,
        string $stage,
        string $permission
    ): ?MasterApproval {
        $user = $request->user();

        if (!$user || !$user->nik) {
            return null;
        }

        // Admin tidak dibatasi Master Approval.
        if ($user->isAdmin()) {
            return null;
        }

        return MasterApproval::query()
            ->where('nik', $user->nik)
            ->where('approval_stage', strtoupper($stage))
            ->where($permission, true)
            ->where('can_view', true)
            ->whereDate('start_date', '<=', now()->toDateString())
            ->where(function ($query) {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', now()->toDateString());
            })
            ->first();
    }

    /**
     * Mengambil NIK pejabat asli yang sedang mendelegasikan
     * tugas kepada pengguna yang sedang login.
     */
    private function getDelegatedOriginalNiks(
        Request $request,
        string $stage
    ): array {
        $user = $request->user();

        if (!$user || !$user->nik) {
            return [];
        }

        $today = now()->toDateString();

        // Ambil delegasi yang sedang aktif.
        $substitutions = ApprovalSubstitution::query()
            ->where('substitute_nik', $user->nik)
            ->whereDate('start_date', '<=', $today)
            ->whereDate('end_date', '>=', $today)
            ->get();

        if ($substitutions->isEmpty()) {
            return [];
        }

        $originalNiks = $substitutions
            ->pluck('original_nik')
            ->unique()
            ->values()
            ->all();

        // Pastikan pejabat asli memang terdaftar sebagai approver
        // pada stage yang sedang diperiksa.
        return DB::table('master_approval_layer')
            ->whereIn('nik', $originalNiks)
            ->where('stage', strtoupper($stage))
            ->where('type', 'Approval')
            ->whereDate('start_date', '<=', $today)
            ->where(function ($query) use ($today) {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $today);
            })
            ->pluck('nik')
            ->unique()
            ->values()
            ->all();
    }


    /**
     * Memastikan pengguna merupakan pengganti pejabat yang
     * benar-benar ditugaskan pada request dan stage tersebut.
     */

    private function hasDelegatedAssignment(
        Request $request,
        VendorRequest $vendorRequest,
        string $stage,
        array $statuses = ['IN_PROGRESS']
    ): bool {
        $originalNiks = $this->getDelegatedOriginalNiks(
            $request,
            $stage
        );

        if (empty($originalNiks)) {
            return false;
        }

        return DB::table('form_approvals')
            ->where('vendor_request_id', $vendorRequest->id)
            ->where('stage', strtoupper($stage))
            ->whereIn('nik', $originalNiks)
            ->whereIn('status', $statuses)
            ->exists();
    }


    /**
     * Mengambil permission pengguna berdasarkan stage.
     */
    /**
     * Mengambil permission pengguna berdasarkan stage.
     */

    private function getStagePermissions(
        Request $request,
        string $stage
    ): array {
        $user = $request->user();

        $default = [
            'can_view' => false,
            'can_edit' => false,
            'can_approve' => false,
            'is_admin' => false,
            'is_delegated_only' => false,
        ];

        if (!$user) {
            return $default;
        }

        $upperStage = strtoupper($stage);

        // ADMIN
        if ($user->isAdmin()) {
            return [
                'can_view' => true,
                'can_edit' => true,
                'can_approve' => true,
                'is_admin' => true,
                'is_delegated_only' => false,
            ];
        }

        $roleName = strtoupper($user->role?->name ?? '');

        // Mapping role ke stage masing-masing.
        $roleAllowedStages = [
            'ASISTEN_KADIV' => ['ASISTEN_KADIV'],
            'KADIV' => ['KADIV'],
            'ACCOUNTING' => ['ACCOUNTING'],
            'TAX' => ['TAX'],
            'SAP' => ['SAP'],
        ];

        $hasRole = false;
        $canEdit = false;
        $canApprove = false;

        // Hak dasar REQUESTER dan PROCUREMENT.
        if (in_array($roleName, ['REQUESTER'], true)) {
            if (in_array($upperStage, ['REQUESTER', 'REJECTED'], true)) {
                $hasRole = true;
                $canEdit = $upperStage === 'REQUESTER';
            }
        }

        // Hak berdasarkan role approval.
        if (in_array(
            $upperStage,
            $roleAllowedStages[$roleName] ?? [],
            true
        )) {
            switch ($upperStage) {
                case 'ASISTEN_KADIV':
                case 'KADIV':
                    $hasRole = true;
                    $canApprove = true;
                    break;

                case 'ACCOUNTING':
                case 'TAX':
                case 'SAP':
                    $hasRole = true;
                    $canEdit = true;
                    $canApprove = true;
                    break;
            }
        }

        $today = now()->toDateString();

        // Check master_approval_layer milik pengguna sendiri.
        $inLayer = DB::table('master_approval_layer')
            ->where('stage', $upperStage)
            ->where('nik', $user->nik)
            ->whereDate('start_date', '<=', $today)
            ->where(function ($q) use ($today) {
                $q->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $today);
            })
            ->exists();

        if ($inLayer) {
            $hasRole = true;
            $canApprove = true;
        }

        // Check master_approvals milik pengguna sendiri.
        $approvals = MasterApproval::query()
            ->where('nik', $user->nik)
            ->where('approval_stage', $upperStage)
            ->whereDate('start_date', '<=', $today)
            ->where(function ($query) use ($today) {
                $query->whereNull('end_date')
                    ->orWhereDate('end_date', '>=', $today);
            })
            ->get();

        if ($approvals->isNotEmpty()) {
            $canViewOld = $approvals->contains(
                fn($item) => (bool) $item->can_view
            );

            $canEdit = $canEdit || (
                $canViewOld &&
                $approvals->contains(fn($item) => (bool) $item->can_edit)
            );

            $canApprove = $canApprove || (
                $canViewOld &&
                $approvals->contains(fn($item) => (bool) $item->can_approve)
            );

            if ($canViewOld) {
                $hasRole = true;
            }
        }

        // Hak akses delegasi jika pengguna tidak memiliki
        // hak akses asli untuk stage tersebut.
        $isDelegatedOnly = false;

        if (!$hasRole && !$canEdit && !$canApprove) {
            $delegatedOriginalNiks = $this->getDelegatedOriginalNiks(
                $request,
                $upperStage
            );

            if (!empty($delegatedOriginalNiks)) {
                $hasRole = true;
                $canApprove = true;

                // Hak edit mengikuti karakteristik stage.
                if (in_array(
                    $upperStage,
                    ['ACCOUNTING', 'TAX', 'SAP'],
                    true
                )) {
                    $canEdit = true;
                }

                $isDelegatedOnly = true;
            }
        }

        return [
            'can_view' => $hasRole || $canEdit || $canApprove,
            'can_edit' => $canEdit,
            'can_approve' => $canApprove,
            'is_admin' => false,
            'is_delegated_only' => $isDelegatedOnly,
        ];
    }


    /**
     * Memastikan pengguna merupakan Staff/PIC
     * yang ditunjuk untuk stage tertentu.
     */

    private function ensureStaffAccess(
        Request $request,
        VendorRequest $vendorRequest,
        string $stage
    ) {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $upperStage = strtoupper($stage);
        $isAdmin = $user->isAdmin();

        if (!$isAdmin) {
            $perms = $this->getStagePermissions(
                $request,
                $upperStage
            );

            if (!$perms['can_edit'] && !$perms['can_view']) {
                return response()->json([
                    'message' => 'Anda tidak memiliki akses Staff/PIC pada tahap ini.',
                ], 403);
            }

            // Batasi pengguna yang aksesnya hanya berasal dari delegasi.
            if (!empty($perms['is_delegated_only'])) {

                $requestType = strtoupper(
                    $vendorRequest->request_type ?? ''
                );

                $requestStatus = strtoupper(
                    $vendorRequest->status ?? ''
                );

                // New Vendor sudah disetujui SAP dan hanya menunggu Vendor Code.
                $allowedApprovalStatuses = (
                    $upperStage === 'SAP' &&
                    $requestType === 'CREATE' &&
                    $requestStatus === 'FORM_APPROVED'
                )
                    ? ['APPROVED']
                    : ['IN_PROGRESS'];

                $hasAssignment = $this->hasDelegatedAssignment(
                    $request,
                    $vendorRequest,
                    $upperStage,
                    $allowedApprovalStatuses
                );

                if (!$hasAssignment) {
                    return response()->json([
                        'message' => 'Anda tidak memiliki delegasi Staff/PIC untuk request ini.',
                    ], 403);
                }
            }
        }

        $isRequesterRevision = (
            $upperStage === 'REQUESTER' &&
            (
                strtoupper($vendorRequest->current_stage ?? '') === 'REJECTED' ||
                strtoupper($vendorRequest->status ?? '') === 'REJECTED'
            )
        );

        if (
            strtoupper($vendorRequest->current_stage ?? '') !== $upperStage &&
            !$isRequesterRevision
        ) {
            return response()->json([
                'message' => 'Request tidak berada pada tahap yang sesuai (' .
                    $vendorRequest->current_stage . ').',
            ], 422);
        }

        if (
            in_array(
                strtoupper($vendorRequest->status ?? ''),
                ['COMPLETED', 'DONE']
            ) ||
            (
                strtoupper($vendorRequest->status ?? '') === 'REJECTED' &&
                !$isRequesterRevision
            )
        ) {
            return response()->json([
                'message' => 'Request sudah berstatus ' .
                    $vendorRequest->status .
                    ' dan tidak dapat diedit.',
            ], 422);
        }

        return null;
    }


    /**
     * Mengambil Staff terakhir yang mengirimkan data
     * untuk stage yang sedang menunggu approval.
     */
    private function getSubmittedStaff(
        VendorRequest $vendorRequest,
        string $stage
    ): ?User {
        $history = $vendorRequest->approvalHistories()
            ->where('approval_stage', strtoupper($stage))
            ->where('status', 'Under Review')
            ->latest('acted_at')
            ->first();

        if (!$history || !$history->acted_by_nik) {
            return null;
        }

        return User::where('nik', $history->acted_by_nik)->first();
    }

    /**
     * Memastikan Kadiv yang login adalah divhead Staff
     * yang mengirimkan request dan mempunyai hak approve.
     */

    /**
     * Memastikan pengguna memiliki hak approval pada stage tertentu.
     * Tidak membatasi approval berdasarkan jabatan atau hubungan divhead.
     */

    private function ensureApprovalAccess(
        Request $request,
        VendorRequest $vendorRequest,
        string $stage
    ) {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $upperStage = strtoupper($stage);

        $isAdmin = $user->isAdmin();

        if (!$isAdmin) {
            $perms = $this->getStagePermissions(
                $request,
                $upperStage
            );

            if (empty($perms['can_approve'])) {
                return response()->json([
                    'message' => 'Anda tidak memiliki hak approval pada tahap ini.',
                ], 403);
            }

            // Jika akses hanya berasal dari delegasi,
            // pastikan request memang ditugaskan kepada pejabat asli.
            if (!empty($perms['is_delegated_only'])) {
                $hasDelegatedAssignment = $this->hasDelegatedAssignment(
                    $request,
                    $vendorRequest,
                    $upperStage
                );

                if (!$hasDelegatedAssignment) {
                    return response()->json([
                        'message' => 'Anda tidak memiliki delegasi approval untuk request ini.',
                    ], 403);
                }
            }
        }

        // Pastikan request berada pada stage yang benar.
        if (
            strtoupper($vendorRequest->current_stage ?? '') !== $upperStage
        ) {
            return response()->json([
                'message' => 'Request tidak berada pada tahap yang sesuai (' .
                    $vendorRequest->current_stage . ').',
            ], 422);
        }

        // Pastikan request belum selesai atau ditolak.
        if (in_array(
            strtoupper($vendorRequest->status ?? ''),
            ['REJECTED', 'COMPLETED', 'DONE'],
            true
        )) {
            return response()->json([
                'message' => 'Request sudah berstatus ' .
                    $vendorRequest->status .
                    ' dan tidak dapat diproses lagi.',
            ], 422);
        }

        return null;
    }


    /*
    |--------------------------------------------------------------------------
    | SEMUA REQUEST
    |--------------------------------------------------------------------------
    */

    public function index()
    {
        $requests = VendorRequest::with([
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'requester',
        ])
            ->latest()
            ->get();

        return response()->json($requests);
    }


    /*
    |--------------------------------------------------------------------------
    | ALL NEW VENDOR REQUESTS
    |--------------------------------------------------------------------------
    |
    | Mengambil seluruh pengajuan New Vendor dari semua tahap.
    | Digunakan pada halaman Admin > New Vendor.
    |
*/



    public function allNewVendorRequests(Request $request)
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $query = VendorRequest::with([
            // Data vendor jika sudah selesai approval
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'vendor.bankAccounts',
            'vendor.documents',
            'vendor.accountGroup',
            'vendor.reconAccount',
            'vendor.paymentTerm',
            'vendor.withholdingTaxes',

            // Data staging selama proses pengajuan
            'details' => function ($q) {
                $q->orderByDesc('id');
            },
            'bankAccounts.documents',
            'documents',

            // Data requester dan approval
            'requester',
            'approvalHistories.actor',
        ])
            ->where('request_type', 'CREATE');

        // Jika bukan Admin, tampilkan pengajuan milik user atau divisinya
        if (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('requested_by_nik', $user->nik)
                    ->orWhere('requested_by_email', $user->email);

                if (!empty($user->division)) {
                    $q->orWhereHas('requester', function ($rq) use ($user) {
                        $rq->where('division', $user->division);
                    });
                }
            });
        }

        $requests = $query->latest()->get();

        // Informasi Cancel Approve dan Reject terakhir
        $requests->each(function ($vendorRequest) {

            $histories = $vendorRequest->approvalHistories
                ->sortByDesc('acted_at');

            $stageLabels = [
                'REQUESTER' => 'Requester',
                'ASISTEN_KADIV' => 'Asisten Kadiv',
                'KADIV' => 'Kadiv',
                'ACCOUNTING' => 'Accounting',
                'TAX' => 'Tax',
                'SAP' => 'SAP',
            ];

            // =========================================
            // INFORMASI CANCEL APPROVE TERAKHIR
            // =========================================

            $cancelApprove = $histories->first(function ($history) {
                return strtoupper(trim($history->status ?? '')) === 'CANCEL_APPROVE';
            });

            $vendorRequest->cancel_approve_info = $cancelApprove ? [
                'stage' => $cancelApprove->approval_stage,
                'stage_label' => $stageLabels[$cancelApprove->approval_stage]
                    ?? $cancelApprove->approval_stage,
                'name' => $cancelApprove->acted_by_name,
                'email' => $cancelApprove->acted_by_email,
                'nik' => $cancelApprove->acted_by_nik,
                'notes' => $cancelApprove->notes,
                'acted_at' => $cancelApprove->acted_at,
            ] : null;


            // =========================================
            // INFORMASI REJECT TERAKHIR
            // =========================================

            $rejection = $histories->first(function ($history) {
                return strtoupper(trim($history->status ?? '')) === 'REJECTED';
            });

            $vendorRequest->rejection_info = $rejection ? [
                'stage' => $rejection->approval_stage,
                'stage_label' => $stageLabels[$rejection->approval_stage]
                    ?? $rejection->approval_stage,
                'name' => $rejection->acted_by_name,
                'email' => $rejection->acted_by_email,
                'nik' => $rejection->acted_by_nik,
                'notes' => $rejection->notes,
                'acted_at' => $rejection->acted_at,
            ] : null;
        });

        return response()->json([
            'message' => 'Data pengajuan New Vendor berhasil diambil.',
            'data' => $requests,
        ], 200);
    }


    public function allExistingVendorRequests(Request $request)
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $query = VendorRequest::with([
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'vendor.bankAccounts',
            'vendor.documents',
            'vendor.accountGroup',
            'vendor.reconAccount',
            'vendor.paymentTerm',
            'vendor.withholdingTaxes',
            'requester',
            'approvalHistories.actor',
            'details',
        ])
            ->where('request_type', 'UPDATE')
            ->whereNotIn('status', ['DRAFT', 'draft']);

        // Jika bukan Admin (misalnya Requester), hanya tampilkan pengajuan terkait akun user itu sendiri
        if (!$user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('requested_by_nik', $user->nik)
                    ->orWhere('requested_by_email', $user->email);
            });
        }

        $requests = $query->latest('submitted_at')->latest('id')->get();

        // Tambahkan informasi penolakan terakhir.
        $requests->each(function ($vendorRequest) {
            $rejection = $vendorRequest->approvalHistories
                ->whereIn('status', ['Rejected', 'REJECTED'])
                ->sortByDesc('acted_at')
                ->first();

            if (!$rejection) {
                $vendorRequest->rejection_info = null;
                return;
            }

            $stageLabels = [
                'REQUESTER' => 'Requester',
                'ASISTEN_KADIV' => 'Asisten Kadiv',
                'KADIV' => 'Kadiv SCM',
                'ACCOUNTING' => 'Accounting',
                'TAX' => 'Tax',
                'SAP' => 'SAP',
            ];

            $vendorRequest->rejection_info = [
                'stage' => $rejection->approval_stage,
                'name' => $rejection->actor?->name ?? $rejection->acted_by_name,
                'role' => $rejection->approval_stage,
                'label' => 'Ditolak pada tahap ' . ($stageLabels[$rejection->approval_stage] ?? $rejection->approval_stage),
                'notes' => $rejection->notes,
                'acted_at' => $rejection->acted_at,
            ];
        });

        return response()->json([
            'message' => 'Data pengajuan Update Vendor berhasil diambil.',
            'data' => $requests,
        ], 200);
    }

    /*
    |--------------------------------------------------------------------------
    | REQUEST BERDASARKAN STAGE
    |--------------------------------------------------------------------------
    |
    */

    public function byStage(Request $request, $stage)
    {
        $allowedStages = [
            'REQUESTER',
            'ASISTEN_KADIV',
            'KADIV',
            'ACCOUNTING',
            'TAX',
            'SAP',
        ];

        $stage = strtoupper($stage);

        if (!in_array($stage, $allowedStages, true)) {
            return response()->json([
                'success' => false,
                'message' => 'Stage tidak valid.',
            ], 422);
        }

        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        }

        $permissions = $this->getStagePermissions($request, $stage);

        if (
            empty($permissions['can_view']) &&
            empty($permissions['is_admin'])
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Anda tidak memiliki akses untuk melihat request pada tahap ini.',
            ], 403);
        }

        $query = VendorRequest::with([
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'vendor.bankAccounts',
            'vendor.documents',
            'vendor.accountGroup',
            'vendor.reconAccount',
            'vendor.paymentTerm',
            'vendor.withholdingTaxes',
            'requester',
            'approvalHistories.actor',
            'details',
        ]);

        /*
    |--------------------------------------------------------------------------
    | FILTER JENIS PENGAJUAN
    |--------------------------------------------------------------------------
    */

        if ($request->filled('type')) {
            $reqType = strtoupper($request->query('type'));

            if (in_array($reqType, ['UPDATE', 'EXISTING'], true)) {
                $query->whereIn('request_type', [
                    'UPDATE',
                    'EXISTING',
                    'IMPORT_EXISTING',
                ]);
            } else {
                $query->whereIn('request_type', [
                    'CREATE',
                    'NEW',
                ]);
            }
        } else {
            $query->whereIn('request_type', [
                'CREATE',
                'UPDATE',
                'NEW',
                'EXISTING',
                'IMPORT_EXISTING',
            ]);
        }


        /*
|--------------------------------------------------------------------------
| FILTER BERDASARKAN STAGE
|--------------------------------------------------------------------------
*/


        $isAdmin = !empty($permissions['is_admin']);
        $isDelegatedOnly = !empty($permissions['is_delegated_only']);

        if ($isDelegatedOnly) {
            $originalNiks = $this->getDelegatedOriginalNiks(
                $request,
                $stage
            );

            if (empty($originalNiks)) {
                return response()->json([
                    'success' => true,
                    'message' => 'Tidak ada request yang ditugaskan kepada Anda.',
                    'data' => [],
                    'permissions' => $permissions,
                ]);
            }

            if ($stage === 'SAP') {
                $query->where(function ($requestQuery) use (
                    $originalNiks,
                    $stage
                ) {
                    // Update Vendor atau approval SAP yang masih berjalan.
                    $requestQuery->whereHas('formApprovals', function ($q) use (
                        $originalNiks,
                        $stage
                    ) {
                        $q->where('stage', $stage)
                            ->whereIn('nik', $originalNiks)
                            ->where('status', 'IN_PROGRESS');
                    });

                    // New Vendor yang sudah disetujui SAP,
                    // tetapi belum memasukkan Vendor Code.
                    $requestQuery->orWhere(function ($q) use (
                        $originalNiks,
                        $stage
                    ) {
                        $q->where('request_type', 'CREATE')
                            ->where('status', 'FORM_APPROVED')
                            ->whereHas('formApprovals', function ($approvalQuery) use (
                                $originalNiks,
                                $stage
                            ) {
                                $approvalQuery->where('stage', $stage)
                                    ->whereIn('nik', $originalNiks)
                                    ->where('status', 'APPROVED');
                            });
                    });
                });
            } else {
                $query->whereHas('formApprovals', function ($q) use (
                    $originalNiks,
                    $stage
                ) {
                    $q->where('stage', $stage)
                        ->whereIn('nik', $originalNiks)
                        ->where('status', 'IN_PROGRESS');
                });
            }
        }




        if ($stage === 'REQUESTER' && !$isAdmin) {
            $query->whereNotIn('status', [
                'DRAFT',
                'COMPLETED',
                'APPROVED',
                'DONE',
                'REJECTED',
                'CANCEL_APPROVAL',
                'CANCEL_APPROVE',
                'CANCELLED',
                'CANCELED',
            ]);

            $query->whereNotIn('current_stage', [
                'COMPLETED',
                'REJECTED',
            ]);
        } else {
            $query->where('current_stage', $stage);
        }


        /*
|--------------------------------------------------------------------------
| FILTER STATUS UNTUK APPROVER
|--------------------------------------------------------------------------
*/


        if ($stage !== 'REQUESTER') {
            $excludedStatuses = [
                'COMPLETED',
                'APPROVED',
                'DONE',
                'REJECTED',
                'CANCELLED',
                'CANCELED',
            ];

            // FORM_APPROVED harus tetap terlihat oleh SAP
            // untuk proses memasukkan Vendor Code New Vendor.
            if ($stage === 'SAP' && $isDelegatedOnly) {
                $excludedStatuses = array_diff(
                    $excludedStatuses,
                    ['APPROVED']
                );
            }

            $query->whereNotIn('status', $excludedStatuses);
        }



        /*
    |--------------------------------------------------------------------------
    | URUTKAN DATA
    |--------------------------------------------------------------------------
    */

        $vendorRequests = $query
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Data pengajuan berhasil diambil.',
            'data' => $vendorRequests,
            'permissions' => $permissions,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | DETAIL REQUEST
    |--------------------------------------------------------------------------
    */

    public function show(Request $request, $id)
    {
        $requestData = VendorRequest::with(array_merge(
            $this->vendorRelations(),
            [
                'vendor.documents',
                'vendor.bankAccounts.documents',
                'bankAccounts.documents',
                'documents',
            ]
        ))->findOrFail($id);

        if (!in_array(strtoupper($requestData->request_type), [
            'CREATE',
            'NEW',
            'UPDATE',
            'EXISTING'
        ], true)) {
            return response()->json([
                'message' => 'Request tidak ditemukan atau tidak dapat diakses.',
            ], 404);
        }

        $stage = strtoupper($requestData->current_stage ?? 'ASISTEN_KADIV');

        $permissions = $this->getStagePermissions($request, $stage);

        $user = $request->user();
        $roleName = strtoupper($user?->role?->name ?? '');


        // ==========================================
        // CEK HAK AKSES
        // ==========================================

        if ($user && !$user->isAdmin()) {

            $roleAllowedStages = [
                'REQUESTER' => ['REQUESTER', 'REJECTED'],
                'ASISTEN_KADIV' => ['ASISTEN_KADIV'],
                'KADIV' => ['KADIV'],
                'ACCOUNTING' => ['ACCOUNTING'],
                'TAX' => ['TAX'],
                'SAP' => ['SAP'],
            ];

            $allowedStages = $roleAllowedStages[$roleName] ?? [];

            // Akses berdasarkan role sendiri.
            $isMyStage = in_array($stage, $allowedStages, true);

            // Akses berdasarkan delegasi aktif.
            $isDelegatedStage = false;

            if (!empty($permissions['is_delegated_only'])) {
                $isDelegatedStage = $this->hasDelegatedAssignment(
                    $request,
                    $requestData,
                    $stage
                );
            }

            $isRequesterOfRequest = (
                $requestData->requested_by_nik === $user->nik ||
                $requestData->requested_by_email === $user->email
            );

            $isMyDraft = (
                strtoupper($requestData->request_type) === 'CREATE' &&
                strtoupper($requestData->status ?? '') === 'DRAFT' &&
                $isRequesterOfRequest
            );

            $wasInvolved = $requestData->approvalHistories()
                ->where('acted_by_nik', $user->nik)
                ->exists();

            if (
                !$isMyStage &&
                !$isDelegatedStage &&
                !$isRequesterOfRequest &&
                !$wasInvolved &&
                !$isMyDraft
            ) {
                return response()->json([
                    'message' => 'Anda tidak memiliki hak akses untuk melihat pengajuan pada tahap ini.',
                ], 403);
            }

            $permissions['can_view'] = true;
        } else {
            $permissions['can_view'] = true;
        }


        // ==========================================
        // PERMISSION REJECTED
        // ==========================================

        if (
            (
                strtoupper($requestData->status ?? '') === 'REJECTED' ||
                strtoupper($requestData->current_stage ?? '') === 'REJECTED'
            ) &&
            (
                in_array($roleName, ['REQUESTER']) ||
                ($user && $user->isAdmin())
            )
        ) {
            $permissions['can_edit'] = true;
        }

        // ==========================================
        // PERMISSION DRAFT CREATE
        // ==========================================

        if (
            strtoupper($requestData->request_type) === 'CREATE' &&
            in_array(
                strtoupper($requestData->status ?? ''),
                ['DRAFT', 'CANCEL_APPROVE'],
                true
            ) &&
            $user &&
            (
                $requestData->requested_by_nik === $user->nik ||
                $requestData->requested_by_email === $user->email
            )
        ) {
            $permissions['can_view'] = true;
            $permissions['can_edit'] = true;
        }

        // ==========================================
        // AMBIL DETAIL TERBARU
        // ==========================================

        $latestDetail = $requestData->details()
            ->latest()
            ->first();

        $requestData->diff_data = $latestDetail?->diff_data ?? [];
        $requestData->old_data = $latestDetail?->old_data ?? [];

        $newData = $latestDetail?->new_data ?? [];

        if (is_string($newData)) {
            $newData = json_decode($newData, true) ?? [];
        }

        if (!is_array($newData)) {
            $newData = [];
        }

        // ==========================================
        // LOOKUP PAYMENT TERM
        // ==========================================

        $paymentTermId = $newData['payment_term_id'] ?? null;

        if ($paymentTermId) {
            $paymentTerm = PaymentTerm::find($paymentTermId);

            $newData['payment_term'] = $paymentTerm ? [
                'id' => $paymentTerm->id,
                'code' => $paymentTerm->code,
                'name' => $paymentTerm->name,
            ] : null;
        }

        // ==========================================
        // LOOKUP ACCOUNT GROUP
        // ==========================================

        $accountGroupId = $newData['account_group_id'] ?? null;

        if ($accountGroupId) {
            $accountGroup = AccountGroup::find($accountGroupId);

            $newData['account_group'] = $accountGroup ? [
                'id' => $accountGroup->id,
                'code' => $accountGroup->code,
                'name' => $accountGroup->name,
            ] : null;
        }

        // ==========================================
        // LOOKUP RECON ACCOUNT
        // ==========================================

        $reconAccountId = $newData['recon_account_id'] ?? null;

        if ($reconAccountId) {
            $reconAccount = ReconAccount::find($reconAccountId);

            $newData['recon_account'] = $reconAccount ? [
                'id' => $reconAccount->id,
                'code' => $reconAccount->code,
                'name' => $reconAccount->name,
            ] : null;
        }

        // ==========================================
        // LOOKUP WITHHOLDING TAX
        // ==========================================

        $withholdingTaxIds = $newData['withholding_tax_ids'] ?? [];

        if (is_string($withholdingTaxIds)) {
            $withholdingTaxIds = json_decode($withholdingTaxIds, true) ?? [];
        }

        if (!is_array($withholdingTaxIds)) {
            $withholdingTaxIds = [];
        }

        $newData['withholding_taxes'] = WithholdingTax::whereIn(
            'id',
            $withholdingTaxIds
        )->get([
            'id',
            'name',
        ])->toArray();

        // ==========================================
        // LOOKUP KATEGORI SUBCATEGORY
        // ==========================================

        $vendorSubcategories = $newData['vendor_subcategories'] ?? [];

        if (is_array($vendorSubcategories)) {

            foreach ($vendorSubcategories as &$subcategory) {

                $categoryId = $subcategory['category_id'] ?? null;

                if ($categoryId) {
                    $category = VendorCategory::find($categoryId);

                    $subcategory['category_name'] = $category
                        ? ($category->name ?? $category->category_desc)
                        : null;
                } else {
                    $subcategory['category_name'] = null;
                }
            }

            unset($subcategory);
        }

        $newData['vendor_subcategories'] = $vendorSubcategories;

        // ==========================================
        // AMBIL REKENING STAGING BESERTA DOKUMENNYA
        // ==========================================

        $stagedBankAccounts = $requestData->bankAccounts
            ->map(function ($bankAccount) {
                return [
                    'id' => $bankAccount->id,
                    'vendor_id' => $bankAccount->vendor_id,
                    'vendor_request_id' => $bankAccount->vendor_request_id,

                    // ID rekening master yang menjadi sumber perubahan
                    'source_bank_account_id' => $bankAccount->source_bank_account_id,

                    'bank_name' => $bankAccount->bank_name,
                    'swift_code' => $bankAccount->swift_code,
                    'account_name' => $bankAccount->account_name,
                    'account_number' => $bankAccount->account_number,

                    // Dokumen yang terhubung ke ID rekening staging
                    'documents' => $bankAccount->documents
                        ->map(function ($document) {
                            return [
                                'id' => $document->id,
                                'bank_account_id' => $document->bank_account_id,
                                'document_type' => $document->document_type,
                                'file_name' => $document->file_name,
                                'file_path' => $document->file_path,
                                'version' => $document->version,
                            ];
                        })
                        ->values(),
                ];
            })
            ->values()
            ->toArray();

        $newData['staged_bank_accounts'] = $stagedBankAccounts;

        // ==========================================
        // SIMPAN DATA TERBARU KE RESPONSE
        // ==========================================

        $requestData->new_data = $newData;

        // ==========================================
        // AMBIL HISTORI CANCEL APPROVE DAN REJECT
        // ==========================================

        $approvalHistories = $requestData->approvalHistories()
            ->orderByDesc('acted_at')
            ->orderByDesc('id')
            ->get([
                'id',
                'approval_stage',
                'acted_by_name',
                'acted_by_nik',
                'acted_by_email',
                'status',
                'notes',
                'acted_at',
            ]);

        $stageLabels = [
            'REQUESTER' => 'Requester',
            'ASISTEN_KADIV' => 'Asisten Kadiv',
            'KADIV' => 'Kadiv',
            'ACCOUNTING' => 'Accounting',
            'TAX' => 'Tax',
            'SAP' => 'SAP',
        ];

        $cancelHistory = $approvalHistories->first(function ($history) {
            return strtoupper(trim($history->status ?? '')) === 'CANCEL_APPROVE';
        });

        $rejectHistory = $approvalHistories->first(function ($history) {
            return strtoupper(trim($history->status ?? '')) === 'REJECTED';
        });

        $requestData->cancel_approve_info = $cancelHistory ? [
            'id' => $cancelHistory->id,
            'stage' => $cancelHistory->approval_stage,
            'stage_label' => $stageLabels[strtoupper($cancelHistory->approval_stage ?? '')] ?? $cancelHistory->approval_stage,
            'name' => $cancelHistory->acted_by_name,
            'nik' => $cancelHistory->acted_by_nik,
            'email' => $cancelHistory->acted_by_email,
            'reason' => $cancelHistory->notes,
            'acted_at' => $cancelHistory->acted_at,
        ] : null;

        $requestData->rejection_info = $rejectHistory ? [
            'id' => $rejectHistory->id,
            'stage' => $rejectHistory->approval_stage,
            'stage_label' => $stageLabels[strtoupper($rejectHistory->approval_stage ?? '')] ?? $rejectHistory->approval_stage,
            'name' => $rejectHistory->acted_by_name,
            'nik' => $rejectHistory->acted_by_nik,
            'email' => $rejectHistory->acted_by_email,
            'reason' => $rejectHistory->notes,
            'acted_at' => $rejectHistory->acted_at,
        ] : null;

        $requestData->is_update = in_array(
            strtoupper($requestData->request_type),
            ['UPDATE', 'EXISTING'],
            true
        );

        return response()->json([
            'data' => $requestData,
            'permissions' => $permissions,
        ]);
    }
    /*
    |--------------------------------------------------------------------------
    | UPDATE PROCUREMENT
    |--------------------------------------------------------------------------
    |
    |
    */

    public function updateProcurement(Request $request, $id)
    {
        /*
    |--------------------------------------------------------------------------
    | VALIDASI INPUT
    |--------------------------------------------------------------------------
    */

        $validated = $request->validate([
            // DATA PERUSAHAAN
            'nama_perusahaan' => 'required|string|max:255',
            'search_term' => 'nullable|string|max:255',
            'pic_vendor' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:50',
            'mobile_phone' => 'nullable|string|max:50',
            'fax' => 'nullable|string|max:50',

            // KATEGORI DAN SUBKATEGORI
            'vendor_subcategories' => [
                'required_if:action,submit',
                'array',
            ],

            'vendor_subcategories.*.category_id' => [
                'required',
                'integer',
                'exists:vendor_categories,id',
            ],

            'vendor_subcategories.*.subcategory' => [
                'required',
                'in:Material,Jasa',
            ],

            'business_type' => 'nullable|string|max:255',
            'npwp' => 'nullable|string|max:100',

            'address' => 'nullable|string',
            'city' => 'nullable|string|max:255',
            'postal_code' => 'nullable|string|max:20',
            'country' => 'nullable|string|max:100',

            'action' => 'required|in:draft,submit',

            // BANK ACCOUNTS
            'bank_accounts' => [
                'required',
                'array',
                'min:1',
            ],

            'bank_accounts.*.id' => [
                'nullable',
                'integer',
                'distinct',
            ],

            'bank_accounts.*.bank_name' => [
                'required_if:action,submit',
                'string',
                'max:255',
            ],

            'bank_accounts.*.account_number' => [
                'required_if:action,submit',
                'string',
                'max:100',
            ],

            'bank_accounts.*.account_name' => [
                'required_if:action,submit',
                'string',
                'max:255',
            ],

            'bank_accounts.*.swift_code' => [
                'nullable',
                'string',
                'max:50',
            ],

            // DOKUMEN REKENING
            'bank_accounts.*.documents' => [
                'sometimes',
                'array',
            ],

            'bank_accounts.*.documents.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            // DATA PAYMENT DAN SAP
            'payment_method' => 'nullable|string|max:255',
            'company_code_purch_org' => 'nullable|string|max:255',
            'payment_term_id' => 'nullable|exists:payment_terms,id',
            'payment_term_other' => 'nullable|string|max:255',
            'order_currency' => 'nullable|string|max:20',
            'order_currency_other' => 'nullable|string|max:255',

            // DOKUMEN UMUM VENDOR
            'dokumen_umum' => 'sometimes|array',

            'struktur_organisasi_files' => ['sometimes', 'array'],
            'struktur_organisasi_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'akta_pendirian_files' => ['sometimes', 'array'],
            'akta_pendirian_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'akta_perubahan_files' => ['sometimes', 'array'],
            'akta_perubahan_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'company_profile_files' => ['sometimes', 'array'],
            'company_profile_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'npwp_sppkp_files' => ['sometimes', 'array'],
            'npwp_sppkp_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'nib_files' => ['sometimes', 'array'],
            'nib_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'identitas_pengurus_files' => ['sometimes', 'array'],
            'identitas_pengurus_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'laporan_keuangan_files' => ['sometimes', 'array'],
            'laporan_keuangan_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'dokumentasi_lokasi_files' => ['sometimes', 'array'],
            'dokumentasi_lokasi_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'bpjs_ketenagakerjaan_files' => ['sometimes', 'array'],
            'bpjs_ketenagakerjaan_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'perizinan_pekerjaan_files' => ['sometimes', 'array'],
            'perizinan_pekerjaan_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'sertifikasi_kompetensi_files' => ['sometimes', 'array'],
            'sertifikasi_kompetensi_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],

            'dokumen_pendukung_files' => ['sometimes', 'array'],
            'dokumen_pendukung_files.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:5120',
            ],
        ]);

        // CEK DUPLIKASI KATEGORI DAN SUBKATEGORI
        $subcategoryError = $this->validateVendorSubcategories(
            $validated['vendor_subcategories'] ?? []
        );

        if ($subcategoryError) {
            return response()->json([
                'message' => $subcategoryError,
            ], 422);
        }

        /*
        |--------------------------------------------------------------------------
        | AMBIL REQUEST
        |--------------------------------------------------------------------------
        */

        $vendorRequest = VendorRequest::with('vendor')
            ->findOrFail($id);

        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'REQUESTER'
        )) {
            return $response;
        }

        if (!in_array(strtoupper($vendorRequest->request_type), ['CREATE', 'UPDATE'], true)) {
            return response()->json([
                'message' => 'Request ini bukan pengajuan vendor yang valid.',
            ], 422);
        }

        // New Vendor requests are staged on the request until approval. They do
        // not have a vendor master row yet, so save their draft to the request
        // snapshot and request-scoped bank/document tables.
        if (
            $validated['action'] === 'draft'
            && strtoupper($vendorRequest->request_type) === 'CREATE'
            && !$vendorRequest->vendor
        ) {
            return $this->saveNewVendorProcurementDraft(
                $request,
                $vendorRequest,
                $validated
            );
        }

        DB::beginTransaction();

        try {
            $vendor = $vendorRequest->vendor;

            /*
        |--------------------------------------------------------------------------
        | 1. UPDATE DATA UTAMA VENDOR
        |--------------------------------------------------------------------------
        */

            $vendor->update([
                'nama_perusahaan' => $validated['nama_perusahaan'],
                'search_term' => $validated['search_term'] ?? null,
                'pic_vendor' => $validated['pic_vendor'] ?? null,
                'email' => $validated['email'] ?? null,
                'phone' => $validated['phone'] ?? null,
                'mobile_phone' => $validated['mobile_phone'] ?? null,
                'fax' => $validated['fax'] ?? null,

                'business_type' => $validated['business_type'] ?? null,
                'npwp' => $validated['npwp'] ?? null,

                'address' => $validated['address'] ?? null,
                'city' => $validated['city'] ?? null,
                'postal_code' => $validated['postal_code'] ?? null,
                'country' => $validated['country'] ?? null,

                'company_code_purch_org' =>
                $validated['company_code_purch_org']
                    ?? '1200 / 1300 (All Comp. Code)',

                'payment_term_id' => $validated['payment_term_id'] ?? null,
                'payment_term_other' => $validated['payment_term_other'] ?? null,

                'order_currency' => $validated['order_currency'] ?? null,
                'order_currency_other' => $validated['order_currency_other'] ?? null,

                'payment_method' =>
                $validated['payment_method'] ?? 'Transfer',
            ]);

            // ==========================================
            // UPDATE KATEGORI DAN SUBKATEGORI
            // ==========================================

            if (array_key_exists('vendor_subcategories', $validated)) {

                // Hapus kombinasi lama.
                $vendor->vendorSubcategories()->delete();

                // Simpan kombinasi terbaru.
                $this->saveVendorSubcategories(
                    $vendor,
                    $validated['vendor_subcategories']
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 2. HELPER MENYIMPAN DOKUMEN
        |--------------------------------------------------------------------------
        |
        | bank_account_id NULL = dokumen umum vendor.
        | bank_account_id berisi ID = dokumen rekening.
        |
        */

            $saveDocument = function (
                $file,
                string $documentType,
                ?int $bankAccountId = null
            ) use ($vendor, $request) {

                if (!$file || !$file->isValid()) {
                    return;
                }

                $versionQuery = VendorDocument::where(
                    'vendor_id',
                    $vendor->id
                )
                    ->where('document_type', $documentType);

                if ($bankAccountId === null) {
                    $versionQuery->whereNull('bank_account_id');
                } else {
                    $versionQuery->where(
                        'bank_account_id',
                        $bankAccountId
                    );
                }

                $nextVersion = (
                    (int) $versionQuery->max('version')
                ) + 1;

                $folderPath = 'vendor-documents/' . $vendor->id . '/' . strtolower(preg_replace('/[^A-Za-z0-9_\-]/', '_', $documentType));

                $filePath = $file->store(
                    $folderPath,
                    'public'
                );

                VendorDocument::create([
                    'vendor_id' => $vendor->id,
                    'bank_account_id' => $bankAccountId,
                    'document_type' => $documentType,
                    'file_name' => $file->getClientOriginalName(),
                    'file_path' => $filePath,
                    'version' => $nextVersion,
                    'uploaded_by' => $request->user()?->id,
                ]);
            };

            /*
        |--------------------------------------------------------------------------
        | 3. UPDATE DAN SIMPAN BANK ACCOUNTS
        |--------------------------------------------------------------------------
        */

            $bankAccounts = $validated['bank_accounts'] ?? [];

            $existingBankIds = $vendor->bankAccounts()
                ->pluck('id')
                ->map(fn($bankId) => (int) $bankId)
                ->all();

            foreach ($bankAccounts as $index => $bank) {

                // Lewati rekening yang benar-benar kosong saat Draft.
                if (
                    blank($bank['bank_name'] ?? null) &&
                    blank($bank['account_number'] ?? null) &&
                    blank($bank['account_name'] ?? null) &&
                    blank($bank['swift_code'] ?? null)
                ) {
                    continue;
                }

                $bankData = [
                    'bank_name' => $bank['bank_name'] ?? null,
                    'account_number' => $bank['account_number'] ?? null,
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ];

                // UPDATE REKENING LAMA
                if (!empty($bank['id'])) {

                    $bankId = (int) $bank['id'];

                    if (!in_array($bankId, $existingBankIds, true)) {
                        throw \Illuminate\Validation\ValidationException::withMessages([
                            'bank_accounts' => [
                                'Rekening yang dipilih tidak ditemukan pada vendor ini.',
                            ],
                        ]);
                    }

                    $bankAccount = $vendor->bankAccounts()
                        ->where('id', $bankId)
                        ->firstOrFail();

                    $bankAccount->update($bankData);
                } else {

                    // TAMBAH REKENING BARU
                    $bankAccount = $vendor->bankAccounts()
                        ->create($bankData);
                }

                /*
            |--------------------------------------------------------------------------
            | 4. SIMPAN DOKUMEN REKENING
            |--------------------------------------------------------------------------
            */

                $bankDocuments = $request->file(
                    "bank_accounts.{$index}.documents",
                    []
                );

                foreach ($bankDocuments as $file) {
                    $saveDocument(
                        $file,
                        'REKENING',
                        (int) $bankAccount->id
                    );
                }
            }

            /*
        |--------------------------------------------------------------------------
        | 5. SIMPAN DOKUMEN UMUM VENDOR
        |--------------------------------------------------------------------------
        */

            $generalDocuments = [
                'struktur_organisasi_files' => 'STRUKTUR_ORGANISASI',
                'akta_pendirian_files' => 'AKTA_PENDIRIAN',
                'akta_perubahan_files' => 'AKTA_PERUBAHAN',
                'company_profile_files' => 'COMPANY_PROFILE',
                'npwp_sppkp_files' => 'NPWP_SPPKP',
                'nib_files' => 'NIB',
                'identitas_pengurus_files' => 'IDENTITAS_PENGURUS',
                'laporan_keuangan_files' => 'LAPORAN_KEUANGAN',
                'dokumentasi_lokasi_files' => 'DOKUMENTASI_LOKASI',
                'bpjs_ketenagakerjaan_files' => 'BPJS_KETENAGAKERJAAN',
                'perizinan_pekerjaan_files' => 'PERIZINAN_PEKERJAAN',
                'sertifikasi_kompetensi_files' => 'SERTIFIKASI_KOMPETENSI',
                'dokumen_pendukung_files' => 'DOKUMEN_PENDUKUNG',
            ];

            foreach ($generalDocuments as $field => $documentType) {

                $files = $request->file($field, []);

                foreach ($files as $file) {
                    $saveDocument(
                        $file,
                        $documentType,
                        null
                    );
                }
            }

            /*
        |--------------------------------------------------------------------------
        | 6. DRAFT PROCUREMENT
        |--------------------------------------------------------------------------
        */

            if ($validated['action'] === 'draft') {

                $vendorRequest->update([
                    'form_number' => $vendorRequest->form_number
                        ?: $this->createRequestNumber($vendorRequest->request_type ?: 'CREATE'),
                    'status' => 'DRAFT',
                    'current_stage' => 'REQUESTER',
                    'submitted_at' => null,
                ]);

                DB::commit();

                return response()->json([
                    'message' => 'Draft Requester berhasil disimpan.',
                    'data' => $vendorRequest
                        ->fresh()
                        ->load($this->vendorRelations()),
                ]);
            }

            /*
        |--------------------------------------------------------------------------
        | 7. SUBMIT PROCUREMENT
        |--------------------------------------------------------------------------
        */

            $vendorRequest->update([
                'form_number' => $vendorRequest->form_number
                    ?: $this->createRequestNumber($vendorRequest->request_type ?: 'CREATE'),

                'status' => 'PENDING_L1',
                'current_stage' => 'ASISTEN_KADIV',
                'submitted_at' => now(),
                'rejection_reason' => null,
                'cancellation_reason' => null,
            ]);

            // Reset status FormApproval jika sebelumnya ditolak
            \App\Models\FormApproval::where('vendor_request_id', $vendorRequest->id)
                ->where('status', 'REJECTED')
                ->update(['status' => 'WAITING']);

            \App\Models\FormApproval::where('vendor_request_id', $vendorRequest->id)
                ->where('stage', 'ASISTEN_KADIV')
                ->update(['status' => 'IN_PROGRESS']);

            $this->recordApprovalHistory(
                $vendorRequest,
                'REQUESTER',
                $this->getCurrentNik($request),
                'Submitted'
            );

            /*
            |--------------------------------------------------------------------------
            | 8. COMMIT
            |--------------------------------------------------------------------------
            */

            DB::commit();

            return response()->json([
                'message' => 'Vendor berhasil disubmit dan dikirim ke Kadiv.',
                'data' => $vendorRequest
                    ->fresh()
                    ->load($this->vendorRelations()),
            ]);
        } catch (\Throwable $e) {

            DB::rollBack();

            report($e);

            return response()->json([
                'message' => 'Gagal memperbarui vendor.',
                'error' => config('app.debug')
                    ? $e->getMessage()
                    : 'Terjadi kesalahan saat menyimpan data vendor.',
            ], 500);
        }
    }

    private function saveNewVendorProcurementDraft(
        Request $request,
        VendorRequest $vendorRequest,
        array $validated
    ) {
        DB::beginTransaction();

        try {
            $fileFields = [
                'bank_documents',
                'struktur_organisasi_files',
                'akta_pendirian_files',
                'akta_perubahan_files',
                'company_profile_files',
                'npwp_sppkp_files',
                'nib_files',
                'identitas_pengurus_files',
                'laporan_keuangan_files',
                'dokumentasi_lokasi_files',
                'bpjs_ketenagakerjaan_files',
                'perizinan_pekerjaan_files',
                'sertifikasi_kompetensi_files',
                'dokumen_pendukung_files',
            ];
            $newData = collect($validated)
                ->except(array_merge($fileFields, ['action']))
                ->all();
            $newData['bank_accounts'] = collect($validated['bank_accounts'] ?? [])
                ->map(fn($bank) => collect($bank)->except('documents')->all())
                ->values()
                ->all();

            $detail = $vendorRequest->details()->latest('id')->first();
            if (!$detail) {
                $detail = $vendorRequest->details()->make([
                    'old_data' => [],
                    'diff_data' => [],
                ]);
            }
            $detail->new_data = $newData;
            $detail->changed_by_nik = $request->user()?->nik;
            $detail->changed_by_email = $request->user()?->email;
            $detail->save();

            foreach ($validated['bank_accounts'] ?? [] as $index => $bank) {
                if (
                    blank($bank['bank_name'] ?? null)
                    && blank($bank['account_number'] ?? null)
                    && blank($bank['account_name'] ?? null)
                    && blank($bank['swift_code'] ?? null)
                ) {
                    continue;
                }

                $bankData = [
                    'bank_name' => $bank['bank_name'] ?? null,
                    'account_number' => $bank['account_number'] ?? null,
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ];
                $bankId = $bank['id'] ?? null;
                if ($bankId) {
                    $bankAccount = $vendorRequest->bankAccounts()
                        ->whereKey($bankId)->firstOrFail();
                    $bankAccount->update($bankData);
                } else {
                    $bankAccount = $vendorRequest->bankAccounts()->create($bankData);
                }
                foreach ($request->file("bank_accounts.{$index}.documents", []) as $file) {
                    $nextVersion = (int) VendorDocument::where('vendor_request_id', $vendorRequest->id)
                        ->where('bank_account_id', $bankAccount->id)
                        ->where('document_type', 'REKENING')
                        ->max('version') + 1;
                    $path = $file->store("vendor-request-documents/{$vendorRequest->id}/rekening", 'public');
                    VendorDocument::create([
                        'vendor_request_id' => $vendorRequest->id,
                        'bank_account_id' => $bankAccount->id,
                        'document_type' => 'REKENING',
                        'file_name' => $file->getClientOriginalName(),
                        'file_path' => $path,
                        'version' => $nextVersion,
                        'uploaded_by' => $request->user()?->id,
                    ]);
                }
            }

            $generalDocuments = [
                'struktur_organisasi_files' => 'STRUKTUR_ORGANISASI',
                'akta_pendirian_files' => 'AKTA_PENDIRIAN',
                'akta_perubahan_files' => 'AKTA_PERUBAHAN',
                'company_profile_files' => 'COMPANY_PROFILE',
                'npwp_sppkp_files' => 'NPWP_SPPKP',
                'nib_files' => 'NIB',
                'identitas_pengurus_files' => 'IDENTITAS_PENGURUS',
                'laporan_keuangan_files' => 'LAPORAN_KEUANGAN',
                'dokumentasi_lokasi_files' => 'DOKUMENTASI_LOKASI',
                'bpjs_ketenagakerjaan_files' => 'BPJS_KETENAGAKERJAAN',
                'perizinan_pekerjaan_files' => 'PERIZINAN_PEKERJAAN',
                'sertifikasi_kompetensi_files' => 'SERTIFIKASI_KOMPETENSI',
                'dokumen_pendukung_files' => 'DOKUMEN_PENDUKUNG',
            ];
            foreach ($generalDocuments as $field => $documentType) {
                foreach ($request->file($field, []) as $file) {
                    $nextVersion = (int) VendorDocument::where('vendor_request_id', $vendorRequest->id)
                        ->whereNull('bank_account_id')
                        ->where('document_type', $documentType)
                        ->max('version') + 1;
                    $path = $file->store("vendor-request-documents/{$vendorRequest->id}/" . strtolower($documentType), 'public');
                    VendorDocument::create([
                        'vendor_request_id' => $vendorRequest->id,
                        'document_type' => $documentType,
                        'file_name' => $file->getClientOriginalName(),
                        'file_path' => $path,
                        'version' => $nextVersion,
                        'uploaded_by' => $request->user()?->id,
                    ]);
                }
            }

            $vendorRequest->update([
                'form_number' => $vendorRequest->form_number ?: $this->createRequestNumber('CREATE'),
                'status' => 'DRAFT',
                'current_stage' => 'REQUESTER',
                'submitted_at' => null,
            ]);

            DB::commit();
            return response()->json([
                'message' => 'Draft Requester berhasil disimpan.',
                'data' => $vendorRequest->fresh()->load($this->vendorRelations()),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            report($e);
            return response()->json([
                'message' => 'Gagal menyimpan draft vendor.',
                'error' => config('app.debug') ? $e->getMessage() : 'Terjadi kesalahan saat menyimpan draft.',
            ], 500);
        }
    }



    /*
    |--------------------------------------------------------------------------
    | SAVE ACCOUNTING DRAFT
    |--------------------------------------------------------------------------
    */

    public function saveAccountingDraft(Request $request, $id)
    {
        $request->validate([
            'account_group_id' => 'nullable|exists:account_groups,id',
            'account_group_other' => 'nullable|string|max:255',
            'recon_account_id' => 'nullable|exists:recon_accounts,id',
            'recon_account_other' => 'nullable|string|max:255',
            'payment_method' => 'nullable|string|max:255',
        ]);

        $vendorRequest = VendorRequest::with('vendor')
            ->findOrFail($id);

        // Draft Accounting hanya untuk New Vendor.
        if (strtoupper($vendorRequest->request_type) !== 'CREATE') {
            return response()->json([
                'message' => 'Draft Accounting hanya tersedia untuk pengajuan New Vendor.',
            ], 422);
        }

        // Pastikan user memiliki akses sebagai Staff Accounting.
        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'ACCOUNTING'
        )) {
            return $response;
        }

        // Pastikan pengajuan memang sedang berada di tahap Accounting.
        if (strtoupper($vendorRequest->current_stage ?? '') !== 'ACCOUNTING') {
            return response()->json([
                'message' => 'Pengajuan tidak sedang berada di tahap Accounting.',
            ], 422);
        }

        DB::beginTransaction();

        try {
            $detail = $vendorRequest->details()
                ->latest('id')
                ->first();

            if (!$detail) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Detail pengajuan tidak ditemukan.',
                ], 422);
            }

            $newData = $detail->new_data;

            if (is_string($newData)) {
                $newData = json_decode($newData, true);
            }

            if (!is_array($newData)) {
                $newData = [];
            }

            // Simpan data Accounting.
            $newData['account_group_id'] = $request->account_group_id;
            $newData['account_group_other'] = $request->account_group_other;
            $newData['recon_account_id'] = $request->recon_account_id;
            $newData['recon_account_other'] = $request->recon_account_other;
            $newData['payment_method'] = $request->payment_method ?? 'Transfer';

            $detail->new_data = $newData;
            $detail->save();

            // Pertahankan status CANCEL_APPROVE jika draft berasal
            // dari pengajuan yang dikembalikan melalui Cancel Approve.
            if (strtoupper($vendorRequest->status ?? '') !== 'CANCEL_APPROVE') {
                $vendorRequest->status = 'DRAFT';
            }

            $vendorRequest->current_stage = 'ACCOUNTING';
            $vendorRequest->save();

            DB::commit();

            return response()->json([
                'message' => 'Draft Accounting berhasil disimpan.',
                'data' => $vendorRequest
                    ->fresh()
                    ->load($this->vendorRelations()),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Gagal menyimpan Draft Accounting.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }


    /*
    |--------------------------------------------------------------------------
    | PROCESS ACCOUNTING
    |--------------------------------------------------------------------------
    |
    |
    */


    public function processAccounting(Request $request, $id)
    {
        $vendorRequest = VendorRequest::with('vendor')
            ->findOrFail($id);

        $requestType = strtoupper($vendorRequest->request_type);

        // Accounting hanya digunakan untuk alur New Vendor.
        // Update Vendor langsung menuju SAP setelah Kadiv.
        if ($requestType !== 'CREATE') {
            return response()->json([
                'success' => false,
                'message' => 'Tahap Accounting hanya berlaku untuk pengajuan New Vendor.',
            ], 422);
        }

        // Pastikan pengajuan sedang berada di tahap Accounting.
        if (strtoupper($vendorRequest->current_stage) !== 'ACCOUNTING') {
            return response()->json([
                'success' => false,
                'message' => 'Pengajuan tidak sedang berada di tahap Accounting.',
            ], 422);
        }

        // Validasi data Accounting.
        $validated = $request->validate([
            'account_group_id' => 'nullable|exists:account_groups,id',
            'account_group_other' => 'nullable|string|max:255',
            'recon_account_id' => 'nullable|exists:recon_accounts,id',
            'recon_account_other' => 'nullable|string|max:255',
            'payment_method' => 'required|string|max:255',
        ]);

        // Periksa hak akses Accounting.
        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'ACCOUNTING'
        )) {
            return $response;
        }

        DB::beginTransaction();

        try {
            // Ambil detail pengajuan terbaru.
            $detail = $vendorRequest->details()
                ->latest('id')
                ->first();

            if (!$detail) {
                throw new \RuntimeException(
                    'Detail pengajuan tidak ditemukan.'
                );
            }

            // Ambil data terbaru dari detail pengajuan.
            $newData = $detail->new_data;

            if (is_string($newData)) {
                $newData = json_decode($newData, true);
            }

            if (!is_array($newData)) {
                $newData = [];
            }

            // Simpan data Accounting ke new_data.
            // Tidak mengubah tabel vendors.
            $newData['account_group_id'] = $validated['account_group_id'] ?? null;
            $newData['account_group_other'] = $validated['account_group_other'] ?? null;
            $newData['recon_account_id'] = $validated['recon_account_id'] ?? null;
            $newData['recon_account_other'] = $validated['recon_account_other'] ?? null;
            $newData['payment_method'] = $validated['payment_method'];

            $detail->new_data = $newData;
            $detail->save();

            // Cari approval Accounting yang sedang aktif.
            $currentFa = \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('stage', 'ACCOUNTING')
                ->where('status', 'IN_PROGRESS')
                ->first();

            if (!$currentFa) {
                throw new \RuntimeException(
                    'Approval Accounting yang aktif tidak ditemukan.'
                );
            }

            // Tandai Accounting sudah menyetujui.
            $currentFa->update([
                'status' => 'APPROVED',
            ]);

            // Cari approval berikutnya.
            $nextApproval = \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('priority', '>', $currentFa->priority)
                ->whereIn('status', ['WAITING', 'CANCEL_APPROVE'])
                ->orderBy('priority', 'asc')
                ->first();

            if (!$nextApproval) {
                throw new \RuntimeException(
                    'Tahap approval berikutnya tidak ditemukan.'
                );
            }

            // Mapping status berdasarkan tahap berikutnya.
            $stageStatusMap = [
                'ASISTEN_KADIV' => [
                    'status' => 'PENDING_L1',
                    'label' => 'Asisten Kadiv',
                ],
                'KADIV' => [
                    'status' => 'PENDING_L2',
                    'label' => 'Kadiv',
                ],
                'ACCOUNTING' => [
                    'status' => 'PENDING_L3',
                    'label' => 'Accounting',
                ],
                'TAX' => [
                    'status' => 'PENDING_L4',
                    'label' => 'Tax',
                ],
                'SAP' => [
                    'status' => 'PENDING_L5',
                    'label' => 'SAP',
                ],
            ];

            $nextStage = strtoupper($nextApproval->stage);

            $destInfo = $stageStatusMap[$nextStage] ?? [
                'status' => 'PENDING_L' . $nextApproval->priority,
                'label' => $nextStage,
            ];

            // Pindahkan pengajuan ke tahap berikutnya.
            $vendorRequest->update([
                'current_stage' => $nextStage,
                'status' => $destInfo['status'],
                'rejection_reason' => null,
                'cancellation_reason' => null,
            ]);

            // Aktifkan approval berikutnya.
            $nextApproval->update([
                'status' => 'IN_PROGRESS',
            ]);

            // Tahap setelah approval berikutnya tetap WAITING.
            // Approval yang sudah APPROVED tidak diubah.
            \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('priority', '>', $nextApproval->priority)
                ->where('status', '!=', 'APPROVED')
                ->update([
                    'status' => 'WAITING',
                ]);

            // Catat riwayat approval.
            $this->recordApprovalHistory(
                $vendorRequest,
                'ACCOUNTING',
                $this->getCurrentNik($request),
                'Approved'
            );

            DB::commit();

            /*
|--------------------------------------------------------------------------
| KIRIM EMAIL SETELAH ACCOUNTING APPROVED
|--------------------------------------------------------------------------
*/

            $vendorRequest->refresh();

            $actorEmail = $request->user()?->email;

            try {
                $emailNotification = app(
                    \App\Services\VendorEmailNotificationService::class
                );

                // 1. Notifikasi kepada Requester
                $emailNotification->notifyApprovalUpdate(
                    $vendorRequest,
                    'ACCOUNTING',
                    $actorEmail
                );

                // 2. Notifikasi kepada approver berikutnya (Tax/SAP)
                $emailNotification->notifyCurrentApprover(
                    $vendorRequest,
                    '[VMS] - Approval Request',
                    'Terdapat pengajuan vendor yang membutuhkan persetujuan Anda.',
                    $actorEmail
                );
            } catch (\Throwable $emailError) {
                \Illuminate\Support\Facades\Log::error(
                    'Notifikasi email setelah Accounting approval gagal diproses.',
                    [
                        'vendor_request_id' => $vendorRequest->id,
                        'next_stage' => $vendorRequest->current_stage,
                        'error' => $emailError->getMessage(),
                    ]
                );
            }

            return response()->json([
                'success' => true,
                'message' => "Data Accounting berhasil disimpan dan disetujui. Pengajuan diteruskan ke {$destInfo['label']}.",
                'data' => $vendorRequest
                    ->fresh()
                    ->load($this->vendorRelations()),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            \Illuminate\Support\Facades\Log::error(
                'Gagal submit data Accounting',
                [
                    'vendor_request_id' => $id,
                    'error' => $e->getMessage(),
                    'file' => $e->getFile(),
                    'line' => $e->getLine(),
                ]
            );

            return response()->json([
                'success' => false,
                'message' => 'Gagal submit data Accounting.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }




    /*
    |--------------------------------------------------------------------------
    | SAVE TAX DRAFT
    |--------------------------------------------------------------------------
    */


    public function saveTaxDraft(Request $request, $id)
    {
        $validated = $request->validate([
            'withholding_tax_ids' => ['nullable', 'array'],
            'withholding_tax_ids.*' => [
                'required',
                'integer',
                'distinct',
                'exists:withholding_taxes,id',
            ],
        ]);

        $vendorRequest = VendorRequest::with('vendor')
            ->findOrFail($id);

        if (!in_array(
            strtoupper($vendorRequest->request_type),
            ['CREATE', 'UPDATE'],
            true
        )) {
            return response()->json([
                'message' => 'Request ini bukan pengajuan vendor yang valid.',
            ], 422);
        }

        // Pastikan request memang sedang berada di tahap TAX.
        if (strtoupper($vendorRequest->current_stage ?? '') !== 'TAX') {
            return response()->json([
                'message' => 'Request ini tidak sedang berada di tahap TAX.',
            ], 422);
        }

        // Validasi hak akses Staff Tax.
        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'TAX'
        )) {
            return $response;
        }

        DB::beginTransaction();

        try {
            $taxIds = array_map(
                'intval',
                $validated['withholding_tax_ids'] ?? []
            );

            $detail = $vendorRequest->details()
                ->latest()
                ->first();

            if (!$detail) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Detail pengajuan vendor tidak ditemukan.',
                ], 404);
            }

            // Normalisasi old_data.
            $oldData = $detail->old_data ?? [];

            if (is_string($oldData)) {
                $oldData = json_decode($oldData, true) ?? [];
            }

            if (!is_array($oldData)) {
                $oldData = [];
            }

            // Normalisasi new_data.
            $newData = $detail->new_data ?? [];

            if (is_string($newData)) {
                $newData = json_decode($newData, true) ?? [];
            }

            if (!is_array($newData)) {
                $newData = [];
            }

            // Simpan nilai pajak sebelumnya sebagai pembanding.
            if (!isset($oldData['withholding_tax_ids'])) {
                $oldData['withholding_tax_ids'] = $vendorRequest->vendor
                    ? $vendorRequest->vendor
                    ->withholdingTaxes()
                    ->pluck('withholding_taxes.id')
                    ->map(fn($taxId) => (int) $taxId)
                    ->toArray()
                    : [];
            }

            // Simpan pilihan Tax ke data pengajuan.
            $newData['withholding_tax_ids'] = $taxIds;

            $detail->old_data = $oldData;
            $detail->new_data = $newData;
            $detail->save();

            // Jangan sync ke tabel vendor atau withholding_tax_vendor.
            // Draft hanya disimpan di vendor_request_details.

            \Illuminate\Support\Facades\Log::info('DEBUG SAVE TAX DRAFT', [
                'request_id' => $vendorRequest->id,
                'status_before' => $vendorRequest->status,
                'current_stage' => $vendorRequest->current_stage,
            ]);

            // Pertahankan status CANCEL_APPROVE jika draft berasal
            // dari pengajuan yang dikembalikan melalui Cancel Approve.
            $currentStatus = strtoupper(trim((string) $vendorRequest->status));

            // Simpan status DRAFT hanya jika status sebelumnya bukan CANCEL_APPROVE.
            if ($currentStatus !== 'CANCEL_APPROVE') {
                $vendorRequest->status = 'DRAFT';
            }

            $vendorRequest->current_stage = 'TAX';
            $vendorRequest->save();

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Draft Tax berhasil disimpan.',
                'data' => $vendorRequest->fresh()->load(
                    $this->vendorRelations()
                ),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            \Illuminate\Support\Facades\Log::error(
                'Gagal menyimpan Draft Tax',
                [
                    'vendor_request_id' => $id,
                    'error' => $e->getMessage(),
                    'file' => $e->getFile(),
                    'line' => $e->getLine(),
                ]
            );

            return response()->json([
                'success' => false,
                'message' => 'Gagal menyimpan Draft Tax.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }


    /*
    |--------------------------------------------------------------------------
    | PROCESS TAX → SAP 
    |--------------------------------------------------------------------------
    */


    public function processTax(Request $request, $id)
    {
        $vendorRequest = VendorRequest::with('vendor')
            ->findOrFail($id);

        $requestType = strtoupper($vendorRequest->request_type);

        if (!in_array($requestType, ['CREATE', 'UPDATE'], true)) {
            return response()->json([
                'message' => 'Request ini bukan pengajuan vendor yang valid.',
            ], 422);
        }

        // Validasi data Tax.
        $rules = [
            'withholding_tax_ids' => $requestType === 'CREATE'
                ? 'required|array|min:1'
                : 'sometimes|nullable|array',

            'withholding_tax_ids.*' => [
                'integer',
                'distinct',
                'exists:withholding_taxes,id',
            ],
        ];

        $validated = $request->validate($rules);

        // Pastikan user memiliki akses ke tahap TAX.
        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'TAX'
        )) {
            return $response;
        }

        // Pastikan request memang sedang berada di tahap TAX.
        if (strtoupper($vendorRequest->current_stage) !== 'TAX') {
            return response()->json([
                'message' => 'Pengajuan tidak sedang berada pada tahap Tax.',
                'current_stage' => $vendorRequest->current_stage,
            ], 422);
        }

        DB::beginTransaction();

        try {
            /*
        |--------------------------------------------------------------------------
        | 1. Ambil detail pengajuan terbaru
        |--------------------------------------------------------------------------
        */

            $detail = $vendorRequest->details()
                ->latest('id')
                ->lockForUpdate()
                ->first();

            if (!$detail) {
                throw new \RuntimeException(
                    'Detail pengajuan vendor tidak ditemukan.'
                );
            }

            $newData = $detail->new_data;

            // Antisipasi jika new_data belum otomatis di-cast menjadi array.
            if (is_string($newData)) {
                $newData = json_decode($newData, true);
            }

            if (!is_array($newData)) {
                $newData = [];
            }

            /*
        |--------------------------------------------------------------------------
        | 2. Simpan Withholding Tax ke detail pengajuan
        |--------------------------------------------------------------------------
        */

            $hasTaxInput = array_key_exists(
                'withholding_tax_ids',
                $validated
            ) && $validated['withholding_tax_ids'] !== null;

            if ($hasTaxInput) {
                $taxIds = array_map(
                    'intval',
                    $validated['withholding_tax_ids']
                );

                $newData['withholding_tax_ids'] = $taxIds;

                $detail->new_data = $newData;
                $detail->save();
            } elseif ($requestType === 'CREATE') {
                throw new \RuntimeException(
                    'Withholding Tax wajib dipilih untuk New Vendor.'
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 3. Pastikan approval TAX masih aktif
        |--------------------------------------------------------------------------
        */

            $currentFa = \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('stage', 'TAX')
                ->where('status', 'IN_PROGRESS')
                ->lockForUpdate()
                ->first();

            if (!$currentFa) {
                throw new \RuntimeException(
                    'Approval Tax yang aktif tidak ditemukan atau sudah diproses.'
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 4. Cari approval berikutnya
        |--------------------------------------------------------------------------
        */

            $nextApproval = \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('priority', '>', $currentFa->priority)
                ->whereIn('status', ['WAITING', 'CANCEL_APPROVE'])
                ->orderBy('priority', 'asc')
                ->lockForUpdate()
                ->first();

            if (!$nextApproval) {
                throw new \RuntimeException(
                    'Tahap approval berikutnya tidak ditemukan. Periksa konfigurasi FormApproval.'
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 5. Selesaikan approval TAX
        |--------------------------------------------------------------------------
        */

            $currentFa->update([
                'status' => 'APPROVED',
            ]);

            /*
        |--------------------------------------------------------------------------
        | 6. Tentukan status tahap berikutnya
        |--------------------------------------------------------------------------
        */

            $nextStage = strtoupper($nextApproval->stage);

            $stageStatusMap = [
                'ASISTEN_KADIV' => 'PENDING_L1',
                'KADIV' => 'PENDING_L2',
                'ACCOUNTING' => 'PENDING_L3',
                'TAX' => 'PENDING_L4',
                'SAP' => 'PENDING_L5',
            ];

            $nextStatus = $stageStatusMap[$nextStage]
                ?? 'PENDING_L' . $nextApproval->priority;

            /*
        |--------------------------------------------------------------------------
        | 7. Aktifkan approval berikutnya
        |--------------------------------------------------------------------------
        */

            $nextApproval->update([
                'status' => 'IN_PROGRESS',
            ]);

            $vendorRequest->update([
                'current_stage' => $nextStage,
                'status' => $nextStatus,
                'rejection_reason' => null,
                'cancellation_reason' => null,
            ]);

            /*
        |--------------------------------------------------------------------------
        | 8. Catat riwayat approval
        |--------------------------------------------------------------------------
        */

            $this->recordApprovalHistory(
                $vendorRequest,
                'TAX',
                $this->getCurrentNik($request),
                'Approved'
            );

            /*
        |--------------------------------------------------------------------------
        | 9. Commit transaksi
        |--------------------------------------------------------------------------
        */

            DB::commit();

            /*
            |--------------------------------------------------------------------------
            | KIRIM EMAIL SETELAH TAX APPROVED
            |--------------------------------------------------------------------------
            */

            $vendorRequest->refresh();

            $actorEmail = $request->user()?->email;

            try {
                $emailNotification = app(
                    \App\Services\VendorEmailNotificationService::class
                );

                // 1. Notifikasi kepada Requester
                $emailNotification->notifyApprovalUpdate(
                    $vendorRequest,
                    'TAX',
                    $actorEmail
                );

                // 2. Notifikasi kepada approver berikutnya
                // Untuk New Vendor, biasanya tahap berikutnya adalah SAP.
                $emailNotification->notifyCurrentApprover(
                    $vendorRequest,
                    '[VMS] - Approval Request',
                    'Terdapat pengajuan vendor yang membutuhkan persetujuan Anda.',
                    $actorEmail
                );
            } catch (\Throwable $emailError) {
                \Illuminate\Support\Facades\Log::error(
                    'Notifikasi email setelah Tax approval gagal diproses.',
                    [
                        'vendor_request_id' => $vendorRequest->id,
                        'next_stage' => $vendorRequest->current_stage,
                        'error' => $emailError->getMessage(),
                    ]
                );
            }

            $vendorRequest = $vendorRequest
                ->fresh()
                ->load($this->vendorRelations());

            return response()->json([
                'success' => true,
                'message' => "Data Tax berhasil disimpan dan disetujui. Pengajuan diteruskan ke {$nextStage}.",
                'data' => $vendorRequest,
            ], 200);
        } catch (\Throwable $e) {
            DB::rollBack();

            \Illuminate\Support\Facades\Log::error(
                'Gagal submit data Tax',
                [
                    'vendor_request_id' => $id,
                    'request_type' => $requestType,
                    'error' => $e->getMessage(),
                    'file' => $e->getFile(),
                    'line' => $e->getLine(),
                ]
            );

            return response()->json([
                'success' => false,
                'message' => 'Gagal submit data Tax.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }


    /*
    |--------------------------------------------------------------------------
    | SAVE SAP DRAFT
    |--------------------------------------------------------------------------
    */


    public function saveSapDraft(Request $request, $id)
    {
        $validated = $request->validate([
            'vendor_code' => [
                'nullable',
                'string',
                'max:100',
            ],
        ]);

        $vendorRequest = VendorRequest::findOrFail($id);

        // Draft Vendor Code hanya berlaku untuk New Vendor.
        if (strtoupper($vendorRequest->request_type) !== 'CREATE') {
            return response()->json([
                'message' => 'Draft Vendor Code hanya berlaku untuk New Vendor.',
            ], 422);
        }

        // Pastikan pengguna memiliki akses SAP.
        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'SAP'
        )) {
            return $response;
        }

        // Draft SAP hanya dapat disimpan setelah approval SAP tahap pertama.
        if (
            strtoupper($vendorRequest->current_stage ?? '') !== 'SAP' ||
            !in_array(
                strtoupper($vendorRequest->status ?? ''),
                ['FORM_APPROVED', 'DRAFT'],
                true
            )
        ) {
            return response()->json([
                'message' => 'Draft hanya dapat disimpan pada tahap pengisian Vendor Code SAP.',
            ], 422);
        }

        DB::beginTransaction();

        try {
            // Ambil detail pengajuan terbaru.
            $detail = DB::table('vendor_request_details')
                ->where('vendor_request_id', $vendorRequest->id)
                ->orderByDesc('id')
                ->first();

            if (!$detail) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Detail pengajuan vendor tidak ditemukan.',
                ], 404);
            }

            // Decode data JSON.
            $newData = is_array($detail->new_data)
                ? $detail->new_data
                : json_decode($detail->new_data ?? '{}', true);

            if (!is_array($newData)) {
                $newData = [];
            }

            // Simpan Vendor Code sebagai data sementara.
            $newData['vendor_code'] = $validated['vendor_code'] ?? null;

            DB::table('vendor_request_details')
                ->where('id', $detail->id)
                ->update([
                    'new_data' => json_encode(
                        $newData,
                        JSON_UNESCAPED_UNICODE
                    ),
                    'updated_at' => now(),
                ]);

            // Status approval tetap FORM_APPROVED.
            // Draft hanya menyimpan Vendor Code sementara di new_data.
            $vendorRequest->status = 'FORM_APPROVED';
            $vendorRequest->current_stage = 'SAP';
            $vendorRequest->save();

            // Tidak membuat atau mengubah data pada tabel vendors.

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Draft SAP berhasil disimpan.',
                'data' => [
                    'request_id' => $vendorRequest->id,
                    'vendor_code' => $newData['vendor_code'],
                    'status' => $vendorRequest->status,
                    'current_stage' => $vendorRequest->current_stage,
                ],
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            return response()->json([
                'success' => false,
                'message' => 'Gagal menyimpan Draft SAP.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }



    public function approve(Request $request, $id)
    {
        $vendorRequest = VendorRequest::with(
            $this->vendorRelations()
        )->findOrFail($id);

        if (!in_array(strtoupper($vendorRequest->request_type), ['CREATE', 'UPDATE'], true)) {
            return response()->json([
                'message' => 'Request tidak valid.',
            ], 422);
        }

        $stage = strtoupper($vendorRequest->current_stage ?? '');

        // SAP Update diproses melalui processSap().
        // SAP New Vendor tahap pertama tetap menggunakan approve().
        if (
            $stage === 'SAP' &&
            strtoupper($vendorRequest->request_type) === 'UPDATE'
        ) {
            return response()->json([
                'message' => 'Tahap SAP Update Vendor harus diproses melalui proses SAP.',
            ], 422);
        }

        if ($response = $this->ensureApprovalAccess(
            $request,
            $vendorRequest,
            $stage
        )) {
            return $response;
        }

        $permissions = $this->getStagePermissions(
            $request,
            $stage
        );

        $isDelegatedOnly = !empty($permissions['is_delegated_only']);

        $originalNiks = $isDelegatedOnly
            ? $this->getDelegatedOriginalNiks($request, $stage)
            : [];

        $filesToDelete = [];

        DB::beginTransaction();

        try {
            // Catat approval pada tahap saat ini.
            $this->recordApprovalHistory(
                $vendorRequest,
                $stage,
                $this->getCurrentNik($request),
                'Approved'
            );


            // Update FormApproval tahap saat ini menjadi APPROVED.
            $currentFaQuery = \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('stage', $stage)
                ->where('status', 'IN_PROGRESS');

            // Jika pengguna merupakan pengganti,
            // cari FormApproval milik pejabat asli yang didelegasikan.
            if ($isDelegatedOnly) {
                $currentFaQuery->whereIn('nik', $originalNiks);
            }

            $currentFa = $currentFaQuery->first();

            // Pengganti tidak boleh melanjutkan approval
            // jika penugasan pejabat asli tidak ditemukan.
            if ($isDelegatedOnly && !$currentFa) {
                throw new \RuntimeException(
                    'FormApproval pejabat asli tidak ditemukan atau sudah tidak aktif.'
                );
            }


            if ($currentFa) {
                $currentFa->update([
                    'status' => 'APPROVED',
                ]);
            }

            // Proses dokumen umum ketika Kadiv menyetujui Update Vendor.
            if (
                strtoupper($vendorRequest->request_type) === 'UPDATE' &&
                $stage === 'KADIV'
            ) {
                $filesToDelete = $this->processGeneralDocumentsAtKadiv(
                    $vendorRequest
                );
            }

            // Cari layer berikutnya yang WAITING atau CANCEL_APPROVE.
            $nextFa = null;

            if ($currentFa) {
                $nextFa = \App\Models\FormApproval::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )
                    ->where('priority', '>', $currentFa->priority)
                    ->whereIn('status', ['WAITING', 'CANCEL_APPROVE'])
                    ->orderBy('priority', 'asc')
                    ->first();
            } else {
                $nextFa = \App\Models\FormApproval::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )
                    ->whereIn('status', ['WAITING', 'CANCEL_APPROVE'])
                    ->orderBy('priority', 'asc')
                    ->first();
            }

            $stageLabelMap = [
                'ASISTEN_KADIV' => 'Asisten Kadiv',
                'KADIV' => 'Kadiv SCM',
                'ACCOUNTING' => 'Accounting',
                'TAX' => 'Tax',
                'SAP' => 'SAP',
            ];

            if ($nextFa) {
                $nextPriority = (int) $nextFa->priority;

                $destInfo = [
                    'status' => 'PENDING_L' . $nextPriority,
                    'label' => 'Level ' . $nextPriority . ' (' .
                        ($stageLabelMap[$nextFa->stage] ?? $nextFa->stage) . ')',
                ];

                $destination = [
                    'stage' => $nextFa->stage,
                    'status' => $destInfo['status'],
                    'label' => $destInfo['label'],
                ];

                // Aktifkan approver berikutnya.
                $nextFa->update([
                    'status' => 'IN_PROGRESS',
                ]);

                // Tahap setelahnya tetap WAITING.
                \App\Models\FormApproval::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )
                    ->where('priority', '>', $nextFa->priority)
                    ->where('status', '!=', 'APPROVED')
                    ->update([
                        'status' => 'WAITING',
                    ]);

                $vendorRequest->update([
                    'current_stage' => $nextFa->stage,
                    'status' => $destInfo['status'],
                    'rejection_reason' => null,
                    'cancellation_reason' => null,
                ]);
            } elseif (
                strtoupper($vendorRequest->request_type) === 'CREATE' &&
                $stage === 'SAP'
            ) {
                // Approval New Vendor selesai.
                // Selanjutnya menunggu proses Vendor Code.
                $vendorRequest->update([
                    'current_stage' => 'SAP',
                    'status' => 'FORM_APPROVED',
                    'rejection_reason' => null,
                    'cancellation_reason' => null,
                ]);

                $destination = [
                    'stage' => 'SAP',
                    'status' => 'FORM_APPROVED',
                    'label' => 'Form Approved - Menunggu Vendor Code',
                ];
            } elseif (
                strtoupper($vendorRequest->request_type) === 'UPDATE' &&
                $stage === 'KADIV' &&
                !\App\Models\FormApproval::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )
                    ->where('stage', 'SAP')
                    ->exists()
            ) {
                // Update Vendor hanya dokumen umum selesai di tahap Kadiv.
                $vendorRequest->update([
                    'current_stage' => 'COMPLETED',
                    'status' => 'COMPLETED',
                    'completed_at' => now(),
                    'rejection_reason' => null,
                    'cancellation_reason' => null,
                ]);

                $destination = [
                    'stage' => 'COMPLETED',
                    'status' => 'COMPLETED',
                    'label' => 'Update Vendor Selesai',
                ];
            } elseif (
                strtoupper($vendorRequest->request_type) === 'UPDATE'
            ) {
                throw new \RuntimeException(
                    'Approval berikutnya tidak ditemukan. Update Vendor harus melalui tahap SAP sebelum data vendor difinalisasi.'
                );
            } else {
                throw new \RuntimeException(
                    "Tahap approval berikutnya tidak ditemukan untuk request {$vendorRequest->id}."
                );
            }

            // Simpan seluruh perubahan database terlebih dahulu.
            DB::commit();
            // Hapus file fisik dokumen lama setelah database berhasil commit.
            foreach ($filesToDelete as $filePath) {
                if (!$filePath) {
                    continue;
                }

                try {
                    \Illuminate\Support\Facades\Storage::disk('public')
                        ->delete($filePath);
                } catch (\Throwable $fileError) {
                    \Illuminate\Support\Facades\Log::error(
                        'Gagal menghapus file dokumen vendor lama.',
                        [
                            'vendor_request_id' => $vendorRequest->id,
                            'file_path' => $filePath,
                            'error' => $fileError->getMessage(),
                        ]
                    );
                }
            }
        } catch (\Throwable $e) {
            DB::rollBack();

            \Illuminate\Support\Facades\Log::error(
                'Gagal approval vendor request',
                [
                    'vendor_request_id' => $id,
                    'stage' => $stage,
                    'error' => $e->getMessage(),
                ]
            );

            return response()->json([
                'message' => 'Gagal memproses approval.',
                'error' => $e->getMessage(),
            ], 500);
        }

        /*
    |--------------------------------------------------------------------------
    | KIRIM EMAIL SETELAH TRANSAKSI BERHASIL
    |--------------------------------------------------------------------------
    */

        $vendorRequest->refresh();

        $actorEmail = $request->user()?->email;

        try {
            $emailNotification = app(
                \App\Services\VendorEmailNotificationService::class
            );

            // Email kepada requester bahwa tahap saat ini sudah disetujui.
            $emailNotification->notifyApprovalUpdate(
                $vendorRequest,
                $stage,
                $actorEmail
            );

            if (!in_array(
                $vendorRequest->status,
                ['FORM_APPROVED', 'COMPLETED'],
                true
            )) {
                $emailNotification->notifyCurrentApprover(
                    $vendorRequest,
                    '[VMS] - Approval Request',
                    'Terdapat pengajuan vendor yang membutuhkan persetujuan Anda.',
                    $actorEmail
                );
            }
        } catch (\Throwable $emailError) {
            \Illuminate\Support\Facades\Log::error(
                'Notifikasi email approval vendor gagal diproses.',
                [
                    'vendor_request_id' => $vendorRequest->id,
                    'stage' => $stage,
                    'error' => $emailError->getMessage(),
                ]
            );
        }

        return response()->json([
            'message' => "Approval {$stage} berhasil. Status sekarang: {$destination['status']} ({$destination['label']}).",
            'data' => $vendorRequest
                ->fresh()
                ->load($this->vendorRelations()),
        ]);
    }

    public function cancelApprove(Request $request, $id)
    {
        $vendorRequest = VendorRequest::with(
            $this->vendorRelations()
        )->findOrFail($id);

        $stage = strtoupper(
            $vendorRequest->current_stage ?? ''
        );

        $allowedStages = ['ASISTEN_KADIV', 'KADIV', 'ACCOUNTING', 'TAX', 'SAP'];
        if (!in_array($stage, $allowedStages, true)) {
            return response()->json([
                'message' => "Cancel Approve tidak tersedia pada tahap {$stage}.",
            ], 422);
        }

        if ($response = $this->ensureApprovalAccess(
            $request,
            $vendorRequest,
            $stage
        )) {
            return $response;
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:1000',
            'cancellation_reason' => 'nullable|string|max:1000',
        ]);

        $reason = trim((string) ($validated['cancellation_reason'] ?? $validated['reason'] ?? $request->input('reason') ?? $request->input('notes') ?? ''));

        if (empty($reason)) {
            return response()->json([
                'message' => 'Alasan pembatalan (cancel approve) wajib diisi.',
                'errors' => [
                    'reason' => ['Alasan pembatalan (cancel approve) wajib diisi.'],
                ],
            ], 422);
        }

        // Kasus khusus SAP: Jika sedang di Phase 2 (status FORM_APPROVED / Menunggu Kode SAP),
        // maka cancel-approve akan mengembalikan status ke Phase 1 (PENDING_L5 / Review Tim SAP).
        if ($stage === 'SAP' && strtoupper($vendorRequest->status ?? '') === 'FORM_APPROVED') {
            DB::beginTransaction();

            try {
                $this->recordApprovalHistory(
                    $vendorRequest,
                    'SAP',
                    $this->getCurrentNik($request),
                    'CANCEL_APPROVE',
                    $reason
                );

                $vendorRequest->update([
                    'current_stage' => 'SAP',
                    'status' => 'PENDING_L5',
                    'cancellation_reason' => $reason,
                ]);

                \App\Models\FormApproval::where('vendor_request_id', $vendorRequest->id)
                    ->where('stage', 'SAP')
                    ->update(['status' => 'IN_PROGRESS']);

                DB::commit();

                $vendorRequest->refresh();

                $actorEmail = $request->user()?->email;

                $emailNotification = app(
                    \App\Services\VendorEmailNotificationService::class
                );

                // Email ke Requester menggunakan template Cancel Approval
                $emailNotification->notifyCancelled(
                    $vendorRequest,
                    $actorEmail,
                    'SAP',
                    'SAP',
                    $reason
                );

                // Email ke SAP untuk melakukan review ulang
                $emailNotification->notifyCurrentApprover(
                    $vendorRequest,
                    '[VMS] - Approval Request',
                    'Pengajuan vendor dikembalikan ke tahap Review SAP karena approval dibatalkan. Alasan: ' . $reason,
                    $actorEmail
                );

                return response()->json([
                    'message' => 'Cancel Approve berhasil. Pengajuan dikembalikan ke Tahap Review SAP (Level 5).',
                    'data' => $vendorRequest->fresh()->load($this->vendorRelations()),
                ]);
            } catch (\Throwable $e) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Gagal memproses Cancel Approve.',
                    'error' => $e->getMessage(),
                ], 500);
            }
        }

        DB::beginTransaction();

        try {
            $this->recordApprovalHistory(
                $vendorRequest,
                $stage,
                $this->getCurrentNik($request),
                'CANCEL_APPROVE',
                $reason
            );

            // Cari layer saat ini di FormApproval
            $currentFa = \App\Models\FormApproval::where('vendor_request_id', $vendorRequest->id)
                ->where('stage', $stage)
                ->first();

            $prevFa = null;
            if ($currentFa) {
                $prevFa = \App\Models\FormApproval::where('vendor_request_id', $vendorRequest->id)
                    ->where('priority', '<', $currentFa->priority)
                    ->orderBy('priority', 'desc')
                    ->first();
            }

            $stageStatusMap = [
                'ASISTEN_KADIV' => ['status' => 'PENDING_L1', 'name' => 'Level 1 (Asisten Kadiv)'],
                'KADIV' => ['status' => 'PENDING_L2', 'name' => 'Level 2 (Kadiv SCM)'],
                'ACCOUNTING' => ['status' => 'PENDING_L3', 'name' => 'Level 3 (Accounting)'],
                'TAX' => ['status' => 'PENDING_L4', 'name' => 'Level 4 (Tax)'],
                'SAP' => ['status' => 'PENDING_L5', 'name' => 'Level 5 (SAP)'],
            ];

            if ($prevFa) {
                $targetStage = $prevFa->stage;
                $targetStatus = 'CANCEL_APPROVE';

                $targetName = $stageStatusMap[$targetStage]['name'] ?? $targetStage;

                $message = "Cancel Approve berhasil. Pengajuan dikembalikan ke {$targetName} untuk ditinjau ulang.";
            } else {
                // Approval pertama dibatalkan, kembalikan ke Requester
                $targetStage = 'REQUESTER';
                $targetStatus = 'CANCEL_APPROVE';

                $message = 'Cancel Approve berhasil. Pengajuan dikembalikan ke Requester untuk diperbaiki.';
            }

            $vendorRequest->update([
                'current_stage' => $targetStage,
                'status' => $targetStatus,
                'cancellation_reason' => $reason,
            ]);

            // Update FormApproval stage saat ini menjadi CANCEL_APPROVE
            if ($currentFa) {
                $currentFa->update(['status' => 'CANCEL_APPROVE']);
            }

            // Update FormApproval stage target rollback menjadi IN_PROGRESS
            if ($prevFa) {
                $prevFa->update(['status' => 'IN_PROGRESS']);
            }

            DB::commit();

            $vendorRequest->refresh();

            $actorEmail = $request->user()?->email;

            $emailNotification = app(
                \App\Services\VendorEmailNotificationService::class
            );

            // Email pemberitahuan kepada Requester
            $emailNotification->notifyCancelled(
                $vendorRequest,
                $actorEmail,
                $stage,
                $targetStage,
                $reason
            );

            if ($targetStage !== 'REQUESTER') {
                $emailNotification->notifyCurrentApprover(
                    $vendorRequest,
                    '[VMS] - Approval Request',
                    'Pengajuan vendor dikembalikan ke tahap Anda untuk ditinjau kembali. Alasan: ' . $reason,
                    $actorEmail
                );
            }

            return response()->json([
                'message' => $message,
                'data' => $vendorRequest->fresh()->load($this->vendorRelations()),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Gagal memproses Cancel Approve.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | PROCESS SAP
    |--------------------------------------------------------------------------
    |
    | SAP Staff:
    | - Input Vendor Code
    | - Submit ke Kadiv SAP
    | - Request tetap di SAP
    | - Status Under Review
    | - Tidak generate PDF
    |
    */


    public function processSap(Request $request, $id)
    {
        $vendorRequest = VendorRequest::with([
            'details',
            'vendor',
        ])->findOrFail($id);

        $requestType = strtoupper($vendorRequest->request_type ?? '');
        $currentStage = strtoupper($vendorRequest->current_stage ?? '');
        $currentStatus = strtoupper($vendorRequest->status ?? '');

        /*
    |--------------------------------------------------------------------------
    | 1. VALIDASI JENIS REQUEST
    |--------------------------------------------------------------------------
    */

        if (!in_array($requestType, ['CREATE', 'UPDATE'], true)) {
            return response()->json([
                'message' => 'Request ini bukan pengajuan vendor yang valid.',
            ], 422);
        }

        /*
    |--------------------------------------------------------------------------
    | 2. VALIDASI AKSES SAP
    |--------------------------------------------------------------------------
    */

        if ($response = $this->ensureStaffAccess(
            $request,
            $vendorRequest,
            'SAP'
        )) {
            return $response;
        }

        $permissions = $this->getStagePermissions($request, 'SAP');

        $isDelegatedOnly = !empty($permissions['is_delegated_only']);

        $originalNiks = $isDelegatedOnly
            ? $this->getDelegatedOriginalNiks($request, 'SAP')
            : [];

        /*
    |--------------------------------------------------------------------------
    | 3. VALIDASI TAHAP DAN STATUS
    |--------------------------------------------------------------------------
    */

        if ($currentStage !== 'SAP') {
            return response()->json([
                'message' => 'Request belum berada pada tahap SAP.',
            ], 422);
        }

        if ($requestType === 'CREATE') {
            // New Vendor hanya boleh menyimpan Vendor Code
            // setelah SAP menyetujui pengajuan pada tahap pertama.
            if ($currentStatus !== 'FORM_APPROVED') {
                return response()->json([
                    'message' => 'Pengajuan New Vendor belum disetujui SAP. Vendor Code belum dapat disimpan.',
                ], 422);
            }

            if (blank($vendorRequest->internal_vendor_code)) {
                return response()->json([
                    'message' => 'Internal Vendor Code belum tersedia. Proses SAP tidak dapat dilanjutkan.',
                ], 422);
            }

            if ($vendorRequest->vendor_id || $vendorRequest->vendor) {
                return response()->json([
                    'message' => 'Data vendor untuk pengajuan ini sudah dibuat.',
                ], 422);
            }

            $validator = \Illuminate\Support\Facades\Validator::make(
                $request->all(),
                [
                    'vendor_code' => [
                        'required',
                        'string',
                        'regex:/^[0-9]{6}$/',
                        Rule::unique('vendors', 'vendor_code'),
                    ],
                ],
                [
                    'vendor_code.required' => 'Vendor Code wajib diisi.',
                    'vendor_code.string' => 'Vendor Code harus berupa angka.',
                    'vendor_code.regex' => 'Vendor Code wajib terdiri dari tepat 6 digit angka.',
                    'vendor_code.unique' => 'Vendor Code sudah digunakan oleh vendor lain. Silakan masukkan Vendor Code yang berbeda.',
                ]
            );

            if ($validator->fails()) {
                return response()->json([
                    'message' => $validator->errors()->first('vendor_code'),
                    'errors' => $validator->errors(),
                ], 422);
            }

            $validated = $validator->validated();
        } else {
            // Update Vendor tidak membutuhkan Vendor Code.
            if (!preg_match('/^PENDING_L\d+$/', $currentStatus)) {
                return response()->json([
                    'message' => 'Status pengajuan Update Vendor tidak valid untuk diproses SAP.',
                ], 422);
            }

            if (!$vendorRequest->vendor) {
                return response()->json([
                    'message' => 'Data vendor existing tidak ditemukan.',
                ], 404);
            }

            $validated = [];
        }

        DB::beginTransaction();

        $bankDocumentFilesToDelete = [];

        try {
            /*
        |--------------------------------------------------------------------------
        | 4. PROSES NEW VENDOR
        |--------------------------------------------------------------------------
        */

            if ($requestType === 'CREATE') {
                /*
             * Ambil snapshot data terbaru dari vendor_request_details.
             */
                $detail = $vendorRequest->details()
                    ->latest('id')
                    ->first();

                if (!$detail || empty($detail->new_data)) {
                    throw new \RuntimeException(
                        'Snapshot data New Vendor tidak ditemukan.'
                    );
                }

                $vendorData = $detail->new_data;

                if (is_string($vendorData)) {
                    $vendorData = json_decode($vendorData, true);
                }

                if (!is_array($vendorData)) {
                    throw new \RuntimeException(
                        'Format snapshot data vendor tidak valid.'
                    );
                }

                /*
             * Pastikan nama perusahaan tersedia.
             */
                if (empty($vendorData['nama_perusahaan'])) {
                    throw new \RuntimeException(
                        'Nama perusahaan tidak ditemukan pada snapshot vendor.'
                    );
                }

                /*
             * Buat vendor master.
             *
             * Hanya field yang tersedia pada $fillable Vendor
             * yang dimasukkan.
             */
                $vendor = Vendor::create([
                    'nama_perusahaan' => $vendorData['nama_perusahaan'],
                    'vendor_code' => trim($validated['vendor_code']),
                    'source_type' => 'NEW',

                    'search_term' => $vendorData['search_term'] ?? null,

                    'pic_vendor' => $vendorData['pic_vendor'] ?? null,
                    'email' => $vendorData['email'] ?? null,
                    'phone' => $vendorData['phone'] ?? null,
                    'mobile_phone' => $vendorData['mobile_phone'] ?? null,
                    'fax' => $vendorData['fax'] ?? null,

                    'kategori_id' => $vendorData['kategori_id'] ?? null,
                    'kategori_other' => $vendorData['kategori_other'] ?? null,
                    'business_type' => $vendorData['business_type'] ?? null,

                    'npwp' => $vendorData['npwp'] ?? null,

                    'address' => $vendorData['address'] ?? null,
                    'city' => $vendorData['city'] ?? null,
                    'postal_code' => $vendorData['postal_code'] ?? null,
                    'country' => $vendorData['country'] ?? null,

                    'account_group_id' => $vendorData['account_group_id'] ?? null,
                    'account_group_other' => $vendorData['account_group_other'] ?? null,

                    'recon_account_id' => $vendorData['recon_account_id'] ?? null,
                    'recon_account_other' => $vendorData['recon_account_other'] ?? null,

                    'payment_method' => $vendorData['payment_method'] ?? null,
                    'company_code_purch_org' =>
                    $vendorData['company_code_purch_org']
                        ?? '1200 / 1300 (All Comp. Code)',

                    'payment_term_id' => $vendorData['payment_term_id'] ?? null,
                    'payment_term_other' => $vendorData['payment_term_other'] ?? null,

                    'order_currency' => $vendorData['order_currency'] ?? null,
                    'order_currency_other' => $vendorData['order_currency_other'] ?? null,

                    'created_by' => $request->user()->id,
                ]);

                /*
            |--------------------------------------------------------------------------
            | 5. HUBUNGKAN VENDOR REQUEST DENGAN VENDOR MASTER
            |--------------------------------------------------------------------------
            */

                $vendorRequest->update([
                    'vendor_id' => $vendor->id,

                    // Simpan kode resmi yang diberikan SAP
                    'sap_vendor_code' => trim($validated['vendor_code']),
                ]);

                /*
            |--------------------------------------------------------------------------
            | 6. PINDAHKAN BANK ACCOUNT DARI STAGING
            |--------------------------------------------------------------------------
            |
            | Rekening sudah dibuat ketika Requester submit.
            | Tidak perlu membuat rekening baru.
            */

                \App\Models\VendorBankAccount::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )->update([
                    'vendor_id' => $vendor->id,
                    'vendor_request_id' => null,
                ]);

                /*
            |--------------------------------------------------------------------------
            | 7. PINDAHKAN DOKUMEN DARI STAGING
            |--------------------------------------------------------------------------
            |
            | bank_account_id tetap dipertahankan agar dokumen rekening
            | tetap terhubung ke rekening yang benar.
            */

                \App\Models\VendorDocument::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )->update([
                    'vendor_id' => $vendor->id,
                    'vendor_request_id' => null,
                ]);

                /*
            |--------------------------------------------------------------------------
            | 8. SIMPAN VENDOR SUBCATEGORIES
            |--------------------------------------------------------------------------
            */

                $subcategories = $vendorData['vendor_subcategories'] ?? [];

                if (!empty($subcategories)) {
                    $subcategoryRows = [];

                    foreach ($subcategories as $subcategory) {
                        if (empty($subcategory['category_id'])) {
                            continue;
                        }

                        $subcategoryRows[] = [
                            'vendor_id' => $vendor->id,
                            'category_id' => $subcategory['category_id'],
                            'subcategory' => $subcategory['subcategory'] ?? null,
                            'category_other' => $subcategory['category_other'] ?? null,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ];
                    }

                    if (!empty($subcategoryRows)) {
                        DB::table('vendor_subcategory')->insert(
                            $subcategoryRows
                        );
                    }
                }

                /*
            |--------------------------------------------------------------------------
            | 9. SIMPAN WITHHOLDING TAX
            |--------------------------------------------------------------------------
            */

                $withholdingTaxIds =
                    $vendorData['withholding_tax_ids'] ?? [];

                if (!empty($withholdingTaxIds)) {
                    $vendor->withholdingTaxes()->sync(
                        array_values(array_unique($withholdingTaxIds))
                    );
                }

                /*
            |--------------------------------------------------------------------------
            | 10. SELESAIKAN REQUEST NEW VENDOR
            |--------------------------------------------------------------------------
            */

                $vendorRequest->update([
                    'current_stage' => 'COMPLETED',
                    'status' => 'COMPLETED',
                    'completed_at' => now(),
                    'rejection_reason' => null,
                    'cancellation_reason' => null,
                ]);

                /*
             * SAP sudah mencatat approval pada approve() sebelumnya.
             * Jangan mencatat approval SAP kedua kali di sini.
             */
            }

            /*
        |--------------------------------------------------------------------------
        | 11. PROSES UPDATE VENDOR
        |--------------------------------------------------------------------------
        */


            if ($requestType === 'UPDATE') {

                /*
    |--------------------------------------------------------------------------
    | HAPUS DOKUMEN REKENING YANG DISETUJUI SAP
    |--------------------------------------------------------------------------
    |
    | Dokumen rekening yang ditandai untuk dihapus baru diproses
    | setelah approval SAP.
    |
    */

                $detail = $vendorRequest->details()
                    ->latest('id')
                    ->first();

                $newPayload = $detail?->new_data;

                if (is_string($newPayload)) {
                    $newPayload = json_decode($newPayload, true);
                }

                if (!is_array($newPayload)) {
                    throw new \RuntimeException(
                        'Snapshot Update Vendor tidak ditemukan atau tidak valid.'
                    );
                }

                $bankDocumentIdsToDelete = $newPayload['bank_document_ids_to_delete'] ?? [];

                if (!is_array($bankDocumentIdsToDelete)) {
                    throw new \RuntimeException(
                        'Daftar dokumen rekening yang akan dihapus tidak valid.'
                    );
                }

                $bankDocumentIdsToDelete = collect($bankDocumentIdsToDelete)
                    ->map(fn($documentId) => (int) $documentId)
                    ->filter(fn($documentId) => $documentId > 0)
                    ->unique()
                    ->values();

                if ($bankDocumentIdsToDelete->isNotEmpty()) {

                    // Ambil rekening master milik vendor ini.
                    $vendorBankAccountIds = \App\Models\VendorBankAccount::where(
                        'vendor_id',
                        $vendorRequest->vendor_id
                    )->pluck('id');

                    // Ambil hanya dokumen rekening master milik vendor ini.
                    $documentsToDelete = \App\Models\VendorDocument::where(
                        'vendor_id',
                        $vendorRequest->vendor_id
                    )
                        ->whereNull('vendor_request_id')
                        ->whereNotNull('bank_account_id')
                        ->whereIn('bank_account_id', $vendorBankAccountIds)
                        ->whereIn('id', $bankDocumentIdsToDelete)
                        ->get();

                    // Pastikan semua ID benar-benar dokumen rekening milik vendor ini.
                    if ($documentsToDelete->count() !== $bankDocumentIdsToDelete->count()) {
                        throw new \RuntimeException(
                            'Ada dokumen rekening yang tidak ditemukan atau bukan milik vendor ini.'
                        );
                    }

                    foreach ($documentsToDelete as $document) {

                        // Simpan path untuk dihapus setelah transaksi berhasil.
                        if ($document->file_path) {
                            $bankDocumentFilesToDelete[] = $document->file_path;
                        }

                        // Hapus record database dalam transaksi.
                        $document->delete();
                    }
                }

                /*
    |--------------------------------------------------------------------------
    | TERAPKAN PERUBAHAN DATA VENDOR
    |--------------------------------------------------------------------------
    */

                $this->applyUpdateVendorData($vendorRequest);

                // Lanjutkan kode lama di bawah sini.


                $vendorRequest->update([
                    'current_stage' => 'COMPLETED',
                    'status' => 'COMPLETED',
                    'completed_at' => now(),
                    'rejection_reason' => null,
                    'cancellation_reason' => null,
                ]);

                $approvalQuery = \App\Models\FormApproval::query()
                    ->where('vendor_request_id', $vendorRequest->id)
                    ->where('stage', 'SAP')
                    ->where('status', 'IN_PROGRESS');

                if ($isDelegatedOnly) {
                    $approvalQuery->whereIn('nik', $originalNiks);
                } elseif (!$request->user()->isAdmin()) {
                    $approvalQuery->where('nik', $request->user()->nik);
                }

                $updatedApprovals = $approvalQuery->update([
                    'status' => 'APPROVED',
                ]);

                if ($updatedApprovals === 0) {
                    throw new \RuntimeException(
                        'FormApproval SAP yang sedang diproses tidak ditemukan atau sudah tidak aktif.'
                    );
                }

                $this->recordApprovalHistory(
                    $vendorRequest,
                    'SAP',
                    $this->getCurrentNik($request),
                    'Approved'
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 12. GENERATE PDF FINAL
        |--------------------------------------------------------------------------
        */

            $finalRequest = $this->generateFinalVendorPdf(
                $vendorRequest->id
            );


            DB::commit();

            /*
|--------------------------------------------------------------------------
| HAPUS FILE FISIK DOKUMEN REKENING
|--------------------------------------------------------------------------
|
| File baru dihapus setelah transaksi database berhasil.
|
*/

            foreach ($bankDocumentFilesToDelete as $filePath) {
                try {
                    \Illuminate\Support\Facades\Storage::disk('public')
                        ->delete($filePath);
                } catch (\Throwable $fileError) {
                    \Illuminate\Support\Facades\Log::error(
                        'Gagal menghapus file dokumen rekening lama.',
                        [
                            'vendor_request_id' => $vendorRequest->id,
                            'file_path' => $filePath,
                            'error' => $fileError->getMessage(),
                        ]
                    );
                }
            }

            // EMAIL KONFIRMASI PENYELESAIAN VENDOR

            try {
                // Refresh agar relasi vendor dan data request
                // menggunakan data terbaru setelah transaksi berhasil.
                $vendorRequest->refresh();

                $emailNotification = app(
                    \App\Services\VendorEmailNotificationService::class
                );

                if ($requestType === 'CREATE') {
                    // Email New Vendor Completed
                    $emailNotification->notifyNewVendorCompleted(
                        $vendorRequest,
                        $request->user()?->email
                    );
                } elseif ($requestType === 'UPDATE') {
                    // Email Update Vendor Completed
                    $emailNotification->notifyUpdateVendorCompleted(
                        $vendorRequest,
                        $request->user()?->email
                    );
                }
            } catch (\Throwable $emailError) {
                \Illuminate\Support\Facades\Log::error(
                    'Email SAP Completed gagal diproses.',
                    [
                        'vendor_request_id' => $vendorRequest->id,
                        'request_type' => $requestType,
                        'error' => $emailError->getMessage(),
                    ]
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 13. RESPONSE
        |--------------------------------------------------------------------------
        */

            return response()->json([
                'message' => $requestType === 'CREATE'
                    ? 'Vendor Code berhasil disimpan. Data vendor master berhasil dibuat dan pengajuan telah selesai.'
                    : 'Seluruh perubahan data vendor berhasil diterapkan dan pengajuan telah selesai.',

                'data' => $finalRequest->fresh()->load(
                    $this->vendorRelations()
                ),

                'pdf_url' => url(
                    '/api/vendor-requests/' .
                        $finalRequest->id .
                        '/pdf'
                ),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            \Illuminate\Support\Facades\Log::error(
                'Gagal menyelesaikan proses SAP',
                [
                    'vendor_request_id' => $id,
                    'request_type' => $requestType,
                    'error' => $e->getMessage(),
                ]
            );

            return response()->json([
                'message' => 'Gagal menyelesaikan proses SAP.',
                'error' => config('app.debug')
                    ? $e->getMessage()
                    : 'Terjadi kesalahan saat menyelesaikan proses SAP.',
            ], 500);
        }
    }




    private function applyUpdateVendorData(VendorRequest $vendorRequest): void
    {
        $vendor = $vendorRequest->vendor;

        if (!$vendor) {
            throw new \RuntimeException('Data vendor tidak ditemukan.');
        }

        $detail = $vendorRequest->details()
            ->latest('id')
            ->first();

        if (!$detail) {
            throw new \RuntimeException(
                'Data detail pengajuan tidak ditemukan.'
            );
        }

        $newPayload = $detail->new_data;
        $diffData = $detail->diff_data;

        // Pastikan data berbentuk array.
        if (is_string($newPayload)) {
            $newPayload = json_decode($newPayload, true);
        }

        if (is_string($diffData)) {
            $diffData = json_decode($diffData, true);
        }

        if (!is_array($newPayload) || !is_array($diffData)) {
            throw new \RuntimeException(
                'Format data pengajuan tidak valid.'
            );
        }

        /*
    |--------------------------------------------------------------------------
    | 1. UPDATE DATA UMUM VENDOR
    |--------------------------------------------------------------------------
    */

        $vendorFields = [
            'nama_perusahaan',
            'search_term',
            'pic_vendor',
            'email',
            'phone',
            'mobile_phone',
            'fax',
            'business_type',
            'address',
            'city',
            'postal_code',
            'country',
            'payment_term_id',
            'payment_term_other',
            'order_currency',
            'order_currency_other',
        ];

        $vendorData = [];

        foreach ($vendorFields as $field) {
            if (
                array_key_exists($field, $diffData) &&
                array_key_exists($field, $newPayload)
            ) {
                $vendorData[$field] = $newPayload[$field];
            }
        }

        if (!empty($vendorData)) {
            $vendor->update($vendorData);
        }

        /*
    |--------------------------------------------------------------------------
    | 2. UPDATE DATA ACCOUNTING
    |--------------------------------------------------------------------------
    */

        $accountingFields = [
            'recon_account_id',
            'recon_account_other',
        ];

        $accountingData = [];

        foreach ($accountingFields as $field) {
            if (
                array_key_exists($field, $diffData) &&
                array_key_exists($field, $newPayload)
            ) {
                $accountingData[$field] = $newPayload[$field];
            }
        }

        if (!empty($accountingData)) {
            $vendor->update($accountingData);
        }

        /*
    |--------------------------------------------------------------------------
    | 3. UPDATE WITHHOLDING TAX
    |--------------------------------------------------------------------------
    */

        if (
            array_key_exists('withholding_tax_ids', $diffData) &&
            array_key_exists('withholding_tax_ids', $newPayload)
        ) {
            if (!is_array($newPayload['withholding_tax_ids'])) {
                throw new \RuntimeException(
                    'Format Withholding Tax tidak valid.'
                );
            }

            $vendor->withholdingTaxes()->sync(
                array_values(
                    array_unique($newPayload['withholding_tax_ids'])
                )
            );
        }

        /*
    |--------------------------------------------------------------------------
    | 4. UPDATE SUBKATEGORI VENDOR
    |--------------------------------------------------------------------------
    */

        if (
            array_key_exists('vendor_subcategories', $diffData) &&
            array_key_exists('vendor_subcategories', $newPayload)
        ) {
            $subcategories = $newPayload['vendor_subcategories'];

            if (!is_array($subcategories)) {
                throw new \RuntimeException(
                    'Format subkategori vendor tidak valid.'
                );
            }

            $subcategoryRows = [];

            foreach ($subcategories as $item) {
                if (
                    !is_array($item) ||
                    empty($item['category_id']) ||
                    empty($item['subcategory'])
                ) {
                    throw new \RuntimeException(
                        'Data subkategori vendor tidak lengkap.'
                    );
                }

                $subcategoryRows[] = [
                    'category_id' => $item['category_id'],
                    'subcategory' => $item['subcategory'],
                    'category_other' => $item['category_other'] ?? null,
                ];
            }

            // Hapus subkategori lama.
            $vendor->vendorSubcategories()->delete();

            // Simpan subkategori terbaru.
            if (!empty($subcategoryRows)) {
                $vendor->vendorSubcategories()->createMany(
                    $subcategoryRows
                );

                // Sinkronkan kategori utama dengan kategori pertama.
                $firstCategory = $subcategoryRows[0];

                $vendor->update([
                    'kategori_id' => $firstCategory['category_id'],
                    'kategori_other' => $firstCategory['category_other'],
                ]);
            } else {
                $vendor->update([
                    'kategori_id' => null,
                    'kategori_other' => null,
                ]);
            }
        }

        /*
    |--------------------------------------------------------------------------
    | 5. PROSES REKENING BANK DAN DOKUMEN REKENING
    |--------------------------------------------------------------------------
    |
    | Frontend mengirim seluruh daftar rekening terbaru.
    | Rekening lama dikenali melalui source_bank_account_id.
    | Rekening baru dibuat sebagai rekening master baru.
    */

        if (array_key_exists('bank_accounts', $diffData)) {

            $stagedBankAccounts = \App\Models\VendorBankAccount::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->orderBy('id')
                ->get();

            $masterBankIds = [];

            foreach ($stagedBankAccounts as $stagedBank) {

                $bankData = [
                    'bank_name' => $stagedBank->bank_name,
                    'account_number' => $stagedBank->account_number,
                    'account_name' => $stagedBank->account_name,
                    'swift_code' => $stagedBank->swift_code,
                ];

                // Rekening lama yang diperbarui.
                if ($stagedBank->source_bank_account_id) {

                    $masterBank = $vendor->bankAccounts()
                        ->where(
                            'id',
                            $stagedBank->source_bank_account_id
                        )
                        ->first();

                    if (!$masterBank) {
                        throw new \RuntimeException(
                            'Rekening master asal tidak ditemukan pada vendor.'
                        );
                    }

                    $masterBank->update($bankData);
                } else {

                    // Rekening baru.
                    $masterBank = $vendor->bankAccounts()->create(
                        $bankData
                    );
                }

                $masterBankIds[] = (int) $masterBank->id;

                /*
            |--------------------------------------------------------------------------
            | PINDAHKAN DOKUMEN REKENING
            |--------------------------------------------------------------------------
            */

                $stagedDocuments = \App\Models\VendorDocument::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )
                    ->where('bank_account_id', $stagedBank->id)
                    ->orderBy('id')
                    ->get();

                foreach ($stagedDocuments as $document) {

                    $latestVersion = \App\Models\VendorDocument::where(
                        'vendor_id',
                        $vendor->id
                    )
                        ->where('bank_account_id', $masterBank->id)
                        ->where('document_type', $document->document_type)
                        ->max('version');

                    $document->update([
                        'vendor_id' => $vendor->id,
                        'vendor_request_id' => null,
                        'bank_account_id' => $masterBank->id,
                        'version' => ((int) $latestVersion) + 1,
                    ]);
                }
            }

            /*
        |--------------------------------------------------------------------------
        | HAPUS REKENING MASTER YANG TIDAK ADA DI DAFTAR TERBARU
        |--------------------------------------------------------------------------
        |
        | Dokumen lama tidak ikut dihapus.
        | Hubungan dokumen dengan rekening yang dihapus dikosongkan.
        */

            $existingBankAccounts = $vendor->bankAccounts()->get();

            foreach ($existingBankAccounts as $existingBank) {

                if (!in_array(
                    (int) $existingBank->id,
                    $masterBankIds,
                    true
                )) {

                    \App\Models\VendorDocument::where(
                        'bank_account_id',
                        $existingBank->id
                    )->update([
                        'bank_account_id' => null,
                    ]);

                    $existingBank->delete();
                }
            }

            /*
        |--------------------------------------------------------------------------
        | HAPUS DATA REKENING STAGING
        |--------------------------------------------------------------------------
        */

            foreach ($stagedBankAccounts as $stagedBank) {
                $stagedBank->delete();
            }
        }

        /*
    |--------------------------------------------------------------------------
    | 6. PINDAHKAN DOKUMEN UMUM DARI STAGING KE MASTER
    |--------------------------------------------------------------------------
    |
    | Dokumen umum memiliki bank_account_id = null.
    | Berlaku untuk dokumen standar maupun CUSTOM_TYPE.
    */

        $stagedGeneralDocuments = \App\Models\VendorDocument::where(
            'vendor_request_id',
            $vendorRequest->id
        )
            ->whereNull('bank_account_id')
            ->orderBy('id')
            ->get();

        foreach ($stagedGeneralDocuments as $document) {

            $latestVersion = \App\Models\VendorDocument::where(
                'vendor_id',
                $vendor->id
            )
                ->whereNull('bank_account_id')
                ->where('document_type', $document->document_type)
                ->max('version');

            $document->update([
                'vendor_id' => $vendor->id,
                'vendor_request_id' => null,
                'version' => ((int) $latestVersion) + 1,
            ]);
        }
    }

    private function processGeneralDocumentsAtKadiv(
        VendorRequest $vendorRequest
    ): array {
        $vendor = $vendorRequest->vendor;

        if (!$vendor) {
            throw new \RuntimeException('Data vendor tidak ditemukan.');
        }

        $detail = $vendorRequest->details()
            ->latest('id')
            ->first();

        if (!$detail) {
            throw new \RuntimeException(
                'Data detail pengajuan tidak ditemukan.'
            );
        }

        $newPayload = $detail->new_data;

        if (is_string($newPayload)) {
            $newPayload = json_decode($newPayload, true);
        }

        if (!is_array($newPayload)) {
            throw new \RuntimeException(
                'Format data pengajuan tidak valid.'
            );
        }

        /*
    |--------------------------------------------------------------------------
    | 1. AMBIL ID DOKUMEN UMUM YANG AKAN DIHAPUS
    |--------------------------------------------------------------------------
    */

        $deleteIds = $newPayload['general_document_ids_to_delete'] ?? [];

        if (!is_array($deleteIds)) {
            throw new \RuntimeException(
                'Daftar dokumen umum yang akan dihapus tidak valid.'
            );
        }

        $filesToDelete = [];

        if (!empty($deleteIds)) {
            $documentsToDelete = \App\Models\VendorDocument::where(
                'vendor_id',
                $vendor->id
            )
                ->whereNull('vendor_request_id')
                ->whereNull('bank_account_id')
                ->whereIn('id', $deleteIds)
                ->get();

            if ($documentsToDelete->count() !== count(array_unique($deleteIds))) {
                throw new \RuntimeException(
                    'Ada dokumen umum yang tidak ditemukan atau bukan milik vendor ini.'
                );
            }

            foreach ($documentsToDelete as $document) {
                $filesToDelete[] = $document->file_path;
                $document->delete();
            }
        }

        /*
    |--------------------------------------------------------------------------
    | 2. PINDAHKAN DOKUMEN UMUM STAGING KE MASTER
    |--------------------------------------------------------------------------
    */

        $stagedDocuments = \App\Models\VendorDocument::where(
            'vendor_request_id',
            $vendorRequest->id
        )
            ->whereNull('bank_account_id')
            ->orderBy('id')
            ->get();

        foreach ($stagedDocuments as $document) {
            $latestVersion = \App\Models\VendorDocument::where(
                'vendor_id',
                $vendor->id
            )
                ->whereNull('vendor_request_id')
                ->whereNull('bank_account_id')
                ->where('document_type', $document->document_type)
                ->max('version');

            $document->update([
                'vendor_id' => $vendor->id,
                'vendor_request_id' => null,
                'version' => ((int) $latestVersion) + 1,
            ]);
        }

        return $filesToDelete;
    }

    /**
     * Generate PDF final vendor beserta QR Code approval.
     */
    private function generateFinalVendorPdf($vendorRequestId)
    {
        $finalRequest = VendorRequest::with([
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'vendor.bankAccounts',
            'vendor.documents',
            'vendor.accountGroup',
            'vendor.reconAccount',
            'vendor.paymentTerm',
            'vendor.withholdingTaxes',
            'requester',
            'details',
            'approvalHistories.actor',
        ])->findOrFail($vendorRequestId);

        $frontendUrl = rtrim(
            env('FRONTEND_URL', 'http://localhost:5173'),
            '/'
        );

        $qrCodes = [];

        foreach ($finalRequest->approvalHistories as $approval) {
            if (empty($approval->signature_token)) {
                continue;
            }

            $payload = $frontendUrl
                . '/verify-vendor/'
                . urlencode($approval->signature_token);

            $qrCode = new QrCode(
                data: $payload,
                size: 120,
                margin: 2
            );

            $writer = new PngWriter();
            $result = $writer->write($qrCode);

            $qrCodes[$approval->id] =
                'data:image/png;base64,'
                . base64_encode($result->getString());
        }

        $logoPath = public_path('images/IBS.png');
        $logoDataUri = null;
        if (is_file($logoPath)) {
            $logoDataUri = 'data:image/png;base64,' . base64_encode(file_get_contents($logoPath));
        }

        $pdfData = VendorPdfController::buildPdfData($finalRequest);
        $pdfData['approvals'] = $finalRequest->approvalHistories;
        $pdfData['qrCodes'] = $qrCodes;
        $pdfData['logoDataUri'] = $logoDataUri;

        $pdf = Pdf::loadView('pdf.vendor-master', $pdfData);

        $pdf->setPaper('A4', 'portrait');

        $pdfPath = 'vendor-pdfs/vendor-request-'
            . $finalRequest->id
            . '.pdf';

        Storage::disk('public')->makeDirectory('vendor-pdfs');
        $saved = Storage::disk('public')->put(
            $pdfPath,
            $pdf->output()
        );

        if (!$saved) {
            throw new \RuntimeException(
                'PDF final gagal disimpan.'
            );
        }

        $finalRequest->final_pdf_path = $pdfPath;
        $finalRequest->save();

        return $finalRequest;
    }


    public function completed(Request $request)
    {
        $user = $request->user();

        $query = VendorRequest::with([
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'requester',
            'approvalHistories.actor',
            'details',
        ]);

        // Filter jenis pengajuan
        if ($request->filled('type')) {
            $reqType = strtoupper($request->query('type'));

            if (in_array($reqType, ['UPDATE', 'EXISTING'])) {
                $query->whereIn('request_type', [
                    'UPDATE',
                    'EXISTING',
                    'IMPORT_EXISTING',
                ]);
            } else {
                $query->whereIn('request_type', ['CREATE', 'NEW']);
            }
        } else {
            $query->whereIn('request_type', [
                'CREATE',
                'UPDATE',
                'NEW',
                'EXISTING',
                'IMPORT_EXISTING',
            ]);
        }

        // Role dan tahap approval yang ditampilkan
        $roleStages = [
            'ASISTEN_KADIV' => ['ASISTEN_KADIV'],
            'KADIV' => ['KADIV', 'KADIV_REQUESTER'],
            'ACCOUNTING' => ['ACCOUNTING'],
            'TAX' => ['TAX'],
            'SAP' => ['SAP'],
        ];

        $isAdmin = $user && $user->isAdmin();
        $roleName = strtoupper($user->role?->name ?? '');

        if (!$isAdmin && $user) {

            if ($roleName === 'REQUESTER') {
                // Requester hanya melihat pengajuan miliknya
                $query->where(function ($q) use ($user) {
                    $q->where('requested_by_nik', $user->nik)
                        ->orWhere('requested_by_email', $user->email)
                        ->orWhereHas('vendor', function ($vq) use ($user) {
                            $vq->where('created_by', $user->id);
                        });
                });
            } else {
                // Approver hanya melihat riwayat tahap sesuai role-nya
                $stages = $roleStages[$roleName] ?? [];

                if (empty($stages)) {
                    return response()->json([]);
                }

                $query->whereHas('approvalHistories', function ($hq) use ($stages) {
                    $hq->whereIn('approval_stage', $stages)
                        ->whereIn('status', [
                            'Approved',
                            'APPROVED',
                            'COMPLETED',
                            'Approved (Completed)',
                        ])
                        // Pastikan yang diperiksa adalah riwayat terakhir
                        // dari tahap approval tersebut.
                        ->whereRaw("
                        vendor_approval_histories.id = (
                            SELECT MAX(vah_latest.id)
                            FROM vendor_approval_histories AS vah_latest
                            WHERE vah_latest.vendor_request_id =
                                vendor_approval_histories.vendor_request_id
                            AND vah_latest.approval_stage =
                                vendor_approval_histories.approval_stage
                        )
                    ");
                });
            }
        } else {
            // Admin melihat pengajuan yang memiliki minimal satu
            // tahap approval dengan status terakhir Approved.
            $query->whereHas('approvalHistories', function ($hq) {
                $hq->whereIn('status', [
                    'Approved',
                    'APPROVED',
                    'COMPLETED',
                    'Approved (Completed)',
                ])
                    ->whereRaw("
                    vendor_approval_histories.id = (
                        SELECT MAX(vah_latest.id)
                        FROM vendor_approval_histories AS vah_latest
                        WHERE vah_latest.vendor_request_id =
                            vendor_approval_histories.vendor_request_id
                        AND vah_latest.approval_stage =
                            vendor_approval_histories.approval_stage
                    )
                ");
            });
        }

        $requests = $query
            ->latest('updated_at')
            ->get();

        return response()->json($requests);
    }


    public function rejected(Request $request)
    {
        $user = $request->user();

        $query = VendorRequest::with([
            'vendor.kategori',
            'vendor.vendorSubcategories.category',
            'requester',
            'approvalHistories.actor',
            'details',
        ])

            ->where(function ($q) {
                $q->where('current_stage', 'REJECTED')
                    ->orWhere('status', 'REJECTED');
            });

        if ($request->filled('type')) {
            $reqType = strtoupper($request->query('type'));
            if ($reqType === 'UPDATE' || $reqType === 'EXISTING') {
                $query->whereIn('request_type', ['UPDATE', 'EXISTING', 'IMPORT_EXISTING']);
            } else {
                $query->whereIn('request_type', ['CREATE', 'NEW']);
            }
        } else {
            $query->whereIn('request_type', ['CREATE', 'UPDATE', 'NEW', 'EXISTING', 'IMPORT_EXISTING']);
        }

        // Filter stage jika diminta (misal stage=ACCOUNTING / TAX / SAP)
        if ($request->filled('stage')) {
            $stage = strtoupper($request->query('stage'));
            $query->where(function ($q) use ($stage) {
                $q->whereHas('approvalHistories', function ($hq) use ($stage) {
                    $hq->where('approval_stage', $stage)
                        ->where('status', 'REJECTED');
                });
            });
        }

        if ($user && !$user->isAdmin()) {
            $roleName = strtoupper($user->role?->name ?? '');
            if (in_array($roleName, ['REQUESTER'])) {
                $query->where(function ($q) use ($user) {
                    $q->where('requested_by_nik', $user->nik)
                        ->orWhere('requested_by_email', $user->email)
                        ->orWhereHas('vendor', function ($vq) use ($user) {
                            $vq->where('created_by', $user->id);
                        });
                });
            } else {
                $query->where(function ($q) use ($user) {
                    $q->whereHas('approvalHistories', function ($hq) use ($user) {
                        $hq->where(function ($sub) use ($user) {
                            $sub->where('acted_by', $user->id)
                                ->orWhere('acted_by_nik', $user->nik)
                                ->orWhere('acted_by_email', $user->email);
                        })->whereIn('status', ['REJECTED', 'Rejected']);
                    })
                        ->orWhere('requested_by_nik', $user->nik)
                        ->orWhere('requested_by_email', $user->email)
                        ->orWhereHas('vendor', function ($vq) use ($user) {
                            $vq->where('created_by', $user->id);
                        });
                });
            }
        }

        $requests = $query->latest('updated_at')->get();

        return response()->json($requests);
    }

    /*
    |--------------------------------------------------------------------------
    | REJECT VENDOR REQUEST
    |--------------------------------------------------------------------------
    */



    public function reject(Request $request, $id)
    {
        // 1. Validasi alasan penolakan
        $validated = $request->validate([
            'rejection_reason' => 'required|string|max:1000',
        ]);

        // 2. Ambil data request
        $vendorRequest = VendorRequest::with(
            $this->vendorRelations()
        )->findOrFail($id);

        $currentStage = strtoupper(
            $vendorRequest->current_stage ?? ''
        );

        // 3. Tahap yang boleh melakukan Reject
        $allowedStages = [
            'REQUESTER',
            'ASISTEN_KADIV',
            'KADIV',
            'ACCOUNTING',
            'TAX',
            'SAP',
        ];

        if (!in_array($currentStage, $allowedStages, true)) {
            return response()->json([
                'message' => 'Pengajuan tidak dapat ditolak pada tahap ini.',
            ], 422);
        }

        // 4. Periksa hak akses approval
        if ($response = $this->ensureApprovalAccess(
            $request,
            $vendorRequest,
            $currentStage
        )) {
            return $response;
        }

        $reason = trim($validated['rejection_reason']);
        $nik = $this->getCurrentNik($request);

        $permissions = $this->getStagePermissions(
            $request,
            $currentStage
        );

        $isDelegatedOnly = !empty($permissions['is_delegated_only']);

        $originalNiks = $isDelegatedOnly
            ? $this->getDelegatedOriginalNiks($request, $currentStage)
            : [];

        // 5. Simpan perubahan dan approval history

        DB::transaction(function () use (
            $vendorRequest,
            $currentStage,
            $reason,
            $nik,
            $isDelegatedOnly,
            $originalNiks
        ) {
            $vendorRequest->update([
                'current_stage' => 'REJECTED',
                'status' => 'REJECTED',
                'rejection_reason' => $reason,
            ]);

            // Update FormApproval tahap saat ini.
            $approvalQuery = \App\Models\FormApproval::where(
                'vendor_request_id',
                $vendorRequest->id
            )
                ->where('stage', $currentStage)
                ->where('status', 'IN_PROGRESS');

            // Jika pelaksana adalah pengganti, update hanya
            // FormApproval milik pejabat asli yang didelegasikan.
            if ($isDelegatedOnly) {
                $approvalQuery->whereIn('nik', $originalNiks);
            }

            $approvalQuery->update([
                'status' => 'REJECTED',
            ]);

            // Catat NIK pelaksana sebenarnya, bukan NIK pejabat asli.
            $this->recordApprovalHistory(
                $vendorRequest,
                $currentStage,
                $nik,
                'REJECTED',
                $reason
            );
        });


        // 6. Kirim email setelah transaksi berhasil
        $vendorRequest->refresh();

        try {
            $emailNotification = app(
                \App\Services\VendorEmailNotificationService::class
            );

            $emailNotification->notifyRejected(
                $vendorRequest,
                $currentStage,
                $reason,
                $request->user()?->email
            );
        } catch (\Throwable $emailError) {
            \Illuminate\Support\Facades\Log::error(
                'Email rejection vendor gagal diproses.',
                [
                    'vendor_request_id' => $vendorRequest->id,
                    'stage' => $currentStage,
                    'error' => $emailError->getMessage(),
                ]
            );
        }

        // 7. Response
        return response()->json([
            'message' => 'Pengajuan berhasil ditolak.',
            'data' => $vendorRequest
                ->fresh()
                ->load($this->vendorRelations()),
        ]);
    }

    /**
     * Membuat nomor request VMS.
     *
     * CREATE / NEW:
     * HRIS-VMS-N-YYYYMMDD01
     *
     * UPDATE:
     * HRIS-VMS-U-YYYYMMDD01
     *
     * Harus dipanggil di dalam DB transaction.
     */
    private function createRequestNumber(string $requestType): string
    {
        $now = now();

        $year = (int) $now->format('Y');

        // Tanggal request pertama kali disubmit
        $date = $now->format('Ymd');

        $formType = 'VMS';

        // Tentukan jenis request
        $status = match (strtoupper($requestType)) {
            'CREATE', 'NEW' => 'NEW',
            'UPDATE' => 'UPDATE',

            default => throw new \InvalidArgumentException(
                'Jenis request tidak valid.'
            ),
        };

        // Prefix nomor request
        $prefix = $status === 'NEW' ? 'N' : 'U';

        // Pastikan sequence tersedia
        DB::table('request_sequences')->insertOrIgnore([
            'year' => $year,
            'form_type' => $formType,
            'status' => $status,
            'last_number' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        // Ambil sequence berdasarkan tahun, form, dan jenis request
        $sequence = DB::table('request_sequences')
            ->where('year', $year)
            ->where('form_type', $formType)
            ->where('status', $status)
            ->lockForUpdate()
            ->first();

        if (!$sequence) {
            throw new \RuntimeException(
                'Gagal mendapatkan request sequence.'
            );
        }

        // Nomor berikutnya
        $nextNumber = $sequence ? ((int) $sequence->last_number + 1) : 1;

        // Pastikan nomor request benar-benar unik dan belum ada di vendor_requests
        do {
            $candidate = sprintf(
                '%s-%s-%s%03d',
                $formType,
                $prefix,
                $date,
                $nextNumber
            );
            $exists = DB::table('vendor_requests')
                ->where('form_number', $candidate)
                ->exists();
            if ($exists) {
                $nextNumber++;
            }
        } while ($exists);

        // Update counter
        if ($sequence) {
            DB::table('request_sequences')
                ->where('id', $sequence->id)
                ->update([
                    'last_number' => $nextNumber,
                    'updated_at' => $now,
                ]);
        }

        return $candidate;
    }

    private function ensureRequestIsActive(VendorRequest $vendorRequest)
    {
        if (!in_array($vendorRequest->status, [
            'Pending',
            'Under Review',
        ], true)) {
            return response()->json([
                'message' =>
                'Pengajuan ini sudah tidak aktif dan tidak dapat diproses lagi.',
            ], 422);
        }

        return null;
    }


    /*
    |--------------------------------------------------------------------------
    | RECORD APPROVAL HISTORY
    |--------------------------------------------------------------------------
    |
    | Approval history menggunakan NIK sebagai acted_by.
    |
    */

    private function recordApprovalHistory(
        VendorRequest $vendorRequest,
        string $stage,
        ?string $nik,
        string $status,
        ?string $notes = null
    ) {
        if (!$nik) {
            throw new \RuntimeException(
                'NIK pengguna tidak ditemukan. Riwayat approval tidak dapat disimpan.'
            );
        }

        $user = \App\Models\User::where('nik', $nik)->first();

        return $vendorRequest->approvalHistories()->create([
            'approval_stage' => strtoupper($stage),
            'acted_by' => $user?->id,
            'acted_by_name' => $user?->name,
            'acted_by_nik' => $nik,
            'acted_by_email' => $user?->email,
            'status' => $status,
            'notes' => $notes,
            'acted_at' => now(),
            'signature_token' => bin2hex(random_bytes(32)),
        ]);
    }


    /*
    |--------------------------------------------------------------------------
    | GET CURRENT USER NIK
    |--------------------------------------------------------------------------
    */

    private function getCurrentNik(Request $request)
    {
        $user = $request->user();

        if (!$user) {
            return null;
        }

        return $user->nik ?? null;
    }
}
