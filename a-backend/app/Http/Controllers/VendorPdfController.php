<?php

namespace App\Http\Controllers;

use App\Models\VendorRequest;
use App\Models\Vendor;
use App\Models\VendorCategory;
use App\Models\AccountGroup;
use App\Models\ReconAccount;
use App\Models\PaymentTerm;
use App\Models\WithholdingTax;
use Barryvdh\DomPDF\Facade\Pdf;
use Endroid\QrCode\QrCode;
use Endroid\QrCode\Writer\PngWriter;
use Endroid\QrCode\ErrorCorrectionLevel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class VendorPdfController extends Controller
{
    public static function buildPdfData(VendorRequest $vendorRequest): array
    {
        $vendorRequest->loadMissing([
            'vendor.kategori',
            'vendor.bankAccounts',
            'vendor.documents',
            'vendor.accountGroup',
            'vendor.reconAccount',
            'vendor.paymentTerm',
            'vendor.withholdingTaxes',
            'vendor.vendorSubcategories.category',
            'requester',
            'details',
            'approvalHistories.actor',
        ]);

        $requestType = strtoupper($vendorRequest->request_type ?? '');

        $isCreate = $requestType === 'CREATE';

        $isUpdate = in_array(
            $requestType,
            ['UPDATE', 'EXISTING', 'IMPORT_EXISTING'],
            true
        );

        $vendor = $vendorRequest->vendor;

        if (!$vendor && $isCreate) {
            $vendor = new Vendor();
        }

        if (!$vendor) {
            abort(404, 'Data vendor tidak ditemukan.');
        }

        $detail = $vendorRequest->details
            ->sortByDesc('id')
            ->first();

        // Decode JSON snapshot.
        $decodePayload = function ($value) {
            if (is_array($value)) {
                return $value;
            }

            if (is_object($value)) {
                return (array) $value;
            }

            if (is_string($value)) {
                $decoded = json_decode($value, true);

                return is_array($decoded) ? $decoded : [];
            }

            return [];
        };

        $oldData = $decodePayload($detail?->old_data);
        $newData = $decodePayload($detail?->new_data);
        $diffData = $decodePayload($detail?->diff_data);

        /*
        |--------------------------------------------------------------------------
        | DATA EFEKTIF
        |--------------------------------------------------------------------------
        | Untuk Update, old_data menjadi dasar.
        | new_data menimpa field yang diajukan.
        | Relasi multi-value menggunakan keseluruhan data terbaru.
        */

        $effectiveData = $isUpdate
            ? array_replace($oldData, $newData)
            : $newData;

        $effectiveVendor = clone $vendor;

        $effectiveBankAccounts = collect(
            $vendor->bankAccounts ?? []
        );

        $effectiveSubcategories = collect(
            $vendor->vendorSubcategories ?? []
        )->map(function ($item) {
            return $item->subcategory ?? '';
        })->filter()->values();

        $effectiveTaxes = collect(
            $vendor->withholdingTaxes ?? []
        );

        /*
        |--------------------------------------------------------------------------
        | FIELD DATA VENDOR
        |--------------------------------------------------------------------------
        */

        $singleFields = [
            'nama_perusahaan',
            'vendor_code',
            'search_term',
            'address',
            'city',
            'postal_code',
            'country',
            'phone',
            'mobile_phone',
            'fax',
            'pic_vendor',
            'email',
            'npwp',
            'business_type',
            'payment_method',
            'company_code_purch_org',
            'account_group_other',
            'recon_account_other',
            'payment_term_other',
            'order_currency',
            'order_currency_other',
            'kategori_other',
        ];

        if ($isCreate || $isUpdate) {
            foreach ($singleFields as $field) {
                if (array_key_exists($field, $effectiveData)) {
                    $effectiveVendor->{$field} = $effectiveData[$field];
                }
            }
        }

        /*
        |--------------------------------------------------------------------------
        | RELASI KATEGORI
        |--------------------------------------------------------------------------
        */

        if (array_key_exists('kategori_id', $effectiveData)) {
            $effectiveVendor->kategori_id = $effectiveData['kategori_id'];

            $effectiveVendor->setRelation(
                'kategori',
                $effectiveData['kategori_id']
                    ? VendorCategory::find($effectiveData['kategori_id'])
                    : null
            );
        }

        /*
        |--------------------------------------------------------------------------
        | RELASI ACCOUNTING
        |--------------------------------------------------------------------------
        */

        $relations = [
            'account_group_id' => [
                'relation' => 'accountGroup',
                'model' => AccountGroup::class,
            ],
            'recon_account_id' => [
                'relation' => 'reconAccount',
                'model' => ReconAccount::class,
            ],
            'payment_term_id' => [
                'relation' => 'paymentTerm',
                'model' => PaymentTerm::class,
            ],
        ];

        foreach ($relations as $field => $config) {
            if (!array_key_exists($field, $effectiveData)) {
                continue;
            }

            $effectiveVendor->{$field} = $effectiveData[$field];

            $model = $config['model'];

            $effectiveVendor->setRelation(
                $config['relation'],
                $effectiveData[$field]
                    ? $model::find($effectiveData[$field])
                    : null
            );
        }

        /*
        |--------------------------------------------------------------------------
        | REKENING BANK
        |--------------------------------------------------------------------------
        | Gunakan seluruh bank_accounts dari new_data.
        | Jangan hanya mengambil rekening yang berubah.
        */

        if (
            array_key_exists('bank_accounts', $effectiveData) &&
            is_array($effectiveData['bank_accounts'])
        ) {
            $effectiveBankAccounts = collect(
                $effectiveData['bank_accounts']
            );
        }

        /*
        |--------------------------------------------------------------------------
        | SUBKATEGORI
        |--------------------------------------------------------------------------
        */

        if (
            array_key_exists('vendor_subcategories', $effectiveData) &&
            is_array($effectiveData['vendor_subcategories'])
        ) {
            $effectiveSubcategories = collect(
                $effectiveData['vendor_subcategories']
            )->map(function ($item) {
                if (is_array($item)) {
                    return $item['subcategory'] ?? '';
                }

                return is_object($item)
                    ? ($item->subcategory ?? '')
                    : (string) $item;
            })->filter()->unique()->values();
        }

        /*
|--------------------------------------------------------------------------
| WITHHOLDING TAX
|--------------------------------------------------------------------------
*/

        $taxChangeStatuses = [];

        if (
            array_key_exists('withholding_tax_ids', $effectiveData) &&
            is_array($effectiveData['withholding_tax_ids'])
        ) {
            $taxIds = collect($effectiveData['withholding_tax_ids'])
                ->map(fn($id) => (int) $id)
                ->filter()
                ->unique()
                ->values();

            $effectiveTaxes = $taxIds->isNotEmpty()
                ? WithholdingTax::whereIn('id', $taxIds)->get()
                : collect();
        }

        /*
|--------------------------------------------------------------------------
| RIWAYAT WITHHOLDING TAX YANG DIHAPUS
|--------------------------------------------------------------------------
*/

        if (
            $isUpdate &&
            $detail &&
            (
                array_key_exists('withholding_tax_ids', $oldData) ||
                array_key_exists('withholding_tax_ids', $newData)
            )
        ) {
            $oldTaxIds = collect($oldData['withholding_tax_ids'] ?? [])
                ->map(fn($id) => (int) $id)
                ->filter()
                ->unique()
                ->values();

            $newTaxIds = collect(
                $effectiveData['withholding_tax_ids'] ?? []
            )
                ->map(fn($id) => (int) $id)
                ->filter()
                ->unique()
                ->values();

            // Gabungkan ID tax lama dan terbaru.
            $allTaxIds = $newTaxIds
                ->merge($oldTaxIds)
                ->unique()
                ->values();

            $taxModels = $allTaxIds->isNotEmpty()
                ? WithholdingTax::whereIn('id', $allTaxIds)
                ->get()
                ->keyBy('id')
                : collect();

            // Tax terbaru ditampilkan terlebih dahulu.
            // Tax lama yang sudah dihapus ditambahkan setelahnya.
            $displayTaxIds = $newTaxIds
                ->merge($oldTaxIds->diff($newTaxIds))
                ->unique()
                ->values();

            $effectiveTaxes = $displayTaxIds
                ->map(function ($taxId) use (
                    $taxModels,
                    $oldTaxIds,
                    $newTaxIds,
                    &$taxChangeStatuses
                ) {
                    $tax = $taxModels->get($taxId);

                    if (!$tax) {
                        return null;
                    }

                    $status = null;

                    if (
                        $oldTaxIds->contains($taxId) &&
                        !$newTaxIds->contains($taxId)
                    ) {
                        $status = 'DELETED';
                    } elseif (
                        !$oldTaxIds->contains($taxId) &&
                        $newTaxIds->contains($taxId)
                    ) {
                        $status = 'ADDED';
                    }

                    $tax->setAttribute('_change_status', $status);

                    return $tax;
                })
                ->filter()
                ->values();
        }

        /*
        |--------------------------------------------------------------------------
        | PENANDA PERUBAHAN
        |--------------------------------------------------------------------------
        */

        $changeMarkers = [];
        $bankChangeStatuses = [];

        $normalize = function ($value) {
            if (is_array($value)) {
                return json_encode(
                    $value,
                    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
                );
            }

            if (is_null($value)) {
                return '';
            }

            return strtolower(trim((string) $value));
        };

        if ($isUpdate && $detail) {
            $trackedFields = [
                'nama_perusahaan',
                'vendor_code',
                'search_term',
                'address',
                'city',
                'postal_code',
                'country',
                'phone',
                'mobile_phone',
                'fax',
                'pic_vendor',
                'email',
                'npwp',
                'business_type',
                'kategori_id',
                'kategori_other',
                'payment_term_id',
                'payment_term_other',
                'order_currency',
                'order_currency_other',
                'account_group_id',
                'account_group_other',
                'recon_account_id',
                'recon_account_other',
                'payment_method',
                'company_code_purch_org',
                'withholding_tax_ids',
                'vendor_subcategories',
            ];

            foreach ($trackedFields as $field) {
                $oldValue = $oldData[$field] ?? null;
                $newValue = $newData[$field] ?? $oldValue;

                if ($normalize($oldValue) === $normalize($newValue)) {
                    continue;
                }

                $oldEmpty = $oldValue === null ||
                    $oldValue === '' ||
                    $oldValue === [];

                $newEmpty = $newValue === null ||
                    $newValue === '' ||
                    $newValue === [];

                if ($oldEmpty && !$newEmpty) {
                    $changeMarkers[$field] = 'ADDED';
                } elseif (!$oldEmpty && $newEmpty) {
                    $changeMarkers[$field] = 'REMOVED';
                } else {
                    $changeMarkers[$field] = 'UPDATED';
                }
            }

            /*
             * Jika diff_data menyimpan field yang berubah,
             * gunakan juga informasi tersebut.
             */
            foreach ($diffData as $field => $change) {
                if (!is_array($change)) {
                    continue;
                }

                if (!array_key_exists($field, $changeMarkers)) {
                    if (
                        array_key_exists('old', $change) &&
                        array_key_exists('new', $change)
                    ) {
                        $oldValue = $change['old'];
                        $newValue = $change['new'];

                        $oldEmpty = empty($oldValue) && $oldValue !== '0';
                        $newEmpty = empty($newValue) && $newValue !== '0';

                        $changeMarkers[$field] = $oldEmpty
                            ? 'ADDED'
                            : ($newEmpty ? 'REMOVED' : 'UPDATED');
                    }
                }
            }

            /*
            |--------------------------------------------------------------------------
            | STATUS PERUBAHAN REKENING BANK
            |--------------------------------------------------------------------------
            */

            $oldBanks = collect($oldData['bank_accounts'] ?? [])
                ->values();

            $newBanks = collect(
                $effectiveData['bank_accounts'] ?? $effectiveBankAccounts
            )->values();

            $matchedOldBankIndexes = [];

            foreach ($newBanks as $index => $newBank) {
                $newBank = (array) $newBank;

                $matchedOldIndex = null;

                foreach ($oldBanks as $oldIndex => $oldBank) {
                    $oldBank = (array) $oldBank;

                    // Prioritas pertama: ID rekening.
                    if (
                        !empty($newBank['id']) &&
                        !empty($oldBank['id'])
                    ) {
                        $isMatch = (string) $newBank['id'] ===
                            (string) $oldBank['id'];
                    } else {
                        // Alternatif: nomor rekening.
                        $isMatch = trim(
                            (string) ($newBank['account_number'] ?? $newBank['rekening'] ?? '')
                        ) === trim(
                            (string) ($oldBank['account_number'] ?? $oldBank['rekening'] ?? '')
                        );
                    }

                    if ($isMatch && !in_array($oldIndex, $matchedOldBankIndexes, true)) {
                        $matchedOldIndex = $oldIndex;
                        break;
                    }
                }

                if ($matchedOldIndex === null) {
                    $bankChangeStatuses[$index] = 'ADDED';
                    continue;
                }

                $matchedOldBankIndexes[] = $matchedOldIndex;

                $oldBank = (array) $oldBanks[$matchedOldIndex];

                $bankFields = [
                    'bank_name',
                    'account_number',
                    'account_name',
                    'currency',
                    'swift_code',
                ];

                foreach ($bankFields as $field) {
                    $oldValue = $oldBank[$field]
                        ?? ($field === 'account_number' ? ($oldBank['rekening'] ?? '') : '');

                    $newValue = $newBank[$field]
                        ?? ($field === 'account_number' ? ($newBank['rekening'] ?? '') : '');

                    if ($normalize($oldValue) !== $normalize($newValue)) {
                        $bankChangeStatuses[$index] = 'UPDATED';
                        break;
                    }
                }
            }

            /*
            |--------------------------------------------------------------------------
            | TAMBAHKAN REKENING YANG DIHAPUS
            |--------------------------------------------------------------------------
            */

            foreach ($oldBanks as $oldIndex => $oldBank) {
                if (in_array($oldIndex, $matchedOldBankIndexes, true)) {
                    continue;
                }

                $removedBank = (array) $oldBank;

                $removedBank['_change_status'] = 'DELETED';

                $effectiveBankAccounts->push($removedBank);
            }
        }

        /*
        |--------------------------------------------------------------------------
        | NORMALISASI BANK
        |--------------------------------------------------------------------------
        */

        $normalizedBanks = $effectiveBankAccounts
            ->values()
            ->map(function ($bank, $index) use (
                $effectiveVendor,
                $bankChangeStatuses
            ) {
                $bank = (array) $bank;

                return (object) [
                    'id' => $bank['id'] ?? null,
                    'bank_name' => $bank['bank_name'] ?? '',
                    'account_number' => $bank['account_number']
                        ?? ($bank['rekening'] ?? ''),
                    'account_name' => $bank['account_name']
                        ?? ($bank['benificiary'] ?? ''),
                    'currency' => $bank['currency']
                        ?? ($effectiveVendor->order_currency ?? 'IDR'),
                    'swift_code' => $bank['swift_code'] ?? '',
                    '_change_status' => $bank['_change_status']
                        ?? ($bankChangeStatuses[$index] ?? null),
                ];
            });

        $effectiveVendor->setRelation(
            'bankAccounts',
            $normalizedBanks
        );

        $effectiveVendor->setRelation(
            'withholdingTaxes',
            $effectiveTaxes
        );

        return [
            'vendorRequest' => $vendorRequest,
            'vendor' => $effectiveVendor,
            'bankAccounts' => $normalizedBanks,
            'subcategories' => $effectiveSubcategories,
            'selectedTaxes' => $effectiveTaxes,
            'isCreate' => $isCreate,
            'isUpdate' => $isUpdate,
            'changeMarkers' => $changeMarkers,
        ];
    }

    public function show(Request $request, $id)
    {
        $vendorRequest = VendorRequest::with([
            'approvalHistories.actor',
        ])->findOrFail($id);

        $pdfData = self::buildPdfData($vendorRequest);

        $stageOrder = [
            'REQUESTER' => 0,
            'ASISTEN_KADIV' => 1,
            'PROCUREMENT' => 1,
            'KADIV' => 2,
            'ACCOUNTING' => 3,
            'TAX' => 4,
            'SAP' => 5,
        ];

        $approvals = $vendorRequest->approvalHistories
            ->sortBy(function ($approval) use ($stageOrder) {
                return $stageOrder[strtoupper($approval->approval_stage ?? '')] ?? 99;
            })
            ->values();

        $logoPath = public_path('images/IBS.png');

        $logoDataUri = null;

        if (is_file($logoPath)) {
            $logoDataUri = 'data:image/png;base64,' .
                base64_encode(file_get_contents($logoPath));
        } else {
            Log::warning('Logo IBS tidak ditemukan.', [
                'path' => $logoPath,
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | QR CODE
        |--------------------------------------------------------------------------
        | QR hanya dibuat untuk New Vendor.
        */

        $qrCodes = [];

        $isCreate = $pdfData['isCreate'];

        if ($isCreate) {
            $writer = new PngWriter();

            foreach ($approvals as $approval) {
                if (empty($approval->signature_token)) {
                    continue;
                }

                try {
                    $verificationUrl = url(
                        'vms/verify-vendor/' . rawurlencode($approval->signature_token)
                    );

                    $qrCode = new QrCode(
                        data: $verificationUrl,
                        errorCorrectionLevel: ErrorCorrectionLevel::High,
                        size: 500,
                        margin: 12
                    );

                    $qrResult = $writer->write($qrCode);
                    $qrBinary = $qrResult->getString();

                    // Tambahkan logo IBS ke tengah QR.
                    if (
                        extension_loaded('gd') &&
                        is_file($logoPath)
                    ) {
                        $qrImage = imagecreatefromstring($qrBinary);
                        $logoImage = imagecreatefromstring(
                            file_get_contents($logoPath)
                        );

                        if ($qrImage !== false && $logoImage !== false) {
                            $qrWidth = imagesx($qrImage);
                            $qrHeight = imagesy($qrImage);

                            // Logo IBS di tengah QR diperbesar menjadi 22%
                            $logoSize = (int) round($qrWidth * 0.22);

                            // Jarak putih di sekeliling logo
                            $padding = max(8, (int) round($logoSize * 0.15));

                            $boxSize = $logoSize + ($padding * 2);

                            $left = (int) round(($qrWidth - $boxSize) / 2);
                            $top = (int) round(($qrHeight - $boxSize) / 2);

                            $white = imagecolorallocate(
                                $qrImage,
                                255,
                                255,
                                255
                            );

                            imagefilledrectangle(
                                $qrImage,
                                $left,
                                $top,
                                $left + $boxSize - 1,
                                $top + $boxSize - 1,
                                $white
                            );

                            $originalWidth = imagesx($logoImage);
                            $originalHeight = imagesy($logoImage);

                            $scale = min(
                                $logoSize / $originalWidth,
                                $logoSize / $originalHeight
                            );

                            $newWidth = max(
                                1,
                                (int) round($originalWidth * $scale)
                            );

                            $newHeight = max(
                                1,
                                (int) round($originalHeight * $scale)
                            );

                            $logoX = (int) round(
                                ($qrWidth - $newWidth) / 2
                            );

                            $logoY = (int) round(
                                ($qrHeight - $newHeight) / 2
                            );

                            imagecopyresampled(
                                $qrImage,
                                $logoImage,
                                $logoX,
                                $logoY,
                                0,
                                0,
                                $newWidth,
                                $newHeight,
                                $originalWidth,
                                $originalHeight
                            );

                            ob_start();
                            imagepng($qrImage);
                            $qrBinary = ob_get_clean();

                            imagedestroy($qrImage);
                            imagedestroy($logoImage);
                        }
                    }

                    $qrCodes[$approval->id] =
                        'data:image/png;base64,' .
                        base64_encode($qrBinary);
                } catch (\Throwable $e) {
                    Log::error('Gagal membuat QR approval vendor.', [
                        'approval_id' => $approval->id,
                        'error' => $e->getMessage(),
                    ]);
                }
            }
        }

        $pdfData['approvals'] = $approvals;
        $pdfData['qrCodes'] = $qrCodes;
        $pdfData['logoDataUri'] = $logoDataUri;

        $pdf = Pdf::loadView('pdf.vendor-master', $pdfData);

        $pdf->setPaper('A4', 'portrait');

        return $pdf->stream(
            'vendor-master-' . $vendorRequest->id . '.pdf'
        );
    }
}
