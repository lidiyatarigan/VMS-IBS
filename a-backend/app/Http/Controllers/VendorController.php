<?php

namespace App\Http\Controllers;

use App\Models\Vendor;
use App\Models\VendorDocument;
use App\Models\VendorRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;


class VendorController extends Controller
{
    /*
    |--------------------------------------------------------------------------
    | KONFIGURASI DOKUMEN
    |--------------------------------------------------------------------------
    */

    private const GENERAL_DOCUMENTS = [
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

    /*
    |--------------------------------------------------------------------------
    | VALIDASI DOKUMEN UMUM
    |--------------------------------------------------------------------------
    */


    private function generalDocumentRules(): array
    {
        $rules = [];

        // Dokumen standar
        foreach (self::GENERAL_DOCUMENTS as $field => $type) {
            $rules[$field] = ['sometimes', 'array'];

            $rules[$field . '.*'] = [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:10240',
            ];
        }

        // Dokumen tambahan / custom type
        $rules['documents'] = ['sometimes', 'array'];

        $rules['documents.*'] = [
            'sometimes',
            'array',
        ];

        $rules['documents.*.*'] = [
            'file',
            'mimes:pdf,jpg,jpeg,png',
            'max:10240',
        ];

        return $rules;
    }


    /*
    |--------------------------------------------------------------------------
    | SIMPAN DOKUMEN DAN BUAT VERSI
    |--------------------------------------------------------------------------
    */


    private function saveDocument(
        ?Vendor $vendor,
        $file,
        string $documentType,
        ?int $bankAccountId,
        Request $request,
        ?VendorRequest $vendorRequest = null
    ): void {
        if (!$file || !$file->isValid()) {
            return;
        }

        // Harus memiliki vendor atau request
        if (!$vendor && !$vendorRequest) {
            throw new \InvalidArgumentException(
                'Vendor atau Vendor Request harus tersedia.'
            );
        }

        // Tentukan apakah dokumen untuk master atau pengajuan
        $isStaging = $vendorRequest !== null;

        $versionQuery = VendorDocument::where(
            'document_type',
            $documentType
        );

        if ($isStaging) {
            $versionQuery->where(
                'vendor_request_id',
                $vendorRequest->id
            );
        } else {
            $versionQuery->where('vendor_id', $vendor->id);
        }

        if ($bankAccountId === null) {
            $versionQuery->whereNull('bank_account_id');
        } else {
            $versionQuery->where('bank_account_id', $bankAccountId);
        }

        $latestVersion = $versionQuery
            ->lockForUpdate()
            ->max('version');

        $nextVersion = ((int) $latestVersion) + 1;

        // Folder dokumen master dan pengajuan dipisahkan
        if ($isStaging) {
            $folderPath = 'vendor-requests/'
                . $vendorRequest->id
                . '/documents/';
        } else {
            $folderPath = 'vendor-documents/'
                . $vendor->id
                . '/'
                . strtolower(
                    preg_replace(
                        '/[^A-Za-z0-9_\-]/',
                        '_',
                        $documentType
                    )
                );
        }

        $filePath = $file->store(
            $folderPath,
            'public'
        );

        VendorDocument::create([
            'vendor_id' => $isStaging ? null : $vendor->id,
            'vendor_request_id' => $isStaging
                ? $vendorRequest->id
                : null,
            'bank_account_id' => $bankAccountId,
            'document_type' => $documentType,
            'file_name' => $file->getClientOriginalName(),
            'file_path' => $filePath,
            'version' => $nextVersion,
            'uploaded_by' => $request->user()?->id,
        ]);
    }


    /*
    |--------------------------------------------------------------------------
    | SIMPAN SELURUH DOKUMEN UMUM
    |--------------------------------------------------------------------------
    */


    private function saveGeneralDocuments(
        ?Vendor $vendor,
        Request $request,
        ?VendorRequest $vendorRequest = null
    ): void {
        $typeAliases = [
            'NPWP_SPPKP' => ['NPWP_SPPKP', 'NPWP', 'SPPKP'],
            'IDENTITAS_PENGURUS' => ['IDENTITAS_PENGURUS', 'KTP', 'PASPOR'],
            'DOKUMENTASI_LOKASI' => [
                'DOKUMENTASI_LOKASI',
                'SURAT_KETERANGAN_DOMISILI',
                'FOTO_TEMPAT_USAHA',
                'DOMISILI'
            ],
            'PERIZINAN_PEKERJAAN' => [
                'PERIZINAN_PEKERJAAN',
                'SIUP',
                'SBU'
            ],
            'SERTIFIKASI_KOMPETENSI' => [
                'SERTIFIKASI_KOMPETENSI',
                'SERTIFIKAT'
            ],
            'DOKUMEN_PENDUKUNG' => [
                'DOKUMEN_PENDUKUNG',
                'LAINNYA'
            ],
        ];

        foreach (self::GENERAL_DOCUMENTS as $field => $documentType) {
            $files = $request->file($field, []);

            if (!is_array($files)) {
                $files = $files ? [$files] : [];
            }

            if (empty($files)) {
                $aliases = $typeAliases[$documentType] ?? [$documentType];

                foreach ($aliases as $alias) {
                    $docFile = $request->file("documents.{$alias}");

                    if ($docFile) {
                        $files = is_array($docFile)
                            ? $docFile
                            : [$docFile];

                        break;
                    }
                }
            }

            foreach ($files as $file) {
                if ($file && $file->isValid()) {
                    $this->saveDocument(
                        $vendor,
                        $file,
                        $documentType,
                        null,
                        $request,
                        $vendorRequest
                    );
                }
            }
        }

        // Dokumen tambahan dengan CUSTOM_TYPE
        $processedTypes = array_values(self::GENERAL_DOCUMENTS);

        $allDocFiles = $request->file('documents', []);

        if (is_array($allDocFiles)) {
            foreach ($allDocFiles as $customType => $fileList) {
                $customTypeUpper = strtoupper((string) $customType);

                $isHandled = false;

                foreach ($typeAliases as $aliasList) {
                    if (in_array($customTypeUpper, $aliasList, true)) {
                        $isHandled = true;
                        break;
                    }
                }

                if (
                    $isHandled ||
                    in_array($customTypeUpper, $processedTypes, true)
                ) {
                    continue;
                }

                $files = is_array($fileList)
                    ? $fileList
                    : [$fileList];

                foreach ($files as $file) {
                    if ($file && $file->isValid()) {
                        $this->saveDocument(
                            $vendor,
                            $file,
                            $customTypeUpper,
                            null,
                            $request,
                            $vendorRequest
                        );
                    }
                }
            }
        }
    }


    private function hasNpwpDocumentUpload(Request $request): bool
    {
        $npwpAliases = [
            'NPWP_SPPKP',
            'NPWP',
            'SPPKP',
        ];

        // Periksa field dokumen yang didefinisikan di GENERAL_DOCUMENTS.
        foreach (self::GENERAL_DOCUMENTS as $field => $documentType) {
            if (strtoupper($documentType) !== 'NPWP_SPPKP') {
                continue;
            }

            $files = $request->file($field, []);

            if (!is_array($files)) {
                $files = $files ? [$files] : [];
            }

            if (!empty($files)) {
                return true;
            }
        }

        // Periksa format documents[NPWP], documents[SPPKP], dan alias lainnya.
        foreach ($npwpAliases as $alias) {
            $files = $request->file("documents.{$alias}", []);

            if (!is_array($files)) {
                $files = $files ? [$files] : [];
            }

            if (!empty($files)) {
                return true;
            }
        }

        return false;
    }

    /*
    |--------------------------------------------------------------------------
    | VALIDASI PILIHAN KATEGORI DAN SUBKATEGORI
    |--------------------------------------------------------------------------
    */

    private function validateVendorSubcategories(array $items): ?string
    {
        $combinations = [];

        foreach ($items as $item) {
            $key = $item['category_id'] . '-' . $item['subcategory'];

            // Cegah kombinasi kategori dan subkategori duplikat.
            if (in_array($key, $combinations, true)) {
                return 'Kategori dan subkategori yang sama tidak boleh dipilih lebih dari satu kali.';
            }

            $combinations[] = $key;

            // Periksa apakah kategori yang dipilih adalah Other.
            $category = DB::table('vendor_categories')
                ->where('id', $item['category_id'])
                ->first();

            if (!$category) {
                return 'Kategori yang dipilih tidak ditemukan.';
            }

            $isOther = $this->isCategoryOther($category);

            if ($isOther) {
                if (blank($item['category_other'] ?? null)) {
                    return 'Nama kategori Other wajib diisi.';
                }
            } elseif (!blank($item['category_other'] ?? null)) {
                return 'Nama kategori lainnya hanya boleh diisi jika memilih Other.';
            }
        }

        return null;
    }

    /**
     * Mengecek apakah kategori merupakan kategori 'Other' / khusus
     */
    private function isCategoryOther($category): bool
    {
        if (!$category) {
            return false;
        }

        $desc = strtolower(trim((string) ($category->category_desc ?? $category->name ?? '')));
        $catCode = strtoupper(trim((string) ($category->cat_code ?? '')));

        return str_contains($desc, 'other') || in_array($catCode, ['VMS_012', 'VMS_015']);
    }

    /*
    |--------------------------------------------------------------------------
    | SIMPAN KATEGORI DAN SUBKATEGORI VENDOR
    |--------------------------------------------------------------------------
    */

    private function saveVendorSubcategories(
        Vendor $vendor,
        array $items
    ): void {
        foreach ($items as $item) {
            $category = DB::table('vendor_categories')
                ->where('id', $item['category_id'])
                ->first();

            $isOther = $this->isCategoryOther($category);

            $vendor->vendorSubcategories()->create([
                'category_id' => $item['category_id'],
                'category_other' => $isOther && !blank($item['category_other'] ?? null)
                    ? trim($item['category_other'])
                    : null,
                'subcategory' => $item['subcategory'],
            ]);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | GET ALL ACTIVE VENDORS
    |--------------------------------------------------------------------------
    */

    public function index()
    {
        $vendors = Vendor::with([
            'kategori',
            'vendorSubcategories.category',
            'bankAccounts.documents',
            'documents',
            'creator',
            'accountGroup',
            'reconAccount',
            'latestRequest',
        ])
            ->whereNotNull('vendor_code')
            ->where('vendor_code', '!=', '')
            ->latest()
            ->get();

        return response()->json($vendors);
    }

    /*
    |--------------------------------------------------------------------------
    | GET EXISTING VENDORS
    |--------------------------------------------------------------------------
    */

    public function existingIndex()
    {
        $vendors = Vendor::with([
            'kategori',
            'vendorSubcategories.category',
            'bankAccounts.documents',
            'documents',
            'creator',
            'accountGroup',
            'reconAccount',
            'latestRequest',
            'requests',
        ])
            ->whereNotNull('vendor_code')
            ->where('vendor_code', '!=', '')
            ->where(function ($query) {
                $query->where('source_type', 'EXISTING')
                    ->orWhereHas('requests', function ($rq) {
                        $rq->where('current_stage', 'COMPLETED')
                            ->orWhere('status', 'COMPLETED');
                    });
            })
            ->orderBy('nama_perusahaan')
            ->get();

        return response()->json($vendors);
    }

    /*
    |--------------------------------------------------------------------------
    | GENERATE REQUEST NUMBER
    |--------------------------------------------------------------------------
    */

    private function createRequestNumber(string $requestType): string
    {
        $now = now();
        $year = (int) $now->format('Y');
        $dateStr = $now->format('Ymd');
        $formType = 'VMS';

        $status = match (strtoupper($requestType)) {
            'CREATE', 'NEW' => 'NEW',
            'UPDATE' => 'UPDATE',
            default => throw new \InvalidArgumentException(
                'Jenis request tidak valid.'
            ),
        };

        $prefix = $status === 'NEW' ? 'N' : 'U';

        DB::table('request_sequences')->insertOrIgnore([
            'year' => $year,
            'form_type' => $formType,
            'status' => $status,
            'last_number' => 0,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $sequence = DB::table('request_sequences')
            ->where('year', $year)
            ->where('form_type', $formType)
            ->where('status', $status)
            ->lockForUpdate()
            ->first();

        $reqnum = $sequence ? ((int) $sequence->last_number + 1) : 1;

        // Pastikan nomor request benar-benar unik dan belum ada di vendor_requests
        do {
            $candidate = sprintf(
                '%s-%s-%s%03d',
                $formType,
                $prefix,
                $dateStr,
                $reqnum
            );
            $exists = DB::table('vendor_requests')
                ->where('form_number', $candidate)
                ->exists();
            if ($exists) {
                $reqnum++;
            }
        } while ($exists);

        if ($sequence) {
            DB::table('request_sequences')
                ->where('id', $sequence->id)
                ->update([
                    'last_number' => $reqnum,
                    'updated_at' => $now,
                ]);
        }

        return $candidate;
    }

    /*
    |--------------------------------------------------------------------------
    | CREATE VENDOR
    |--------------------------------------------------------------------------
    */

    public function store(Request $request)
    {
        $action = $request->input('action', 'submit');

        $request->merge([
            'action' => $action,
        ]);

        if ($action === 'draft') {
            $rules = [
                'action' => ['required', 'in:draft,submit'],

                'nama_perusahaan' => 'required|string|max:255',
                'search_term' => 'nullable|string|max:255',
                'address' => 'nullable|string',
                'city' => 'nullable|string|max:100',
                'postal_code' => 'nullable|string|max:20',
                'country' => 'nullable|string|max:100',

                'phone' => 'nullable|string|max:50',
                'mobile_phone' => 'nullable|string|max:50',
                'fax' => 'nullable|string|max:50',
                'pic_vendor' => 'nullable|string|max:255',
                'email' => 'nullable|email|max:255',

                'npwp' => 'nullable|string|max:100',
                'business_type' => 'nullable|string|max:255',

                'vendor_subcategories' => ['nullable', 'array'],
                'vendor_subcategories.*.category_id' => [
                    'nullable',
                    'integer',
                    'exists:vendor_categories,id',
                ],
                'vendor_subcategories.*.subcategory' => [
                    'nullable',
                    'in:Material,Jasa',
                ],
                'vendor_subcategories.*.category_other' => [
                    'nullable',
                    'string',
                    'max:255',
                ],

                'payment_term_id' => 'nullable|exists:payment_terms,id',
                'payment_term_other' => 'nullable|string|max:255',
                'order_currency' => 'nullable|in:IDR,USD,OTHER',
                'order_currency_other' => 'nullable|string|max:255',

                'bank_accounts' => ['nullable', 'array'],
                'bank_accounts.*.bank_name' => [
                    'nullable',
                    'string',
                    'max:255',
                ],
                'bank_accounts.*.account_number' => [
                    'nullable',
                    'string',
                    'max:100',
                ],
                'bank_accounts.*.account_name' => [
                    'nullable',
                    'string',
                    'max:255',
                ],
                'bank_accounts.*.swift_code' => [
                    'nullable',
                    'string',
                    'max:50',
                ],
                'bank_accounts.*.documents' => [
                    'sometimes',
                    'array',
                ],
                'bank_accounts.*.documents.*' => [
                    'file',
                    'mimes:pdf,jpg,jpeg,png',
                    'max:10240',
                ],
            ];
        } else {
            $rules = [
                'action' => ['required', 'in:draft,submit'],

                'nama_perusahaan' => 'required|string|max:255',
                'search_term' => 'nullable|string|max:255',
                'address' => 'required|string',
                'city' => 'required|string|max:100',
                'postal_code' => 'required|string|max:20',
                'country' => 'nullable|string|max:100',

                'phone' => 'required|string|max:50',
                'mobile_phone' => 'required|string|max:50',
                'fax' => 'nullable|string|max:50',
                'pic_vendor' => 'required|string|max:255',
                'email' => 'required|email|max:255',

                'npwp' => 'required|string|max:100',
                'business_type' => 'nullable|string|max:255',

                'vendor_subcategories' => [
                    'required',
                    'array',
                    'min:1',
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
                'vendor_subcategories.*.category_other' => [
                    'nullable',
                    'string',
                    'max:255',
                ],

                'payment_term_id' => 'nullable|exists:payment_terms,id',
                'payment_term_other' => 'nullable|string|max:255',
                'order_currency' => 'nullable|in:IDR,USD,OTHER',
                'order_currency_other' => 'nullable|string|max:255',

                'bank_accounts' => [
                    'required',
                    'array',
                    'min:1',
                ],
                'bank_accounts.*.bank_name' => [
                    'required',
                    'string',
                    'max:255',
                ],
                'bank_accounts.*.account_number' => [
                    'required',
                    'string',
                    'max:100',
                ],
                'bank_accounts.*.account_name' => [
                    'required',
                    'string',
                    'max:255',
                ],
                'bank_accounts.*.swift_code' => [
                    'nullable',
                    'string',
                    'max:50',
                ],
                'bank_accounts.*.documents' => [
                    'sometimes',
                    'array',
                ],
                'bank_accounts.*.documents.*' => [
                    'file',
                    'mimes:pdf,jpg,jpeg,png',
                    'max:10240',
                ],
            ];
        }

        $messages = [
            'nama_perusahaan.required' => 'Nama Perusahaan wajib diisi.',
            'address.required' => 'Alamat (Street Address) wajib diisi.',
            'city.required' => 'Kota wajib diisi.',
            'postal_code.required' => 'Kode Pos wajib diisi.',
            'phone.required' => 'Nomor Telepon wajib diisi.',
            'mobile_phone.required' => 'Nomor Handphone wajib diisi.',
            'pic_vendor.required' => 'Nama PIC Vendor wajib diisi.',
            'email.required' => 'Email PIC Vendor wajib diisi.',
            'email.email' => 'Format email PIC Vendor tidak valid.',
            'npwp.required' => 'Nomor NPWP wajib diisi.',
            'vendor_subcategories.required' =>
            'Pilih minimal satu Kategori dan Subkategori Vendor.',
            'bank_accounts.required' =>
            'Minimal satu data Rekening Bank wajib diisi.',
            'bank_accounts.*.bank_name.required' =>
            'Nama Bank wajib diisi.',
            'bank_accounts.*.account_number.required' =>
            'Nomor Rekening wajib diisi.',
            'bank_accounts.*.account_name.required' =>
            'Nama Pemilik Rekening wajib diisi.',
        ];

        $validated = $request->validate(
            array_merge($rules, $this->generalDocumentRules()),
            $messages
        );



        $subcategoryError = $this->validateVendorSubcategories(
            $validated['vendor_subcategories'] ?? []
        );

        if ($subcategoryError) {
            return response()->json([
                'message' => $subcategoryError,
                'errors' => [
                    'vendor_subcategories' => [$subcategoryError],
                ],
            ], 422);
        }

        /*
    |--------------------------------------------------------------------------
    | VALIDASI FIELD OTHER
    |--------------------------------------------------------------------------
    */

        if ($action === 'submit') {
            $otherErrors = [];

            if (!empty($validated['payment_term_id'])) {
                $paymentTerm = DB::table('payment_terms')
                    ->where('id', $validated['payment_term_id'])
                    ->first();

                if (
                    strtolower(trim($paymentTerm->name ?? '')) === 'other'
                    && blank($validated['payment_term_other'] ?? null)
                ) {
                    $otherErrors['payment_term_other'] = [
                        'Due Date Payment Other wajib diisi.',
                    ];
                }
            }

            if (
                ($validated['order_currency'] ?? '') === 'OTHER'
                && blank($validated['order_currency_other'] ?? null)
            ) {
                $otherErrors['order_currency_other'] = [
                    'Keterangan Order Currency Other wajib diisi.',
                ];
            }

            if (!empty($otherErrors)) {
                return response()->json([
                    'message' => 'Mohon lengkapi field yang wajib diisi.',
                    'errors' => $otherErrors,
                ], 422);
            }
        }

        DB::beginTransaction();

        try {
            /*
        |--------------------------------------------------------------------------
        | 1. CEK USER
        |--------------------------------------------------------------------------
        */

            $user = $request->user();

            if (!$user) {
                throw new \RuntimeException(
                    'Pengguna belum terautentikasi.'
                );
            }

            if ($action === 'submit' && empty($user->nik)) {
                throw new \RuntimeException(
                    'NIK Requester tidak ditemukan. Pengajuan tidak dapat dikirim.'
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 2. TENTUKAN KATEGORI REQUEST
        |--------------------------------------------------------------------------
        */

            $firstSubcat = collect(
                $validated['vendor_subcategories'] ?? []
            )->first();

            $catId = $firstSubcat['category_id']
                ?? $request->input('kategori_id');

            $catOther = $firstSubcat['category_other']
                ?? $request->input('kategori_other');

            $catCode = null;

            if ($catId) {
                $category = DB::table('vendor_categories')
                    ->where('id', $catId)
                    ->first();

                $catCode = $category->cat_code ?? null;
            }

            /*
        |--------------------------------------------------------------------------
        | 3. TENTUKAN STATUS REQUEST
        |--------------------------------------------------------------------------
        */

            if ($action === 'draft') {
                $requestStatus = 'DRAFT';
                $currentStage = 'REQUESTER';
                $submittedAt = null;
            } else {
                $requestStatus = 'PENDING_L1';
                $currentStage = 'ASISTEN_KADIV';
                $submittedAt = now();
            }

            /*
        |--------------------------------------------------------------------------
        | 4. BUAT VENDOR REQUEST
        |--------------------------------------------------------------------------
        |
        | PENTING:
        | vendor_id tetap NULL karena vendor master belum dibuat.
        |
        */

            $internalVendorCode = $action === 'submit'
                ? $this->createInternalVendorCode()
                : null;

            \Illuminate\Support\Facades\Log::info(
                'DEBUG INTERNAL VENDOR CODE',
                [
                    'action' => $action,
                    'generated_code' => $internalVendorCode,
                ]
            );

            $vendorRequest = VendorRequest::create([
                'vendor_id' => null,
                'request_type' => 'CREATE',

                'internal_vendor_code' => $internalVendorCode,

                // SAP Vendor Code belum tersedia
                'sap_vendor_code' => null,

                'cat_code' => $catCode,

                'form_number' => $action === 'submit'
                    ? $this->createRequestNumber('CREATE')
                    : null,

                'requested_by_nik' => $user->nik,
                'requested_by_email' => $user->email,

                'status' => $requestStatus,
                'current_stage' => $currentStage,
                'submitted_at' => $submittedAt,
            ]);

            /*
        |--------------------------------------------------------------------------
        | 5. SIMPAN SNAPSHOT DATA FORM KE VENDOR REQUEST DETAILS
        |--------------------------------------------------------------------------
        |
        | File tidak disimpan ke JSON.
        | File disimpan di tabel vendor_documents.
        |
        */

            $bankAccountData = collect(
                $validated['bank_accounts'] ?? []
            )->map(function ($bank) {
                return [
                    'bank_name' => $bank['bank_name'] ?? null,
                    'account_number' => $bank['account_number'] ?? null,
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ];
            })->values()->all();

            $vendorData = [
                'nama_perusahaan' => $validated['nama_perusahaan'] ?? null,
                'search_term' => $validated['search_term'] ?? null,
                'address' => $validated['address'] ?? null,
                'city' => $validated['city'] ?? null,
                'postal_code' => $validated['postal_code'] ?? null,
                'country' => $validated['country'] ?? null,

                'phone' => $validated['phone'] ?? null,
                'mobile_phone' => $validated['mobile_phone'] ?? null,
                'fax' => $validated['fax'] ?? null,
                'pic_vendor' => $validated['pic_vendor'] ?? null,
                'email' => $validated['email'] ?? null,

                'npwp' => $validated['npwp'] ?? null,
                'business_type' => $validated['business_type'] ?? null,

                'kategori_id' => $catId,
                'kategori_other' => $catOther,

                'company_code_purch_org' =>
                '1200 / 1300 (All Comp. Code)',

                'payment_term_id' =>
                $validated['payment_term_id'] ?? null,
                'payment_term_other' =>
                $validated['payment_term_other'] ?? null,

                'order_currency' =>
                $validated['order_currency'] ?? null,
                'order_currency_other' =>
                $validated['order_currency_other'] ?? null,

                'vendor_subcategories' =>
                $validated['vendor_subcategories'] ?? [],

                'bank_accounts' => $bankAccountData,
            ];

            $vendorRequest->details()->create([
                'old_data' => null,
                'new_data' => $vendorData,
                'diff_data' => null,
                'changed_by_nik' => $user->nik,
                'changed_by_email' => $user->email,
            ]);

            /*
        |--------------------------------------------------------------------------
        | 6. RIWAYAT APPROVAL REQUESTER & FORM APPROVALS
        |--------------------------------------------------------------------------
        */

            if ($action === 'submit') {
                $vendorRequest->approvalHistories()->create([
                    'approval_stage' => 'REQUESTER',
                    'acted_by' => $user->id,
                    'acted_by_name' => $user->name,
                    'acted_by_nik' => $user->nik,
                    'acted_by_email' => $user->email,
                    'status' => 'Submitted',
                    'notes' =>
                    'Pengajuan vendor baru disubmit oleh Requester.',
                    'acted_at' => now(),
                    'signature_token' => bin2hex(random_bytes(32)),
                ]);

                if ($catCode) {
                    $layers = DB::table('master_approval_layer')
                        ->where('cat_code', $catCode)
                        ->where('type', 'Approval')
                        ->orderBy('priority')
                        ->get();

                    foreach ($layers as $layer) {
                        \App\Models\FormApproval::firstOrCreate(
                            [
                                'vendor_request_id' => $vendorRequest->id,
                                'priority' => $layer->priority,
                            ],
                            [
                                'stage' => $layer->stage,
                                'nik' => $layer->nik,
                                'email' => $layer->email,
                                'status' => $layer->priority === 1
                                    ? 'IN_PROGRESS'
                                    : 'WAITING',
                            ]
                        );
                    }
                }
            }

            /*
        |--------------------------------------------------------------------------
        | 7. SIMPAN BANK ACCOUNT SEBAGAI DATA STAGING
        |--------------------------------------------------------------------------
        |
        | vendor_id = NULL
        | vendor_request_id = ID pengajuan
        |
        */

            $bankAccounts = $validated['bank_accounts'] ?? [];

            foreach ($bankAccounts as $index => $bank) {
                // Lewati baris rekening yang benar-benar kosong saat Draft.
                if (
                    blank($bank['bank_name'] ?? null) &&
                    blank($bank['account_number'] ?? null) &&
                    blank($bank['account_name'] ?? null) &&
                    blank($bank['swift_code'] ?? null)
                ) {
                    continue;
                }

                $bankAccount = \App\Models\VendorBankAccount::create([
                    'vendor_id' => null,
                    'vendor_request_id' => $vendorRequest->id,

                    'bank_name' => $bank['bank_name'] ?? '',
                    'account_number' => $bank['account_number'] ?? '',
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ]);

                $bankDocuments = $request->file(
                    "bank_accounts.{$index}.documents",
                    []
                );

                if (!is_array($bankDocuments)) {
                    $bankDocuments = $bankDocuments
                        ? [$bankDocuments]
                        : [];
                }

                foreach ($bankDocuments as $file) {
                    $this->saveDocument(
                        null,
                        $file,
                        'REKENING',
                        (int) $bankAccount->id,
                        $request,
                        $vendorRequest
                    );
                }
            }

            /*
        |--------------------------------------------------------------------------
        | 8. SIMPAN DOKUMEN UMUM SEBAGAI DATA STAGING
        |--------------------------------------------------------------------------
        */

            $this->saveGeneralDocuments(
                null,
                $request,
                $vendorRequest
            );

            DB::commit();


            // KIRIM EMAIL SETELAH TRANSAKSI BERHASIL
            // Draft tidak mengirim email.
            if ($action === 'submit') {
                try {
                    $emailNotification = app(
                        \App\Services\VendorEmailNotificationService::class
                    );

                    // 1. Email konfirmasi kepada Requester.
                    $emailNotification->notifySubmissionSuccessful(
                        $vendorRequest->fresh(),
                        $user->email
                    );

                    // 2. Email pemberitahuan kepada approver aktif.
                    $emailNotification->notifyCurrentApprover(
                        $vendorRequest->fresh(),
                        '[VMS] - Approval Request',
                        'Terdapat pengajuan vendor baru yang membutuhkan persetujuan Anda.',
                        $user->email
                    );
                } catch (\Throwable $emailError) {
                    \Illuminate\Support\Facades\Log::error(
                        'Notifikasi email New Vendor gagal diproses.',
                        [
                            'request_id' => $vendorRequest->id,
                            'error' => $emailError->getMessage(),
                        ]
                    );
                }
            }


            /*
        |--------------------------------------------------------------------------
        | 9. RESPONSE
        |--------------------------------------------------------------------------
        */

            $vendorRequest->load([
                'details',
                'approvalHistories',
                'formApprovals',
            ]);

            $stagedBankAccounts = \App\Models\VendorBankAccount::with(
                'documents'
            )
                ->where('vendor_request_id', $vendorRequest->id)
                ->get();

            $vendorRequest->setRelation(
                'bankAccounts',
                $stagedBankAccounts
            );

            return response()->json([
                'message' => $action === 'draft'
                    ? 'Draft vendor berhasil disimpan.'
                    : 'Pengajuan vendor berhasil dikirim.',
                'data' => $vendorRequest,
            ], 201);
        } catch (\Throwable $e) {
            DB::rollBack();

            report($e);

            return response()->json([
                'message' => 'Gagal menyimpan vendor.',
                'error' => config('app.debug')
                    ? $e->getMessage()
                    : 'Terjadi kesalahan saat menyimpan data vendor.',
            ], 500);
        }
    }

    private function createInternalVendorCode(): string
    {
        $lastRequest = VendorRequest::where(
            'request_type',
            'CREATE'
        )
            ->whereNotNull('internal_vendor_code')
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $lastNumber = 0;

        if ($lastRequest && preg_match(
            '/^INT-VMS-(\d+)$/',
            $lastRequest->internal_vendor_code,
            $matches
        )) {
            $lastNumber = (int) $matches[1];
        }

        return 'INT-VMS-' . str_pad(
            $lastNumber + 1,
            4,
            '0',
            STR_PAD_LEFT
        );
    }


    public function updateNewVendorDraft(Request $request, $id)
    {
        $action = strtolower($request->input('action', 'draft'));

        if (!in_array($action, ['draft', 'submit'], true)) {
            return response()->json([
                'message' => 'Aksi tidak valid.',
            ], 422);
        }

        $request->merge([
            'action' => $action,
        ]);

        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Pengguna belum terautentikasi.',
            ], 401);
        }

        if ($action === 'submit' && empty($user->nik)) {
            return response()->json([
                'message' => 'NIK Requester tidak ditemukan.',
            ], 422);
        }

        // Ambil request yang akan dilanjutkan.
        $vendorRequest = VendorRequest::findOrFail($id);

        // Pastikan hanya New Vendor milik Requester yang dapat diubah.
        $isOwner = (
            $vendorRequest->requested_by_nik === $user->nik
            || $vendorRequest->requested_by_email === $user->email
        );

        $isEditableStatus = in_array(
            strtoupper($vendorRequest->status),
            ['DRAFT', 'CANCEL_APPROVE'],
            true
        );

        if (
            strtoupper($vendorRequest->request_type) !== 'CREATE'
            || !$isEditableStatus
            || strtoupper($vendorRequest->current_stage) !== 'REQUESTER'
            || !$isOwner
        ) {
            return response()->json([
                'message' => 'Pengajuan tidak ditemukan atau Anda tidak memiliki hak untuk mengubahnya.',
            ], 403);
        }

        /*
    |--------------------------------------------------------------------------
    | VALIDASI FORM
    |--------------------------------------------------------------------------
    */

        $isDraft = $action === 'draft';

        $rules = [
            'action' => ['required', 'in:draft,submit'],

            'nama_perusahaan' => 'required|string|max:255',
            'search_term' => 'nullable|string|max:255',
            'address' => $isDraft ? 'nullable|string' : 'required|string',
            'city' => $isDraft ? 'nullable|string|max:100' : 'required|string|max:100',
            'postal_code' => $isDraft ? 'nullable|string|max:20' : 'required|string|max:20',
            'country' => 'nullable|string|max:100',

            'phone' => $isDraft ? 'nullable|string|max:50' : 'required|string|max:50',
            'mobile_phone' => $isDraft ? 'nullable|string|max:50' : 'required|string|max:50',
            'fax' => 'nullable|string|max:50',
            'pic_vendor' => $isDraft ? 'nullable|string|max:255' : 'required|string|max:255',
            'email' => $isDraft ? 'nullable|email|max:255' : 'required|email|max:255',

            'npwp' => $isDraft ? 'nullable|string|max:100' : 'required|string|max:100',
            'business_type' => 'nullable|string|max:255',

            'vendor_subcategories' => $isDraft
                ? ['nullable', 'array']
                : ['required', 'array', 'min:1'],

            'vendor_subcategories.*.category_id' => $isDraft
                ? ['nullable', 'integer', 'exists:vendor_categories,id']
                : ['required', 'integer', 'exists:vendor_categories,id'],

            'vendor_subcategories.*.subcategory' => $isDraft
                ? ['nullable', 'in:Material,Jasa']
                : ['required', 'in:Material,Jasa'],

            'vendor_subcategories.*.category_other' => [
                'nullable',
                'string',
                'max:255',
            ],

            'payment_term_id' => 'nullable|exists:payment_terms,id',
            'payment_term_other' => 'nullable|string|max:255',
            'order_currency' => 'nullable|in:IDR,USD,OTHER',
            'order_currency_other' => 'nullable|string|max:255',

            'bank_accounts' => $isDraft
                ? ['nullable', 'array']
                : ['required', 'array', 'min:1'],

            'bank_accounts.*.id' => [
                'nullable',
                'integer',
            ],

            'bank_accounts.*.bank_name' => $isDraft
                ? ['nullable', 'string', 'max:255']
                : ['required', 'string', 'max:255'],

            'bank_accounts.*.account_number' => $isDraft
                ? ['nullable', 'string', 'max:100']
                : ['required', 'string', 'max:100'],

            'bank_accounts.*.account_name' => $isDraft
                ? ['nullable', 'string', 'max:255']
                : ['required', 'string', 'max:255'],

            'bank_accounts.*.swift_code' => [
                'nullable',
                'string',
                'max:50',
            ],

            'bank_accounts.*.documents' => [
                'sometimes',
                'array',
            ],

            'bank_accounts.*.documents.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:10240',
            ],
        ];

        $messages = [
            'nama_perusahaan.required' => 'Nama Perusahaan wajib diisi.',
            'address.required' => 'Alamat (Street Address) wajib diisi.',
            'city.required' => 'Kota wajib diisi.',
            'postal_code.required' => 'Kode Pos wajib diisi.',
            'phone.required' => 'Nomor Telepon wajib diisi.',
            'mobile_phone.required' => 'Nomor Handphone wajib diisi.',
            'pic_vendor.required' => 'Nama PIC Vendor wajib diisi.',
            'email.required' => 'Email PIC Vendor wajib diisi.',
            'email.email' => 'Format email PIC Vendor tidak valid.',
            'npwp.required' => 'Nomor NPWP wajib diisi.',
            'vendor_subcategories.required' =>
            'Pilih minimal satu Kategori dan Subkategori Vendor.',
            'bank_accounts.required' =>
            'Minimal satu data Rekening Bank wajib diisi.',
            'bank_accounts.*.bank_name.required' =>
            'Nama Bank wajib diisi.',
            'bank_accounts.*.account_number.required' =>
            'Nomor Rekening wajib diisi.',
            'bank_accounts.*.account_name.required' =>
            'Nama Pemilik Rekening wajib diisi.',
        ];

        $validated = $request->validate(
            array_merge($rules, $this->generalDocumentRules()),
            $messages
        );

        $subcategoryError = $this->validateVendorSubcategories(
            $validated['vendor_subcategories'] ?? []
        );

        if ($subcategoryError) {
            return response()->json([
                'message' => $subcategoryError,
                'errors' => [
                    'vendor_subcategories' => [$subcategoryError],
                ],
            ], 422);
        }

        /*
    |--------------------------------------------------------------------------
    | VALIDASI FIELD OTHER SAAT SUBMIT
    |--------------------------------------------------------------------------
    */

        if ($action === 'submit') {
            $otherErrors = [];

            if (!empty($validated['payment_term_id'])) {
                $paymentTerm = DB::table('payment_terms')
                    ->where('id', $validated['payment_term_id'])
                    ->first();

                if (
                    strtolower(trim($paymentTerm->name ?? '')) === 'other'
                    && blank($validated['payment_term_other'] ?? null)
                ) {
                    $otherErrors['payment_term_other'] = [
                        'Due Date Payment Other wajib diisi.',
                    ];
                }
            }

            if (
                ($validated['order_currency'] ?? '') === 'OTHER'
                && blank($validated['order_currency_other'] ?? null)
            ) {
                $otherErrors['order_currency_other'] = [
                    'Keterangan Order Currency Other wajib diisi.',
                ];
            }

            if (!empty($otherErrors)) {
                return response()->json([
                    'message' => 'Mohon lengkapi field yang wajib diisi.',
                    'errors' => $otherErrors,
                ], 422);
            }
        }

        DB::beginTransaction();

        try {
            /*
        |--------------------------------------------------------------------------
        | TENTUKAN KATEGORI
        |--------------------------------------------------------------------------
        */

            $firstSubcat = collect(
                $validated['vendor_subcategories'] ?? []
            )->first();

            $catId = $firstSubcat['category_id']
                ?? $request->input('kategori_id');

            $catOther = $firstSubcat['category_other']
                ?? $request->input('kategori_other');

            $catCode = null;

            if ($catId) {
                $category = DB::table('vendor_categories')
                    ->where('id', $catId)
                    ->first();

                $catCode = $category->cat_code ?? null;
            }

            /*
        |--------------------------------------------------------------------------
        | SIAPKAN DATA FORM
        |--------------------------------------------------------------------------
        */

            $bankAccountData = collect(
                $validated['bank_accounts'] ?? []
            )->map(function ($bank) {
                return [
                    'id' => $bank['id'] ?? null,
                    'bank_name' => $bank['bank_name'] ?? null,
                    'account_number' => $bank['account_number'] ?? null,
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ];
            })->values()->all();

            $vendorData = [
                'nama_perusahaan' => $validated['nama_perusahaan'] ?? null,
                'search_term' => $validated['search_term'] ?? null,
                'address' => $validated['address'] ?? null,
                'city' => $validated['city'] ?? null,
                'postal_code' => $validated['postal_code'] ?? null,
                'country' => $validated['country'] ?? null,

                'phone' => $validated['phone'] ?? null,
                'mobile_phone' => $validated['mobile_phone'] ?? null,
                'fax' => $validated['fax'] ?? null,
                'pic_vendor' => $validated['pic_vendor'] ?? null,
                'email' => $validated['email'] ?? null,

                'npwp' => $validated['npwp'] ?? null,
                'business_type' => $validated['business_type'] ?? null,

                'kategori_id' => $catId,
                'kategori_other' => $catOther,

                'company_code_purch_org' =>
                '1200 / 1300 (All Comp. Code)',

                'payment_term_id' =>
                $validated['payment_term_id'] ?? null,
                'payment_term_other' =>
                $validated['payment_term_other'] ?? null,

                'order_currency' =>
                $validated['order_currency'] ?? null,
                'order_currency_other' =>
                $validated['order_currency_other'] ?? null,

                'vendor_subcategories' =>
                $validated['vendor_subcategories'] ?? [],

                'bank_accounts' => $bankAccountData,
            ];

            /*
        |--------------------------------------------------------------------------
        | SIMPAN SNAPSHOT BARU
        |--------------------------------------------------------------------------
        |
        | Detail sebelumnya tidak dihapus agar riwayat perubahan tetap ada.
        |
        */

            $vendorRequest->details()->create([
                'old_data' => null,
                'new_data' => $vendorData,
                'diff_data' => null,
                'changed_by_nik' => $user->nik,
                'changed_by_email' => $user->email,
            ]);

            $vendorRequest->update([
                'cat_code' => $catCode,
            ]);

            /*
        |--------------------------------------------------------------------------
        | UPDATE / TAMBAH REKENING BANK
        |--------------------------------------------------------------------------
        */

            foreach (($validated['bank_accounts'] ?? []) as $index => $bank) {
                if (
                    blank($bank['bank_name'] ?? null)
                    && blank($bank['account_number'] ?? null)
                    && blank($bank['account_name'] ?? null)
                    && blank($bank['swift_code'] ?? null)
                ) {
                    continue;
                }

                $bankData = [
                    'bank_name' => $bank['bank_name'] ?? '',
                    'account_number' => $bank['account_number'] ?? '',
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ];

                if (!empty($bank['id'])) {
                    $bankAccount = \App\Models\VendorBankAccount::where(
                        'vendor_request_id',
                        $vendorRequest->id
                    )->findOrFail($bank['id']);

                    $bankAccount->update($bankData);
                } else {
                    $bankAccount = \App\Models\VendorBankAccount::create(
                        array_merge($bankData, [
                            'vendor_id' => null,
                            'vendor_request_id' => $vendorRequest->id,
                        ])
                    );
                }

                /*
             * Simpan dokumen rekening yang baru di-upload.
             * Dokumen lama tidak di-upload ulang atau dihapus.
             */
                $bankDocuments = $request->file(
                    "bank_accounts.{$index}.documents",
                    []
                );

                if (!is_array($bankDocuments)) {
                    $bankDocuments = $bankDocuments
                        ? [$bankDocuments]
                        : [];
                }

                foreach ($bankDocuments as $file) {
                    $this->saveDocument(
                        null,
                        $file,
                        'REKENING',
                        (int) $bankAccount->id,
                        $request,
                        $vendorRequest
                    );
                }
            }

            /*
|--------------------------------------------------------------------------
| HAPUS DOKUMEN YANG DIPILIH REQUESTER
|--------------------------------------------------------------------------
*/

            $deleteDocumentIds = $request->input('delete_document_ids', []);

            if (!is_array($deleteDocumentIds)) {
                $deleteDocumentIds = [];
            }

            if (!empty($deleteDocumentIds)) {
                $documentsToDelete = VendorDocument::where(
                    'vendor_request_id',
                    $vendorRequest->id
                )
                    ->whereIn('id', $deleteDocumentIds)
                    ->get();

                foreach ($documentsToDelete as $document) {
                    // Hapus file fisik dari storage.
                    if (
                        $document->file_path &&
                        \Illuminate\Support\Facades\Storage::disk('public')
                        ->exists($document->file_path)
                    ) {
                        \Illuminate\Support\Facades\Storage::disk('public')
                            ->delete($document->file_path);
                    }

                    // Hapus record dokumen dari database.
                    $document->delete();
                }
            }

            /*
            |--------------------------------------------------------------------------
            | SIMPAN DOKUMEN UMUM BARU
            |--------------------------------------------------------------------------
            */

            $this->saveGeneralDocuments(
                null,
                $request,
                $vendorRequest
            );

            /*
        |--------------------------------------------------------------------------
        | JIKA HANYA SAVE DRAFT
        |--------------------------------------------------------------------------
        */

            if ($action === 'draft') {
                DB::commit();

                return response()->json([
                    'message' => 'Draft vendor berhasil diperbarui.',
                    'data' => $vendorRequest->load([
                        'details',
                        'bankAccounts.documents',
                        'documents',
                    ]),
                ]);
            }

            /*
|--------------------------------------------------------------------------
| JIKA SUBMIT DRAFT
|--------------------------------------------------------------------------
*/

            // Buat Internal Vendor Code jika belum tersedia.
            $internalVendorCode = $vendorRequest->internal_vendor_code;

            if (blank($internalVendorCode)) {
                $internalVendorCode = $this->createInternalVendorCode();
            }

            $vendorRequest->update([
                'internal_vendor_code' => $internalVendorCode,

                'form_number' => $vendorRequest->form_number
                    ?: $this->createRequestNumber('CREATE'),

                'status' => 'PENDING_L1',
                'current_stage' => 'ASISTEN_KADIV',
                'submitted_at' => now(),
            ]);
            // Riwayat bahwa Requester mengirim pengajuan.
            $vendorRequest->approvalHistories()->create([
                'approval_stage' => 'REQUESTER',
                'acted_by' => $user->id,
                'acted_by_name' => $user->name,
                'acted_by_nik' => $user->nik,
                'acted_by_email' => $user->email,
                'status' => 'Submitted',
                'notes' => 'Draft vendor baru disubmit oleh Requester.',
                'acted_at' => now(),
                'signature_token' => bin2hex(random_bytes(32)),
            ]);

            // Buat tahapan approval berdasarkan kategori.
            if ($catCode) {
                $layers = DB::table('master_approval_layer')
                    ->where('cat_code', $catCode)
                    ->where('type', 'Approval')
                    ->orderBy('priority')
                    ->get();

                foreach ($layers as $layer) {
                    \App\Models\FormApproval::updateOrCreate(
                        [
                            'vendor_request_id' => $vendorRequest->id,
                            'priority' => $layer->priority,
                        ],
                        [
                            'stage' => $layer->stage,
                            'nik' => $layer->nik,
                            'email' => $layer->email,
                            'status' => (int) $layer->priority === 1
                                ? 'IN_PROGRESS'
                                : 'WAITING',
                        ]
                    );
                }
            }

            DB::commit();


            // KIRIM EMAIL SETELAH DRAFT BERHASIL DISUBMIT
            try {
                $emailNotification = app(
                    \App\Services\VendorEmailNotificationService::class
                );

                // 1. Email konfirmasi kepada Requester.
                $emailNotification->notifySubmissionSuccessful(
                    $vendorRequest->fresh(),
                    $user->email
                );

                // 2. Email pemberitahuan kepada approver aktif.
                $emailNotification->notifyCurrentApprover(
                    $vendorRequest->fresh(),
                    '[VMS] - Approval Request',
                    'Terdapat pengajuan vendor baru yang membutuhkan persetujuan Anda.',
                    $user->email
                );
            } catch (\Throwable $emailError) {
                \Illuminate\Support\Facades\Log::error(
                    'Notifikasi email Submit Draft gagal diproses.',
                    [
                        'request_id' => $vendorRequest->id,
                        'error' => $emailError->getMessage(),
                    ]
                );
            }


            return response()->json([
                'message' => 'Draft berhasil disubmit dan diteruskan ke Asisten Kadiv.',
                'data' => $vendorRequest->load([
                    'details',
                    'approvalHistories',
                    'formApprovals',
                    'bankAccounts.documents',
                    'documents',
                ]),
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();

            report($e);

            return response()->json([
                'message' => 'Gagal memperbarui Draft vendor.',
                'error' => config('app.debug')
                    ? $e->getMessage()
                    : 'Terjadi kesalahan saat memperbarui Draft.',
            ], 500);
        }
    }



    /*
    |--------------------------------------------------------------------------
    | GET DETAIL VENDOR
    |--------------------------------------------------------------------------
    */

    public function show($id)
    {
        $vendor = Vendor::with([
            'kategori',
            'vendorSubcategories.category',
            'paymentTerm',
            'bankAccounts.documents',
            'documents',
            'creator',
            'accountGroup',
            'reconAccount',
            'withholdingTaxes',
            'latestRequest',
        ])->findOrFail($id);

        if (empty($vendor->kategori_id) && $vendor->vendorSubcategories->isNotEmpty()) {
            $firstSub = $vendor->vendorSubcategories->first();
            $vendor->kategori_id = $firstSub->category_id;
            if (!$vendor->kategori && $firstSub->category) {
                $vendor->setRelation('kategori', $firstSub->category);
            }
        }

        return response()->json($vendor);
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE VENDOR
    |--------------------------------------------------------------------------
    */


    public function update(Request $request, $id)
    {
        $vendor = Vendor::findOrFail($id);

        $user = $request->user() ?: \Illuminate\Support\Facades\Auth::user();

        if (!$user && auth('sanctum')->check()) {
            $user = auth('sanctum')->user();
        }

        if (!$user) {
            return response()->json([
                'message' => 'Pengguna belum terautentikasi.',
            ], 401);
        }

        $role = strtoupper($user->role?->name ?? $user->role ?? '');
        $isAdmin = (bool) ($user->is_admin ?? false) || $role === 'ADMIN';

        $canUpdate = $isAdmin || $role === 'REQUESTER';

        if (!$canUpdate) {
            return response()->json([
                'message' => 'Hanya Administrator dan Requester yang memiliki hak akses untuk mengedit data vendor.',
            ], 403);
        }

        if ($vendor->is_active === false && !$isAdmin) {
            return response()->json([
                'message' => 'Vendor ini sedang dinonaktifkan dan tidak dapat diajukan perbaikan. Hubungi Administrator untuk mengaktifkan kembali.',
            ], 403);
        }

        if (blank($vendor->vendor_code)) {
            return response()->json([
                'message' => 'Update hanya dapat dilakukan pada vendor yang sudah memiliki Vendor Code SAP.',
            ], 422);
        }

        /*
    |--------------------------------------------------------------------------
    | 1. NORMALISASI DATA
    |--------------------------------------------------------------------------
    */

        if (!$request->has('vendor_subcategories') && $request->filled('kategori_id')) {
            $catId = (int) $request->input('kategori_id');
            $catOther = $request->input('kategori_other');
            $subs = $request->input('subcategories', ['Material', 'Jasa']);

            if (is_string($subs)) {
                $subs = explode(',', $subs);
            }

            $vendorSubcategories = [];

            foreach ((array) $subs as $sub) {
                $sub = trim((string) $sub);

                if ($sub !== '') {
                    $vendorSubcategories[] = [
                        'category_id' => $catId,
                        'subcategory' => $sub,
                        'category_other' => $catOther,
                    ];
                }
            }

            if (empty($vendorSubcategories)) {
                $vendorSubcategories = [
                    [
                        'category_id' => $catId,
                        'subcategory' => 'Material',
                        'category_other' => $catOther,
                    ],
                    [
                        'category_id' => $catId,
                        'subcategory' => 'Jasa',
                        'category_other' => $catOther,
                    ],
                ];
            }

            $request->merge([
                'vendor_subcategories' => $vendorSubcategories,
            ]);
        }

        $nullableFields = [
            'account_group_id',
            'account_group_other',
            'recon_account_id',
            'recon_account_other',
            'payment_method',
            'payment_term_other',
            'order_currency_other',
            'business_type',
            'search_term',
            'kategori_other',
        ];

        $merges = [];

        foreach ($nullableFields as $field) {
            if ($request->has($field) && $request->input($field) === '') {
                $merges[$field] = null;
            }
        }

        if (!empty($merges)) {
            $request->merge($merges);
        }

        /*
    |--------------------------------------------------------------------------
    | 2. VALIDASI DATA
    |--------------------------------------------------------------------------
    */

        $rules = [
            // DATA PERUSAHAAN
            'nama_perusahaan' => ['required', 'string', 'max:255'],
            'vendor_code' => [
                'nullable',
                'string',
                'max:255',
                'unique:vendors,vendor_code,' . $vendor->id,
            ],
            'search_term' => ['nullable', 'string', 'max:255'],
            'address' => ['required', 'string'],
            'city' => ['required', 'string', 'max:100'],
            'postal_code' => ['required', 'string', 'max:20'],
            'country' => ['required', 'string', 'max:100'],

            // CONTACT
            'phone' => ['required', 'string', 'max:50'],
            'mobile_phone' => ['required', 'string', 'max:50'],
            'fax' => ['nullable', 'string', 'max:50'],
            'pic_vendor' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255'],

            // DATA PERPAJAKAN
            'npwp' => ['required', 'string', 'max:100'],
            'business_type' => ['nullable', 'string', 'max:255'],

            // KATEGORI DAN SUBKATEGORI
            'vendor_subcategories' => ['required', 'array', 'min:1'],
            'vendor_subcategories.*.category_id' => [
                'required',
                'integer',
                'exists:vendor_categories,id',
            ],
            'vendor_subcategories.*.subcategory' => [
                'required',
                'in:Material,Jasa',
            ],
            'vendor_subcategories.*.category_other' => [
                'nullable',
                'string',
                'max:255',
            ],

            // PAYMENT
            'payment_term_id' => [
                'required',
                'exists:payment_terms,id',
            ],
            'payment_term_other' => ['nullable', 'string', 'max:255'],
            'order_currency' => ['required', 'in:IDR,USD,OTHER'],
            'order_currency_other' => ['nullable', 'string', 'max:255'],

            // COMPANY CODE / PURCH ORG
            'company_code_purch_org' => [
                'nullable',
                'string',
                'max:255',
            ],

            // ACCOUNTING
            'account_group_id' => [
                'nullable',
                'exists:account_groups,id',
            ],
            'account_group_other' => [
                'nullable',
                'string',
                'max:255',
            ],
            'recon_account_id' => [
                'nullable',
                'exists:recon_accounts,id',
            ],
            'recon_account_other' => [
                'nullable',
                'string',
                'max:255',
            ],
            'payment_method' => [
                'nullable',
                'string',
                'max:100',
            ],

            // BANK ACCOUNTS
            'bank_accounts' => ['required', 'array', 'min:1'],
            'bank_accounts.*.id' => [
                'nullable',
                'integer',
                'distinct',
            ],
            'bank_accounts.*.bank_name' => [
                'required',
                'string',
                'max:255',
            ],
            'bank_accounts.*.account_number' => [
                'required',
                'string',
                'max:100',
            ],
            'bank_accounts.*.account_name' => [
                'required',
                'string',
                'max:255',
            ],
            'bank_accounts.*.swift_code' => [
                'nullable',
                'string',
                'max:50',
            ],
            'bank_accounts.*.documents' => [
                'sometimes',
                'array',
            ],
            'bank_accounts.*.documents.*' => [
                'file',
                'mimes:pdf,jpg,jpeg,png',
                'max:10240',
            ],

            // WITHHOLDING TAX
            'withholding_tax_ids' => ['nullable', 'array'],
            'withholding_tax_ids.*' => [
                'integer',
                'distinct',
                'exists:withholding_taxes,id',
            ],

            // DOKUMEN YANG AKAN DIHAPUS
            'delete_document_ids' => ['sometimes', 'array'],
            'delete_document_ids.*' => [
                'required',
                'integer',
                'distinct',
                'exists:vendor_documents,id',
            ],
        ];

        $validated = $request->validate(
            array_merge($rules, $this->generalDocumentRules())
        );

        /*
|--------------------------------------------------------------------------
| VALIDASI DOKUMEN YANG AKAN DIHAPUS
|--------------------------------------------------------------------------
*/

        $deleteDocumentIds = collect(
            $validated['delete_document_ids'] ?? []
        )
            ->map(fn($documentId) => (int) $documentId)
            ->unique()
            ->values();

        $documentsToDelete = VendorDocument::where('vendor_id', $vendor->id)
            ->whereNull('vendor_request_id')
            ->whereIn('id', $deleteDocumentIds)
            ->get();

        // Pastikan semua dokumen benar-benar milik vendor yang sedang diedit.
        if ($documentsToDelete->count() !== $deleteDocumentIds->count()) {
            return response()->json([
                'message' => 'Ada dokumen yang tidak ditemukan atau bukan milik vendor ini.',
            ], 422);
        }

        // Pisahkan dokumen umum dan dokumen rekening.
        $generalDocumentIdsToDelete = $documentsToDelete
            ->whereNull('bank_account_id')
            ->pluck('id')
            ->values()
            ->toArray();

        $bankDocumentIdsToDelete = $documentsToDelete
            ->whereNotNull('bank_account_id')
            ->pluck('id')
            ->values()
            ->toArray();

        /*
|--------------------------------------------------------------------------
| VALIDASI NPWP DAN DOKUMEN NPWP
|--------------------------------------------------------------------------
*/

        // Normalisasi NPWP untuk membandingkan nomor.
        $oldNpwp = preg_replace('/\D+/', '', (string) $vendor->npwp);
        $newNpwp = preg_replace('/\D+/', '', (string) ($validated['npwp'] ?? ''));

        // Periksa apakah ada upload dokumen NPWP/SPPKP.
        $hasNpwpDocumentUpload = $this->hasNpwpDocumentUpload($request);

        // NPWP tidak boleh diubah melalui Update Vendor.
        $oldNpwp = preg_replace('/\D+/', '', (string) $vendor->npwp);
        $newNpwp = preg_replace('/\D+/', '', (string) $validated['npwp']);

        if ($oldNpwp !== $newNpwp) {
            return response()->json([
                'message' => 'Perubahan NPWP tidak dapat dilakukan melalui Update Vendor. Silakan buat pengajuan New Vendor.',
                'field' => 'npwp',
                'redirect_to' => '/vendors/add/new',
            ], 422);
        }

        // Requester tidak boleh mengubah Vendor Code SAP.
        if (!$isAdmin) {
            $validated['vendor_code'] = $vendor->vendor_code;
        }

        $subcategoryError = $this->validateVendorSubcategories(
            $validated['vendor_subcategories']
        );

        if ($subcategoryError) {
            return response()->json([
                'message' => $subcategoryError,
                'errors' => [
                    'vendor_subcategories' => [$subcategoryError],
                ],
            ], 422);
        }

        /*
        |--------------------------------------------------------------------------
        | VALIDASI FIELD YANG TIDAK BOLEH DIUBAH
        |--------------------------------------------------------------------------
        */

        $immutableFields = [
            'account_group_id' => 'Account Group tidak dapat diubah melalui Update Vendor. Silakan buat pengajuan New Vendor.',
            'account_group_other' => 'Account Group tidak dapat diubah melalui Update Vendor. Silakan buat pengajuan New Vendor.',
            'payment_method' => 'Payment Method merupakan nilai default dan tidak dapat diubah.',
            'company_code_purch_org' => 'Company Code / Purch Org merupakan nilai default dan tidak dapat diubah.',
        ];

        foreach ($immutableFields as $field => $message) {
            if (
                array_key_exists($field, $validated) &&
                (string) ($validated[$field] ?? '') !==
                (string) ($vendor->{$field} ?? '')
            ) {
                return response()->json([
                    'message' => $message,
                    'field' => $field,
                    'redirect_to' => str_starts_with($field, 'account_group')
                        ? '/vendors/add/new'
                        : null,
                ], 422);
            }
        }

        /*
    |--------------------------------------------------------------------------
    | 3. VALIDASI KEPEMILIKAN REKENING
    |--------------------------------------------------------------------------
    */

        $submittedBankIds = collect($validated['bank_accounts'])
            ->pluck('id')
            ->filter(fn($bankId) => $bankId !== null && $bankId !== '')
            ->map(fn($bankId) => (int) $bankId)
            ->values();

        $existingBankIds = $vendor->bankAccounts()
            ->pluck('id')
            ->map(fn($bankId) => (int) $bankId);

        // Pastikan rekening dengan ID yang dikirim memang milik vendor ini.
        if ($submittedBankIds->diff($existingBankIds)->isNotEmpty()) {
            return response()->json([
                'message' => 'Ada rekening bank yang bukan milik vendor ini.',
                'errors' => [
                    'bank_accounts' => [
                        'Muat ulang halaman dan periksa kembali rekening bank.',
                    ],
                ],
            ], 422);
        }

        if ($isAdmin) {
            $bankIdsToDelete = $existingBankIds->diff($submittedBankIds);

            $hasDocuments = VendorDocument::whereIn(
                'bank_account_id',
                $bankIdsToDelete
            )->exists();

            if ($hasDocuments) {
                return response()->json([
                    'message' => 'Rekening tidak dapat dihapus karena masih memiliki dokumen.',
                    'errors' => [
                        'bank_accounts' => [
                            'Hapus atau pindahkan dokumen rekening terlebih dahulu.',
                        ],
                    ],
                ], 422);
            }
        }

        /*
    |--------------------------------------------------------------------------
    | 4. MULAI TRANSAKSI
    |--------------------------------------------------------------------------
    */

        DB::beginTransaction();

        try {
            $documentFields = array_keys(self::GENERAL_DOCUMENTS);

            $vendorData = collect($validated)
                ->except(array_merge(
                    [
                        'bank_accounts',
                        'withholding_tax_ids',
                        'vendor_subcategories',

                        // Field yang tidak boleh berubah melalui Update Vendor.
                        'account_group_id',
                        'account_group_other',
                        'payment_method',
                        'company_code_purch_org',
                        'npwp',
                    ],
                    $documentFields
                ))
                ->all();

            // Field yang hanya boleh berubah melalui approval.
            $approvalVendorFields = [
                'recon_account_id',
                'recon_account_other',
            ];

            $fieldMeta = [
                'nama_perusahaan' => [
                    'label' => 'Nama Perusahaan',
                    'role' => 'REQUESTER',
                ],
                'search_term' => [
                    'label' => 'Search Term',
                    'role' => 'REQUESTER',
                ],
                'business_type' => [
                    'label' => 'Business Type',
                    'role' => 'REQUESTER',
                ],
                'address' => [
                    'label' => 'Alamat Perusahaan',
                    'role' => 'REQUESTER',
                ],
                'city' => [
                    'label' => 'Kota',
                    'role' => 'REQUESTER',
                ],
                'postal_code' => [
                    'label' => 'Kode Pos',
                    'role' => 'REQUESTER',
                ],
                'country' => [
                    'label' => 'Negara',
                    'role' => 'REQUESTER',
                ],
                'phone' => [
                    'label' => 'Nomor Telepon',
                    'role' => 'REQUESTER',
                ],
                'mobile_phone' => [
                    'label' => 'No. Handphone / PIC',
                    'role' => 'REQUESTER',
                ],
                'fax' => [
                    'label' => 'Fax',
                    'role' => 'REQUESTER',
                ],
                'pic_vendor' => [
                    'label' => 'Contact Person / PIC',
                    'role' => 'REQUESTER',
                ],
                'email' => [
                    'label' => 'Email Perusahaan',
                    'role' => 'REQUESTER',
                ],
                'npwp' => [
                    'label' => 'NPWP',
                    'role' => 'REQUESTER',
                ],
                'payment_term_id' => [
                    'label' => 'Term of Payment',
                    'role' => 'REQUESTER',
                ],
                'payment_term_other' => [
                    'label' => 'Term of Payment Other',
                    'role' => 'REQUESTER',
                ],
                'order_currency' => [
                    'label' => 'Mata Uang (Order Currency)',
                    'role' => 'REQUESTER',
                ],
                'order_currency_other' => [
                    'label' => 'Order Currency Other',
                    'role' => 'REQUESTER',
                ],
                'company_code_purch_org' => [
                    'label' => 'Company Code / Purch Org',
                    'role' => 'SAP',
                ],
                'account_group_id' => [
                    'label' => 'Account Group',
                    'role' => 'ACCOUNTING',
                ],
                'account_group_other' => [
                    'label' => 'Account Group Other',
                    'role' => 'ACCOUNTING',
                ],
                'recon_account_id' => [
                    'label' => 'Recon Account',
                    'role' => 'ACCOUNTING',
                ],
                'recon_account_other' => [
                    'label' => 'Recon Account Other',
                    'role' => 'ACCOUNTING',
                ],
                'payment_method' => [
                    'label' => 'Payment Method',
                    'role' => 'ACCOUNTING',
                ],
                'vendor_code' => [
                    'label' => 'Vendor Code SAP',
                    'role' => 'SAP',
                ],
            ];

            /*
        |--------------------------------------------------------------------------
        | 5. SIAPKAN OLD DATA
        |--------------------------------------------------------------------------
        */

            $vendor->load([
                'bankAccounts',
                'vendorSubcategories',
                'withholdingTaxes',
            ]);

            $oldSnapshot = $vendor->toArray();

            $oldSnapshot['bank_accounts'] = $vendor->bankAccounts
                ->map(fn($b) => [
                    'bank_name' => $b->bank_name,
                    'account_number' => $b->account_number,
                    'account_name' => $b->account_name,
                    'swift_code' => $b->swift_code,
                ])
                ->values()
                ->toArray();

            $oldSnapshot['vendor_subcategories'] = $vendor->vendorSubcategories
                ->map(fn($s) => [
                    'category_id' => $s->category_id,
                    'subcategory' => $s->subcategory,
                    'category_other' => $s->category_other,
                ])
                ->values()
                ->toArray();

            $oldSnapshot['withholding_tax_ids'] = $vendor->withholdingTaxes
                ->pluck('id')
                ->map(fn($taxId) => (int) $taxId)
                ->sort()
                ->values()
                ->toArray();

            /*
        |--------------------------------------------------------------------------
        | 6. SIAPKAN NEW DATA
        |--------------------------------------------------------------------------
        */

            $newTaxIds = array_key_exists('withholding_tax_ids', $validated)
                ? collect($validated['withholding_tax_ids'] ?? [])
                ->map(fn($taxId) => (int) $taxId)
                ->sort()
                ->values()
                ->toArray()
                : $oldSnapshot['withholding_tax_ids'];

            $newBankAccounts = collect($validated['bank_accounts'])
                ->map(fn($bank) => [
                    'id' => $bank['id'] ?? null,
                    'bank_name' => $bank['bank_name'] ?? null,
                    'account_number' => $bank['account_number'] ?? null,
                    'account_name' => $bank['account_name'] ?? null,
                    'swift_code' => $bank['swift_code'] ?? null,
                ])
                ->values()
                ->toArray();

            $newSubcategories = collect($validated['vendor_subcategories'])
                ->map(fn($s) => [
                    'category_id' => (int) $s['category_id'],
                    'subcategory' => $s['subcategory'],
                    'category_other' => $s['category_other'] ?? null,
                ])
                ->values()
                ->toArray();

            /*
|--------------------------------------------------------------------------
| CEK APAKAH ADA PERUBAHAN DATA UMUM
|--------------------------------------------------------------------------
*/

            $newPayload = array_merge(
                $oldSnapshot,
                $vendorData,
                [
                    'bank_accounts' => $newBankAccounts,
                    'vendor_subcategories' => $newSubcategories,
                    'withholding_tax_ids' => $newTaxIds,

                    // ID dokumen yang baru boleh dihapus setelah approval.
                    'general_document_ids_to_delete' => $generalDocumentIdsToDelete,
                    'bank_document_ids_to_delete' => $bankDocumentIdsToDelete,
                ]
            );

            /*
        |--------------------------------------------------------------------------
        | 7. HITUNG PERUBAHAN DATA (DIFF)
        |--------------------------------------------------------------------------
        */


            $diffData = [];

            foreach ($vendorData as $key => $value) {
                $oldValue = $oldSnapshot[$key] ?? null;

                // Lewati data array karena sudah dibandingkan
                // secara khusus di bagian berikutnya.
                if (is_array($oldValue) || is_array($value)) {
                    continue;
                }

                if ((string) ($oldValue ?? '') !== (string) ($value ?? '')) {
                    $diffData[$key] = [
                        'field' => $key,
                        'label' => $fieldMeta[$key]['label']
                            ?? ucwords(str_replace('_', ' ', $key)),
                        'role' => $fieldMeta[$key]['role'] ?? 'REQUESTER',
                        'old' => $oldValue,
                        'new' => $value,
                    ];
                }
            }


            // PERBANDINGAN REKENING BANK
            $oldBankList = collect($oldSnapshot['bank_accounts'])
                ->map(fn($b) => [
                    'bank_name' => $b['bank_name'] ?? null,
                    'account_number' => $b['account_number'] ?? null,
                    'account_name' => $b['account_name'] ?? null,
                    'swift_code' => $b['swift_code'] ?? null,
                ])
                ->values()
                ->toArray();

            $newBankList = collect($newBankAccounts)
                ->map(fn($b) => [
                    'bank_name' => $b['bank_name'] ?? null,
                    'account_number' => $b['account_number'] ?? null,
                    'account_name' => $b['account_name'] ?? null,
                    'swift_code' => $b['swift_code'] ?? null,
                ])
                ->values()
                ->toArray();

            if ($oldBankList !== $newBankList) {
                $diffData['bank_accounts'] = [
                    'field' => 'bank_accounts',
                    'label' => 'Rekening Bank',
                    'role' => 'REQUESTER',
                    'old' => $oldBankList,
                    'new' => $newBankList,
                    'old_items' => $oldBankList,
                    'new_items' => $newBankList,
                ];
            }


            // Periksa apakah ada dokumen rekening bank yang diunggah.
            $hasBankDocumentUploads = false;

            foreach ($validated['bank_accounts'] as $index => $bank) {
                $bankDocuments = $request->file(
                    "bank_accounts.{$index}.documents",
                    []
                );

                if (!is_array($bankDocuments)) {
                    $bankDocuments = $bankDocuments ? [$bankDocuments] : [];
                }

                if (!empty($bankDocuments)) {
                    $hasBankDocumentUploads = true;
                    break;
                }
            }

            // Dokumen baru juga dianggap sebagai perubahan rekening bank.
            if ($hasBankDocumentUploads) {
                if (!isset($diffData['bank_accounts'])) {
                    $diffData['bank_accounts'] = [
                        'field' => 'bank_accounts',
                        'label' => 'Dokumen Rekening Bank',
                        'role' => 'REQUESTER',
                        'old' => $oldBankList,
                        'new' => $newBankList,
                        'old_items' => $oldBankList,
                        'new_items' => $newBankList,
                    ];
                }

                $diffData['bank_accounts']['documents_changed'] = true;
            }


            // PERBANDINGAN SUBKATEGORI
            $oldSubcategories = $oldSnapshot['vendor_subcategories'];
            $newSubcategories = $newSubcategories;

            if ($oldSubcategories !== $newSubcategories) {
                $diffData['vendor_subcategories'] = [
                    'field' => 'vendor_subcategories',
                    'label' => 'Subkategori',
                    'role' => 'REQUESTER',
                    'old' => $oldSubcategories,
                    'new' => $newSubcategories,
                ];
            }

            // PERBANDINGAN WITHHOLDING TAX
            $oldTaxIds = collect($oldSnapshot['withholding_tax_ids'])
                ->map(fn($taxId) => (int) $taxId)
                ->sort()
                ->values();

            $newTaxCollection = collect($newTaxIds)
                ->map(fn($taxId) => (int) $taxId)
                ->sort()
                ->values();

            if ($oldTaxIds->join(',') !== $newTaxCollection->join(',')) {
                $oldTaxLabels = DB::table('withholding_taxes')
                    ->whereIn('id', $oldTaxIds)
                    ->pluck('name')
                    ->join(', ');

                $newTaxLabels = DB::table('withholding_taxes')
                    ->whereIn('id', $newTaxCollection)
                    ->pluck('name')
                    ->join(', ');

                $diffData['withholding_tax_ids'] = [
                    'field' => 'withholding_tax_ids',
                    'label' => 'Withholding Tax (PPH)',
                    'role' => 'TAX',
                    'old' => $oldTaxLabels ?: 'Belum ada pajak',
                    'new' => $newTaxLabels ?: 'Belum ada pajak',
                    'old_items' => $oldTaxIds->toArray(),
                    'new_items' => $newTaxCollection->toArray(),
                ];
            }

            $hasGeneralDocumentUploads = false;

            $hasUploadedFile = function ($value) use (&$hasUploadedFile): bool {
                if ($value instanceof \Illuminate\Http\UploadedFile) {
                    return $value->isValid();
                }

                if (is_array($value)) {
                    foreach ($value as $item) {
                        if ($hasUploadedFile($item)) {
                            return true;
                        }
                    }
                }

                return false;
            };

            // Dokumen standar
            foreach (array_keys(self::GENERAL_DOCUMENTS) as $field) {
                if ($hasUploadedFile($request->file($field))) {
                    $hasGeneralDocumentUploads = true;
                    break;
                }
            }

            // Dokumen tambahan / custom
            if (!$hasGeneralDocumentUploads) {
                $hasGeneralDocumentUploads = $hasUploadedFile(
                    $request->file('documents', [])
                );
            }

            if ($hasGeneralDocumentUploads || !empty($generalDocumentIdsToDelete)) {
                $diffData['general_documents'] = [
                    'field' => 'general_documents',
                    'label' => 'Dokumen Umum Perusahaan',
                    'role' => 'REQUESTER',
                    'old' => [],
                    'new' => [
                        'uploaded' => $hasGeneralDocumentUploads,
                        'deleted_document_ids' => $generalDocumentIdsToDelete,
                    ],
                ];
            }

            // Penghapusan dokumen rekening bank dianggap sebagai perubahan bank.
            if (!empty($bankDocumentIdsToDelete)) {
                if (!isset($diffData['bank_accounts'])) {
                    $diffData['bank_accounts'] = [
                        'field' => 'bank_accounts',
                        'label' => 'Dokumen Rekening Bank',
                        'role' => 'REQUESTER',
                        'old' => $oldBankList,
                        'new' => $newBankList,
                        'old_items' => $oldBankList,
                        'new_items' => $newBankList,
                    ];
                }

                $diffData['bank_accounts']['documents_changed'] = true;
                $diffData['bank_accounts']['deleted_document_ids'] =
                    $bankDocumentIdsToDelete;
            }

            /*
        |--------------------------------------------------------------------------
        | 8. PROSES DIRECT UPDATE ADMIN
        |--------------------------------------------------------------------------
        */

            $updateRequest = null;
            $formNumber = null;

            if ($isAdmin) {
                $vendor->update($vendorData);

                $vendor->vendorSubcategories()->delete();

                $vendor->vendorSubcategories()->createMany(
                    $validated['vendor_subcategories']
                );

                $firstSubcategory = collect(
                    $validated['vendor_subcategories']
                )->first();

                $vendor->update([
                    'kategori_id' => $firstSubcategory['category_id'],
                    'kategori_other' => $firstSubcategory['category_other'] ?? null,
                ]);

                $vendor->bankAccounts()
                    ->get()
                    ->each(function ($bankAccount) use ($submittedBankIds) {
                        if (!$submittedBankIds->contains((int) $bankAccount->id)) {
                            $bankAccount->delete();
                        }
                    });

                foreach ($validated['bank_accounts'] as $index => $bank) {
                    $bankData = [
                        'bank_name' => $bank['bank_name'],
                        'account_number' => $bank['account_number'],
                        'account_name' => $bank['account_name'],
                        'swift_code' => $bank['swift_code'] ?? null,
                        'is_primary' => false,
                    ];

                    if (!empty($bank['id'])) {
                        $bankAccount = $vendor->bankAccounts()
                            ->where('id', $bank['id'])
                            ->firstOrFail();

                        $bankAccount->update($bankData);
                    } else {
                        $bankAccount = $vendor->bankAccounts()
                            ->create($bankData);
                    }

                    $bankDocuments = $request->file(
                        "bank_accounts.{$index}.documents",
                        []
                    );

                    foreach ($bankDocuments as $file) {
                        $this->saveDocument(
                            $vendor,
                            $file,
                            'REKENING',
                            (int) $bankAccount->id,
                            $request
                        );
                    }
                }

                $vendor->withholdingTaxes()->sync($newTaxIds);
            } else {

                /*
            |--------------------------------------------------------------------------
            | 9. PENGAJUAN UPDATE REQUESTER
            |--------------------------------------------------------------------------
            */

                // Request approval hanya dibuat jika ada perubahan
                // rekening bank, Accounting, atau Tax.
                if (!empty($diffData)) {

                    $formNumber = $this->createRequestNumber('UPDATE');

                    $firstSubcategory = collect($validated['vendor_subcategories'])->first();
                    $categoryId = $firstSubcategory['category_id'] ?? $vendor->kategori_id;

                    $category = $categoryId
                        ? DB::table('vendor_categories')->find($categoryId)
                        : null;

                    $catCode = $category->cat_code ?? null;

                    if (!$catCode) {
                        throw new \RuntimeException(
                            'Kategori vendor tidak ditemukan untuk menentukan approval.'
                        );
                    }

                    $actedById = $user->id;
                    $actedByName = $user->name;
                    $actedByNik = $user->nik;
                    $actedByEmail = $user->email;

                    if (blank($actedByNik)) {
                        throw new \RuntimeException(
                            'NIK Requester tidak ditemukan.'
                        );
                    }
                    $actedByEmail = $user?->email ?? null;

                    /*
                |--------------------------------------------------------------------------
                | TENTUKAN TAHAP APPROVAL UPDATE VENDOR
                |--------------------------------------------------------------------------
                */

                    $requiredStages = [
                        'ASISTEN_KADIV',
                        'KADIV',
                    ];

                    $accountingFields = [
                        'recon_account_id',
                        'recon_account_other',
                    ];

                    $taxFields = [
                        'withholding_tax_ids',
                    ];

                    $hasBankChanges = isset($diffData['bank_accounts']);

                    $hasAccountingChanges = collect($accountingFields)->contains(
                        fn($field) => isset($diffData[$field])
                    );

                    $hasTaxChanges = collect($taxFields)->contains(
                        fn($field) => isset($diffData[$field])
                    );

                    if ($hasAccountingChanges) {
                        $requiredStages[] = 'ACCOUNTING';
                    }

                    if ($hasTaxChanges) {
                        $requiredStages[] = 'TAX';
                    }

                    // SAP hanya diperlukan jika ada perubahan selain dokumen umum.
                    $hasChangesBeyondGeneralDocuments = count(
                        array_diff(
                            array_keys($diffData),
                            ['general_documents']
                        )
                    ) > 0;

                    if ($hasChangesBeyondGeneralDocuments) {
                        $requiredStages[] = 'SAP';
                    }

                    // DEBUG: periksa perubahan dan tahapan yang terbentuk.
                    \Illuminate\Support\Facades\Log::info('UPDATE VENDOR APPROVAL FLOW', [
                        'vendor_id' => $vendor->id,
                        'diff_fields' => array_keys($diffData),
                        'has_accounting_changes' => $hasAccountingChanges,
                        'has_tax_changes' => $hasTaxChanges,
                        'required_stages' => $requiredStages,
                    ]);

                    /*
|--------------------------------------------------------------------------
| AMBIL MASTER APPROVAL LAYER SESUAI PRIORITY
|--------------------------------------------------------------------------
*/

                    $layers = DB::table('master_approval_layer')
                        ->where('cat_code', $catCode)
                        ->where('type', 'Approval')
                        ->orderBy('priority', 'asc')
                        ->get();

                    $filteredLayers = $layers
                        ->filter(function ($layer) use ($requiredStages) {
                            return in_array(
                                strtoupper($layer->stage),
                                $requiredStages,
                                true
                            );
                        })
                        ->values();

                    $availableStages = $filteredLayers
                        ->map(fn($layer) => strtoupper($layer->stage))
                        ->all();

                    $missingStages = array_diff(
                        $requiredStages,
                        $availableStages
                    );

                    if (!empty($missingStages)) {
                        throw new \RuntimeException(
                            'Konfigurasi master approval belum lengkap: ' .
                                implode(', ', $missingStages)
                        );
                    }

                    if ($filteredLayers->isEmpty()) {
                        throw new \RuntimeException(
                            'Master approval tidak ditemukan untuk kategori vendor ini.'
                        );
                    }

                    /*
|--------------------------------------------------------------------------
| TENTUKAN TAHAP DAN STATUS AWAL SECARA DINAMIS
|--------------------------------------------------------------------------
*/

                    $firstLayer = $filteredLayers->first();
                    $firstStage = strtoupper($firstLayer->stage);
                    $initialStatus = 'PENDING_L1';

                    /*
|--------------------------------------------------------------------------
| BUAT REQUEST UPDATE
|--------------------------------------------------------------------------
*/

                    $updateRequest = VendorRequest::create([
                        'vendor_id' => $vendor->id,
                        'request_type' => 'UPDATE',
                        'cat_code' => $catCode,
                        'form_number' => $formNumber,
                        'requested_by_nik' => $actedByNik,
                        'requested_by_email' => $actedByEmail,
                        'status' => $initialStatus,
                        'current_stage' => $firstStage,
                        'submitted_at' => now(),
                    ]);

                    /*
                    |--------------------------------------------------------------------------
                    | SIMPAN DETAIL PENGAJUAN
                    |--------------------------------------------------------------------------
                    */

                    $detail = \App\Models\VendorRequestDetail::create([
                        'vendor_request_id' => $updateRequest->id,
                        'old_data' => $oldSnapshot,
                        'new_data' => $newPayload,
                        'diff_data' => $diffData,
                        'changed_by_nik' => $actedByNik,
                        'changed_by_email' => $actedByEmail,
                    ]);

                    /*
                    |--------------------------------------------------------------------------
                    | BUAT REKENING STAGING UNTUK UPDATE VENDOR
                    |--------------------------------------------------------------------------
                    */

                    $stagedBankAccounts = [];

                    if ($hasBankChanges) {

                        foreach ($validated['bank_accounts'] as $index => $bank) {
                            $sourceBankId = !empty($bank['id'])
                                ? (int) $bank['id']
                                : null;

                            $stagedBank = \App\Models\VendorBankAccount::create([
                                'vendor_id' => null,
                                'vendor_request_id' => $updateRequest->id,
                                'source_bank_account_id' => $sourceBankId,
                                'bank_name' => $bank['bank_name'],
                                'account_number' => $bank['account_number'],
                                'account_name' => $bank['account_name'],
                                'swift_code' => $bank['swift_code'] ?? null,
                                'is_primary' => false,
                            ]);

                            $bankDocuments = $request->file(
                                "bank_accounts.{$index}.documents",
                                []
                            );

                            if (!is_array($bankDocuments)) {
                                $bankDocuments = $bankDocuments
                                    ? [$bankDocuments]
                                    : [];
                            }

                            foreach ($bankDocuments as $file) {
                                $this->saveDocument(
                                    null,
                                    $file,
                                    'REKENING',
                                    (int) $stagedBank->id,
                                    $request,
                                    $updateRequest
                                );
                            }
                        }
                    }

                    /*
                |--------------------------------------------------------------------------
                | RIWAYAT PENGAJUAN REQUESTER
                |--------------------------------------------------------------------------
                */

                    $updateRequest->approvalHistories()->create([
                        'approval_stage' => 'REQUESTER',
                        'acted_by' => $actedById,
                        'acted_by_name' => $actedByName,
                        'acted_by_nik' => $actedByNik,
                        'acted_by_email' => $actedByEmail,
                        'status' => 'Submitted',
                        'notes' => 'Pengajuan perubahan data vendor dikirim oleh Requester.',
                        'acted_at' => now(),
                        'signature_token' => bin2hex(random_bytes(32)),
                    ]);

                    /*
                    |--------------------------------------------------------------------------
                    | BUAT FORM APPROVAL SESUAI URUTAN MASTER APPROVAL
                    |--------------------------------------------------------------------------
                    */

                    $seqPriority = 1;

                    foreach ($filteredLayers as $layer) {
                        \App\Models\FormApproval::create([
                            'vendor_request_id' => $updateRequest->id,
                            'stage' => strtoupper($layer->stage),
                            'priority' => $seqPriority,
                            'nik' => $layer->nik,
                            'email' => $layer->email,
                            'status' => $seqPriority === 1
                                ? 'IN_PROGRESS'
                                : 'WAITING',
                        ]);

                        $seqPriority++;
                    }
                }
            }

            /*
            |--------------------------------------------------------------------------
            | SIMPAN DOKUMEN UMUM LANGSUNG KE VENDOR
            |--------------------------------------------------------------------------
            */

            if ($isAdmin) {
                // Admin tetap menyimpan dokumen langsung ke master vendor.
                $this->saveGeneralDocuments(
                    $vendor,
                    $request
                );
            } elseif ($updateRequest) {
                // Dokumen Requester disimpan sebagai dokumen staging.
                $this->saveGeneralDocuments(
                    null,
                    $request,
                    $updateRequest
                );
            }

            /*
        |--------------------------------------------------------------------------
        | 14. RESPONSE
        |--------------------------------------------------------------------------
        */

            $updatedVendor = $vendor->fresh()->load([
                'kategori',
                'vendorSubcategories.category',
                'paymentTerm',
                'bankAccounts.documents',
                'documents',
                'creator',
                'accountGroup',
                'reconAccount',
                'withholdingTaxes',
            ]);

            DB::commit();

            /*
|--------------------------------------------------------------------------
| KIRIM EMAIL SETELAH TRANSAKSI BERHASIL
|--------------------------------------------------------------------------
*/

            if (!$isAdmin) {
                try {
                    $emailNotification = app(
                        \App\Services\VendorEmailNotificationService::class
                    );

                    // KONDISI 1: UPDATE MEMBUTUHKAN APPROVAL
                    if ($updateRequest) {
                        $updateRequest->refresh();

                        // Email pemberitahuan pengajuan ke Requester.
                        $emailNotification->notifySubmissionSuccessful(
                            $updateRequest,
                            $user->email
                        );

                        // Email permintaan approval ke Asisten Kadiv.
                        $emailNotification->notifyCurrentApprover(
                            $updateRequest,
                            '[VMS] - Update Vendor Approval Request',
                            'Terdapat pengajuan perubahan data vendor yang memerlukan persetujuan Anda.',
                            $user->email
                        );
                    }
                } catch (\Throwable $emailError) {
                    \Illuminate\Support\Facades\Log::error(
                        'Gagal mengirim email setelah Update Vendor.',
                        [
                            'vendor_id' => $vendor->id,
                            'request_id' => $updateRequest?->id,
                            'error' => $emailError->getMessage(),
                        ]
                    );
                }
            }

            return response()->json([
                'message' => $isAdmin
                    ? 'Data vendor berhasil diperbarui secara langsung oleh Administrator.'
                    : (
                        $updateRequest
                        ? 'Pengajuan Update Vendor berhasil dikirim dan menunggu persetujuan.'
                        : 'Tidak ada perubahan data vendor yang diajukan.'
                    ),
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


    /*
    |--------------------------------------------------------------------------
    | TOGGLE STATUS (ACTIVE / NONACTIVE) - ADMIN ONLY
    |--------------------------------------------------------------------------
    */

    public function toggleStatus(Request $request, $id)
    {
        $user = $request->user();
        if (!$user || !$user->isAdmin()) {
            return response()->json([
                'message' => 'Hanya Administrator yang berhak mengubah status aktif/nonaktif vendor.',
            ], 403);
        }

        $vendor = Vendor::findOrFail($id);

        if ($request->has('is_active')) {
            $vendor->is_active = $request->boolean('is_active');
        } else {
            $vendor->is_active = !$vendor->is_active;
        }

        $vendor->save();

        $statusText = $vendor->is_active ? 'diaktifkan' : 'dinonaktifkan';

        return response()->json([
            'message' => "Vendor {$vendor->nama_perusahaan} berhasil {$statusText}.",
            'data' => $vendor->fresh(),
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | DELETE VENDOR (DISABLED)
    |--------------------------------------------------------------------------
    */

    public function destroy($id)
    {
        return response()->json([
            'message' => 'Vendor tidak dapat dihapus. Status vendor dapat diubah menjadi Aktif atau Nonaktif hanya oleh Administrator.',
        ], 403);
    }
}
