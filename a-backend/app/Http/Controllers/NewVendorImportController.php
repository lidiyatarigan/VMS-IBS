<?php

namespace App\Http\Controllers;

use App\Models\VendorBankAccount;
use App\Models\VendorRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Throwable;

class NewVendorImportController extends Controller
{
    /**
     * Import pengajuan New Vendor dari Excel.
     *
     * Sheet wajib:
     * - Vendors
     * - BankAccounts
     *
     * Vendor Code tetap NULL sampai tahap SAP.
     */
    public function import(Request $request)
    {
        $request->validate([
            'file' => [
                'required',
                'file',
                'mimes:xlsx,xls,csv',
                'max:10240',
            ],
        ]);

        $user = $request->user();

        if (!$user || blank($user->nik)) {
            return response()->json([
                'message' => 'NIK pengguna tidak ditemukan. Import tidak dapat dilakukan.',
            ], 422);
        }

        try {
            $spreadsheet = IOFactory::load(
                $request->file('file')->getRealPath()
            );

            $vendorSheet = $spreadsheet->getSheetByName('Vendors');
            $bankSheet = $spreadsheet->getSheetByName('BankAccounts');

            if (!$vendorSheet || !$bankSheet) {
                return response()->json([
                    'message' => 'Excel wajib memiliki sheet Vendors dan BankAccounts.',
                ], 422);
            }

            $vendorRows = $this->readSheet($vendorSheet);
            $bankRows = $this->readSheet($bankSheet);

            if (empty($vendorRows)) {
                return response()->json([
                    'message' => 'Sheet Vendors tidak memiliki data.',
                ], 422);
            }

            /*
            |--------------------------------------------------------------------------
            | 1. VALIDASI HEADER
            |--------------------------------------------------------------------------
            */

            $requiredVendorHeaders = [
                'vendor_ref',
                'nama_perusahaan',
                'address',
                'city',
                'email',
                'npwp',
                'payment_term_code',
                'order_currency',
                'subcategory',
            ];

            $requiredBankHeaders = [
                'bank_name',
                'account_number',
            ];

            $vendorHeaders = $this->readHeaders($vendorSheet);
            $bankHeaders = $this->readHeaders($bankSheet);

            $missingVendorHeaders = array_diff(
                $requiredVendorHeaders,
                $vendorHeaders
            );

            if (!in_array('kategori_code', $vendorHeaders) && !in_array('kategori_id', $vendorHeaders) && !in_array('kategori', $vendorHeaders)) {
                $missingVendorHeaders[] = 'kategori_code';
            }

            $missingBankHeaders = array_diff(
                $requiredBankHeaders,
                $bankHeaders
            );

            // Jika ada lebih dari 1 vendor, sheet BankAccounts wajib menyertakan vendor_ref
            if (!in_array('vendor_ref', $bankHeaders) && count($vendorRows) > 1) {
                $missingBankHeaders[] = 'vendor_ref';
            }

            if (!in_array('account_name', $bankHeaders) && !in_array('beneficiary', $bankHeaders)) {
                $missingBankHeaders[] = 'account_name';
            }

            if ($missingVendorHeaders || $missingBankHeaders) {
                return response()->json([
                    'message' => 'Header Excel belum sesuai template.',
                    'errors' => [
                        'Vendors' => array_values($missingVendorHeaders),
                        'BankAccounts' => array_values($missingBankHeaders),
                    ],
                ], 422);
            }

            /*
            |--------------------------------------------------------------------------
            | 2. VALIDASI DATA VENDOR DAN BANK
            |--------------------------------------------------------------------------
            */

            $errors = [];
            $vendorsByRef = [];

            foreach ($vendorRows as $row) {
                $rowNumber = $row['_row'];
                unset($row['_row']);

                $ref = trim((string) ($row['vendor_ref'] ?? $row['vendor_code'] ?? ''));

                if ($ref === '' && count($vendorsByRef) === 1) {
                    $ref = (string) array_key_first($vendorsByRef);
                }

                if ($ref === '') {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'vendor_ref',
                        'message' => 'vendor_ref wajib diisi.',
                    ];
                    continue;
                }

                if (!preg_match('/^\d{1,6}$/', $ref)) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'vendor_ref',
                        'message' => 'vendor_ref harus berupa angka dengan maksimal 6 digit.',
                    ];

                    continue;
                }

                if (isset($vendorsByRef[$ref])) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'vendor_ref',
                        'message' => "vendor_ref '{$ref}' duplikat.",
                    ];
                    continue;
                }

                $vendorsByRef[$ref] = $row;

                $validator = Validator::make($row, [
                    'nama_perusahaan' => 'required|string|max:255',
                    'search_term' => 'nullable|string|max:255',
                    'address' => 'required|string',
                    'city' => 'required|string|max:100',
                    'postal_code' => 'required|string|max:20',
                    'country' => 'required|string|max:100',
                    'phone' => 'required|string|max:50',
                    'mobile_phone' => 'required|string|max:50',
                    'fax' => 'required|string|max:50',
                    'pic_vendor' => 'required|string|max:255',
                    'email' => [
                        'required',
                        'string',
                        'max:255',
                        function ($attribute, $value, $fail) {
                            if ($value !== '-' && !filter_var($value, FILTER_VALIDATE_EMAIL)) {
                                $fail('Email harus berupa alamat email yang valid atau tanda - jika tidak tersedia.');
                            }
                        },
                    ],
                    'npwp' => 'required|string|max:100',
                    'business_type' => 'nullable|string|max:255',
                    'kategori_other' => 'nullable|string|max:255',
                    'subcategory' => 'required|in:Material,Jasa,Material & Jasa',
                    'payment_term_code' => 'required|string|max:50',
                    'payment_term_other' => 'nullable|string|max:255',
                    'order_currency' => 'required|in:IDR,USD,OTHER',
                    'order_currency_other' => 'nullable|string|max:255',
                ]);

                if ($validator->fails()) {
                    foreach ($validator->errors()->messages() as $field => $messages) {
                        foreach ($messages as $message) {
                            $errors[] = [
                                'sheet' => 'Vendors',
                                'row' => $rowNumber,
                                'field' => $field,
                                'message' => $message,
                            ];
                        }
                    }
                    continue;
                }

                // Resolusi Kategori: bisa berdasarkan kategori_code (VMS_001) atau kategori_id (angka)
                $catIdentifier = $row['kategori_code'] ?? $row['kategori_id'] ?? null;

                if (empty($catIdentifier)) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'kategori_code',
                        'message' => 'Kolom kategori_code (misal VMS_001) wajib diisi.',
                    ];
                    continue;
                }

                $category = DB::table('vendor_categories')
                    ->where('cat_code', strtoupper(trim((string) $catIdentifier)))
                    ->orWhere('id', $catIdentifier)
                    ->first();

                if (!$category) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'kategori_code',
                        'message' => "Kode Kategori '{$catIdentifier}' tidak ditemukan di master database.",
                    ];
                    continue;
                }

                $vendorsByRef[$ref]['kategori_id'] = $category->id;
                $vendorsByRef[$ref]['cat_code'] = $category->cat_code;

                $catDesc = strtolower(trim((string) ($category->category_desc ?? $category->name ?? '')));
                $isCatOther = str_contains($catDesc, 'other') || in_array($category->cat_code ?? '', ['VMS_012', 'VMS_015']);

                if (
                    $isCatOther
                    && blank($row['kategori_other'] ?? null)
                ) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'kategori_other',
                        'message' => 'Kategori Other wajib diisi.',
                    ];
                }

                $paymentTermCode = strtoupper(
                    trim((string) ($row['payment_term_code'] ?? $row['payment_term'] ?? ''))
                );

                if ($paymentTermCode === 'OTHER') {
                    $paymentTerm = DB::table('payment_terms')
                        ->whereNull('code')
                        ->whereRaw('LOWER(name) = ?', ['other'])
                        ->first();
                } else {
                    $paymentTerm = DB::table('payment_terms')
                        ->where('code', $paymentTermCode)
                        ->first();
                }

                if (!$paymentTerm && is_numeric($paymentTermCode)) {
                    $paymentTerm = DB::table('payment_terms')->find((int) $paymentTermCode);
                }

                if (!$paymentTerm && $paymentTermCode !== '') {
                    $paymentTerm = DB::table('payment_terms')
                        ->where('name', 'like', '%' . $paymentTermCode . '%')
                        ->first();
                }

                if (!$paymentTerm) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'row' => $rowNumber,
                        'field' => 'payment_term_code',
                        'message' => "Kode Payment Term '{$paymentTermCode}' tidak ditemukan di master database.",
                    ];
                } else {
                    if (
                        strtolower(trim($paymentTerm->name)) === 'other'
                        && blank($row['payment_term_other'] ?? null)
                    ) {
                        $errors[] = [
                            'sheet' => 'Vendors',
                            'row' => $rowNumber,
                            'field' => 'payment_term_other',
                            'message' => 'Payment Term Other wajib diisi.',
                        ];
                    }

                    // Simpan ID database hasil pencarian berdasarkan kode Excel.
                    $vendorsByRef[$ref]['payment_term_id'] = $paymentTerm->id;
                }
            }

            $bankRowsByRef = [];

            foreach ($bankRows as $row) {
                $rowNumber = $row['_row'];
                unset($row['_row']);

                $ref = trim((string) ($row['vendor_ref'] ?? $row['vendor_code'] ?? ''));

                if ($ref === '' && count($vendorsByRef) === 1) {
                    $ref = (string) array_key_first($vendorsByRef);
                }

                if ($ref === '') {
                    $errors[] = [
                        'sheet' => 'BankAccounts',
                        'row' => $rowNumber,
                        'field' => 'vendor_ref',
                        'message' => 'vendor_ref wajib diisi.',
                    ];

                    continue;
                }

                if (!preg_match('/^\d{1,6}$/', $ref)) {
                    $errors[] = [
                        'sheet' => 'BankAccounts',
                        'row' => $rowNumber,
                        'field' => 'vendor_ref',
                        'message' => 'vendor_ref harus berupa angka dengan maksimal 6 digit.',
                    ];

                    continue;
                }

                if ($ref === '' || !isset($vendorsByRef[$ref])) {
                    $errors[] = [
                        'sheet' => 'BankAccounts',
                        'row' => $rowNumber,
                        'field' => 'vendor_ref',
                        'message' => 'vendor_ref harus sesuai dengan data di sheet Vendors.',
                    ];
                    continue;
                }

                $bankRowsByRef[$ref][] = $row;

                $validator = Validator::make($row, [
                    'bank_name' => 'required|string|max:255',
                    'account_number' => 'required|string|max:100',
                    'account_name' => 'required|string|max:255',
                ]);

                if ($validator->fails()) {
                    foreach ($validator->errors()->messages() as $field => $messages) {
                        foreach ($messages as $message) {
                            $errors[] = [
                                'sheet' => 'BankAccounts',
                                'row' => $rowNumber,
                                'field' => $field,
                                'message' => $message,
                            ];
                        }
                    }
                }
            }

            foreach ($vendorsByRef as $ref => $row) {
                if (empty($bankRowsByRef[$ref])) {
                    $errors[] = [
                        'sheet' => 'BankAccounts',
                        'vendor_ref' => $ref,
                        'message' => 'Setiap vendor wajib memiliki minimal satu rekening bank.',
                    ];
                }
            }

            /*
            
/*
|--------------------------------------------------------------------------
| CEK NPWP DUPLIKAT
|--------------------------------------------------------------------------
*/

            $npwpRows = [];

            // Normalisasi NPWP agar perbedaan titik, strip, dan spasi tidak lolos.
            $normalizeNpwp = function ($npwp) {
                return strtoupper(
                    preg_replace('/[^A-Z0-9]/i', '', trim((string) $npwp))
                );
            };

            // 1. CEK DUPLIKAT NPWP DI DALAM FILE EXCEL.
            foreach ($vendorsByRef as $ref => $row) {
                $npwp = trim((string) ($row['npwp'] ?? ''));
                $normalizedNpwp = $normalizeNpwp($npwp);

                if ($normalizedNpwp === '') {
                    continue;
                }

                if (isset($npwpRows[$normalizedNpwp])) {
                    $errors[] = [
                        'sheet' => 'Vendors',
                        'field' => 'npwp',
                        'vendor_ref' => $ref,
                        'message' =>
                        "NPWP '{$npwp}' duplikat dengan vendor_ref '{$npwpRows[$normalizedNpwp]}'.",
                    ];
                } else {
                    $npwpRows[$normalizedNpwp] = $ref;
                }
            }

            // 2. AMBIL NPWP YANG SUDAH ADA DI VENDOR MASTER.
            $existingNpwp = [];

            $existingVendors = DB::table('vendors')
                ->select('npwp', 'nama_perusahaan')
                ->whereNotNull('npwp')
                ->where('npwp', '<>', '')
                ->get();

            foreach ($existingVendors as $vendor) {
                $normalizedNpwp = $normalizeNpwp($vendor->npwp);

                if ($normalizedNpwp !== '') {
                    $existingNpwp[$normalizedNpwp] = [
                        'nama' => $vendor->nama_perusahaan,
                        'source' => 'Vendor Master',
                    ];
                }
            }

            // 3. CEK NPWP PADA PENGAJUAN NEW VENDOR YANG MASIH AKTIF.
            // Termasuk Draft hasil import maupun Draft yang dibuat manual.
            $existingRequests = DB::table('vendor_request_details as details')
                ->join(
                    'vendor_requests as requests',
                    'requests.id',
                    '=',
                    'details.vendor_request_id'
                )
                ->where('requests.request_type', 'CREATE')
                ->whereNotIn('requests.status', [
                    'REJECTED',
                    'CANCELLED',
                    'CANCELED',
                ])
                ->select(
                    'requests.id',
                    'requests.status',
                    'requests.form_number',
                    'details.new_data',
                    'details.id as detail_id'
                )
                ->orderByDesc('details.id')
                ->get();

            // Ambil snapshot terbaru untuk setiap pengajuan.
            $latestRequestData = [];

            foreach ($existingRequests as $existingRequest) {
                if (isset($latestRequestData[$existingRequest->id])) {
                    continue;
                }

                $latestRequestData[$existingRequest->id] = $existingRequest;
            }

            foreach ($latestRequestData as $existingRequest) {
                $data = is_array($existingRequest->new_data)
                    ? $existingRequest->new_data
                    : json_decode($existingRequest->new_data ?? '{}', true);

                if (!is_array($data)) {
                    continue;
                }

                $npwp = $data['npwp'] ?? null;
                $normalizedNpwp = $normalizeNpwp($npwp);

                if ($normalizedNpwp === '') {
                    continue;
                }

                if (!isset($existingNpwp[$normalizedNpwp])) {
                    $existingNpwp[$normalizedNpwp] = [
                        'nama' => $data['nama_perusahaan'] ?? 'Pengajuan New Vendor',
                        'source' => 'Pengajuan New Vendor (' .
                            ($existingRequest->form_number ?: 'Draft ID ' . $existingRequest->id) .
                            ')',
                    ];
                }
            }

            // 4. TOLAK IMPORT JIKA NPWP SUDAH ADA DI DATABASE
            // ATAU SUDAH DIGUNAKAN PADA PENGAJUAN NEW VENDOR AKTIF.
            foreach ($vendorsByRef as $ref => $row) {
                $npwp = trim((string) ($row['npwp'] ?? ''));
                $normalizedNpwp = $normalizeNpwp($npwp);

                if (
                    $normalizedNpwp !== '' &&
                    isset($existingNpwp[$normalizedNpwp])
                ) {
                    $existing = $existingNpwp[$normalizedNpwp];

                    $errors[] = [
                        'sheet' => 'Vendors',
                        'field' => 'npwp',
                        'vendor_ref' => $ref,
                        'message' =>
                        "NPWP '{$npwp}' sudah digunakan oleh '{$existing['nama']}' pada {$existing['source']}. Vendor tidak dapat diimpor kembali.",
                    ];
                }
            }

            // Batalkan seluruh import jika ditemukan kesalahan.
            if (!empty($errors)) {
                return response()->json([
                    'message' => 'Import dibatalkan. Ditemukan data vendor duplikat atau tidak valid.',
                    'errors' => $errors,
                ], 422);
            }



            /*
            |--------------------------------------------------------------------------
            | 3. SIMPAN SEMUA DATA DALAM SATU TRANSAKSI
            |--------------------------------------------------------------------------
            |
            | Data New Vendor belum masuk ke tabel vendors.
            | Semua data utama disimpan sebagai snapshot pengajuan.
            |
            */

            $imported = [];

            DB::transaction(function () use (
                $vendorsByRef,
                $bankRowsByRef,
                $user,
                &$imported
            ) {
                foreach ($vendorsByRef as $ref => $row) {

                    /*
        |--------------------------------------------------------------------------
        | A. SIAPKAN DATA SUBKATEGORI
        |--------------------------------------------------------------------------
        */

                    $subcategoryRaw = strtolower(
                        trim((string) ($row['subcategory'] ?? ''))
                    );

                    $subcategories = match ($subcategoryRaw) {
                        'material' => ['Material'],
                        'jasa' => ['Jasa'],
                        'material & jasa' => ['Material', 'Jasa'],
                        default => [],
                    };

                    if (empty($subcategories)) {
                        throw new \RuntimeException(
                            "Subkategori vendor_ref '{$ref}' tidak valid."
                        );
                    }

                    $vendorSubcategories = [];

                    foreach ($subcategories as $subcategory) {
                        $vendorSubcategories[] = [
                            'category_id' => $row['kategori_id'],
                            'subcategory' => $subcategory,
                            'category_other' => $row['kategori_other'] ?? null,
                        ];
                    }

                    /*
        |--------------------------------------------------------------------------
        | B. SIAPKAN DATA REKENING BANK
        |--------------------------------------------------------------------------
        */

                    $bankAccountData = [];

                    foreach ($bankRowsByRef[$ref] as $bank) {
                        $bankAccountData[] = [
                            'bank_name' => $bank['bank_name'],
                            'account_number' => $bank['account_number'],
                            'account_name' => $bank['account_name']
                                ?? $bank['beneficiary']
                                ?? null,
                            'swift_code' => $bank['swift_code'] ?? null,
                        ];
                    }

                    /*
        |--------------------------------------------------------------------------
        | C. SIAPKAN SNAPSHOT DATA VENDOR
        |--------------------------------------------------------------------------
        |
        | Struktur mengikuti VendorController::store().
        | Data ini disimpan di vendor_request_details.new_data.
        |
        */

                    $vendorData = [
                        'nama_perusahaan' => $row['nama_perusahaan'],
                        'search_term' => $row['search_term'] ?? null,
                        'address' => $row['address'],
                        'city' => $row['city'],
                        'postal_code' => $row['postal_code'],
                        'country' => $row['country'] ?? null,

                        'phone' => $row['phone'],
                        'mobile_phone' => $row['mobile_phone'],
                        'fax' => $row['fax'] ?? null,
                        'pic_vendor' => $row['pic_vendor'],
                        'email' => trim((string) $row['email']) === '-'
                            ? '-'
                            : trim((string) $row['email']),

                        'npwp' => $row['npwp'],
                        'business_type' => $row['business_type'] ?? null,

                        'kategori_id' => $row['kategori_id'],
                        'kategori_other' => $row['kategori_other'] ?? null,

                        'company_code_purch_org' =>
                        '1200 / 1300 (All Comp. Code)',

                        'payment_term_id' => $row['payment_term_id'],
                        'payment_term_other' =>
                        $row['payment_term_other'] ?? null,

                        'order_currency' => strtoupper(
                            trim((string) $row['order_currency'])
                        ),
                        'order_currency_other' =>
                        $row['order_currency_other'] ?? null,

                        'vendor_subcategories' => $vendorSubcategories,
                        'bank_accounts' => $bankAccountData,
                    ];

                    /*
        |--------------------------------------------------------------------------
        | D. BUAT VENDOR REQUEST
        |--------------------------------------------------------------------------
        |
        | vendor_id tetap NULL.
        | Belum ada record di tabel vendors.
        |
        */

                    $catCode = $row['cat_code'] ?? null;

                    $vendorRequest = VendorRequest::create([
                        'vendor_id' => null,
                        'request_type' => 'CREATE',
                        'cat_code' => $catCode,
                        'form_number' => null,
                        'requested_by_nik' => $user->nik,
                        'requested_by_email' => $user->email,
                        'status' => 'DRAFT',
                        'current_stage' => 'REQUESTER',
                        'submitted_at' => null,
                    ]);

                    /*
        |--------------------------------------------------------------------------
        | E. SIMPAN SNAPSHOT KE VENDOR REQUEST DETAILS
        |--------------------------------------------------------------------------
        */

                    $vendorRequest->details()->create([
                        'old_data' => null,
                        'new_data' => $vendorData,
                        'diff_data' => null,
                        'changed_by_nik' => $user->nik,
                        'changed_by_email' => $user->email,
                    ]);

                    /*
        |--------------------------------------------------------------------------
        | H. SIMPAN REKENING BANK SEBAGAI STAGING
        |--------------------------------------------------------------------------
        |
        | vendor_id = NULL
        | vendor_request_id = ID pengajuan
        |
        */

                    foreach ($bankAccountData as $bank) {
                        VendorBankAccount::create([
                            'vendor_id' => null,
                            'vendor_request_id' => $vendorRequest->id,
                            'bank_name' => $bank['bank_name'],
                            'account_number' => $bank['account_number'],
                            'account_name' => $bank['account_name'],
                            'swift_code' => $bank['swift_code'],
                        ]);
                    }

                    /*
        |--------------------------------------------------------------------------
        | I. DATA RESPONSE
        |--------------------------------------------------------------------------
        */

                    $imported[] = [
                        'vendor_ref' => $ref,
                        'request_id' => $vendorRequest->id,
                        'vendor_id' => null,
                        'nama_perusahaan' => $row['nama_perusahaan'],
                        'form_number' => $vendorRequest->form_number,
                        'vendor_code' => null,
                        'status' => $vendorRequest->status,
                        'current_stage' => $vendorRequest->current_stage,
                    ];
                }
            });

            return response()->json([
                'message' => 'Import New Vendor berhasil. Seluruh data berhasil disimpan sebagai draft Requester.',
                'total_imported' => count($imported),
                'data' => $imported,
            ], 201);
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Import New Vendor gagal.',
                'error' => config('app.debug')
                    ? $e->getMessage()
                    : 'Terjadi kesalahan saat membaca atau menyimpan file.',
            ], 500);
        }
    }


    /**
     * Menormalkan nama header Excel.
     *
     * beneficiary dan account_name dianggap sebagai kolom yang sama.
     */
    private function normalizeHeader($value): string
    {
        // Hilangkan BOM jika ada, lalu normalkan spasi dan huruf.
        $header = preg_replace('/^\xEF\xBB\xBF/', '', (string) $value);
        $header = strtolower(trim($header));
        $header = preg_replace('/[\s\-\.]+/', '_', $header);

        // Alias header Excel ke nama kolom yang digunakan backend.
        $aliases = [
            // Vendor identifier
            'vendor_code' => 'vendor_ref',
            'kode_vendor' => 'vendor_ref',
            'no_vendor' => 'vendor_ref',
            'nomor_vendor' => 'vendor_ref',
            'ref' => 'vendor_ref',
            'no_ref' => 'vendor_ref',
            'ref_no' => 'vendor_ref',
            'vendor_id' => 'vendor_ref',
            'id_vendor' => 'vendor_ref',
            'no' => 'vendor_ref',

            // Payment term
            'payment_term' => 'payment_term_code',
            'payment_term_id' => 'payment_term_code',
            'kode_payment_term' => 'payment_term_code',
            'due_date_payment' => 'payment_term_code',
            'due_date' => 'payment_term_code',
            'termin_pembayaran' => 'payment_term_code',
            'term_of_payment' => 'payment_term_code',
            'top' => 'payment_term_code',

            // Bank Accounts
            'beneficiary' => 'account_name',
            'account_holder' => 'account_name',
            'nama_pemilik_rekening' => 'account_name',
            'nama_rekening' => 'account_name',
            'pemilik_rekening' => 'account_name',
            'nama_akun' => 'account_name',
            'nama_bank' => 'bank_name',
            'bank' => 'bank_name',
            'nomor_rekening' => 'account_number',
            'no_rekening' => 'account_number',
            'no_rek' => 'account_number',
            'rek' => 'account_number',
            'rekening' => 'account_number',

            // Kategori
            'kode_kategori' => 'kategori_code',
            'cat_code' => 'kategori_code',
            'category_code' => 'kategori_code',
            'kategori' => 'kategori_code',
            'category' => 'kategori_code',
            'kategori_id' => 'kategori_code',

            // Order Currency
            'currency' => 'order_currency',
            'mata_uang' => 'order_currency',

            // Profil & Alamat
            'nama_pt' => 'nama_perusahaan',
            'perusahaan' => 'nama_perusahaan',
            'company_name' => 'nama_perusahaan',
            'alamat' => 'address',
            'kota' => 'city',
            'kode_pos' => 'postal_code',
            'zip_code' => 'postal_code',
            'negara' => 'country',
            'telepon' => 'phone',
            'no_telepon' => 'phone',
            'no_telp' => 'phone',
            'telp' => 'phone',
            'no_hp' => 'mobile_phone',
            'handphone' => 'mobile_phone',
            'hp' => 'mobile_phone',
            'pic' => 'pic_vendor',
            'kontak_pic' => 'pic_vendor',
        ];

        return $aliases[$header] ?? $header;
    }

    /**
     * Membaca header sheet dan menormalkan namanya.
     */
    private function readHeaders($sheet): array
    {
        $rows = $sheet->toArray(null, true, true, true);
        $headers = [];

        foreach (($rows[1] ?? []) as $value) {
            $header = $this->normalizeHeader($value);

            if ($header !== '') {
                $headers[] = $header;
            }
        }

        return $headers;
    }

    /**
     * Mengubah isi sheet menjadi associative array berdasarkan header.
     */
    private function readSheet($sheet): array
    {
        $rows = $sheet->toArray(null, true, true, true);
        $headerRow = array_shift($rows);

        $headers = [];

        foreach ($headerRow ?? [] as $column => $value) {
            $header = $this->normalizeHeader($value);

            if ($header !== '') {
                $headers[$column] = $header;
            }
        }

        $result = [];

        foreach ($rows as $index => $row) {
            $mapped = [];
            $hasData = false;

            foreach ($headers as $column => $header) {
                $value = $row[$column] ?? null;

                if (is_string($value)) {
                    $value = trim($value);
                }

                if ($value === '') {
                    $value = null;
                }

                $mapped[$header] = $value;

                if ($value !== null) {
                    $hasData = true;
                }
            }

            if ($hasData) {
                $mapped['_row'] = $index + 1;
                $result[] = $mapped;
            }
        }

        return $result;
    }


    /**
     * Membuat nomor pengajuan mengikuti VendorController.
     * Format: HRIS-VMS-N-YYYYMMDDXXX
     */
    private function createRequestNumber(string $requestType): string
    {
        $year = (int) date('Y');
        $formType = 'VMS';

        $status = match (strtoupper($requestType)) {
            'CREATE', 'NEW' => 'NEW',
            'UPDATE' => 'UPDATE',
            default => 'NEW',
        };

        $prefix = $status === 'NEW' ? 'N' : 'U';

        DB::table('request_sequences')->insertOrIgnore([
            'year' => $year,
            'form_type' => $formType,
            'status' => $status,
            'last_number' => 0,
        ]);

        $sequence = DB::table('request_sequences')
            ->where('year', $year)
            ->where('form_type', $formType)
            ->where('status', $status)
            ->lockForUpdate()
            ->first();

        $reqnum = $sequence ? ((int) $sequence->last_number + 1) : 1;

        do {
            $candidate = sprintf(
                'VMS-%s-%s%03d',
                $prefix,
                now()->format('Ymd'),
                $reqnum
            );
            $exists = DB::table('vendor_requests')
                ->where('form_number', $candidate)
                ->exists();
            if ($exists) {
                $reqnum++;
            }
        } while ($exists);

        DB::table('request_sequences')
            ->where('year', $year)
            ->where('form_type', $formType)
            ->where('status', $status)
            ->update([
                'last_number' => $reqnum,
                'updated_at' => now(),
            ]);

        return $candidate;
    }
}
