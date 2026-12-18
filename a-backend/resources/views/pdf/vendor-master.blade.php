<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <title>Master Data Vendor Requester</title>

    <style>
        @page {
            size: A4 portrait;
            margin: 18px 19px 17px;
        }

        * {
            box-sizing: border-box;
        }

        body {
            font-family: DejaVu Sans, sans-serif;
            color: #20252b;
            font-size: 7px;
            margin: 0;
        }

        table {
            border-collapse: collapse;
        }

        .topbar {
            width: 100%;
            height: 31px;
            border-collapse: collapse;
            margin-bottom: 14px;
        }

        .logo-cell {
            width: 43px;
            border: 1px solid #d3d9e0;
            text-align: center;
            vertical-align: middle;
        }

        .logo {
            max-width: 38px;
            max-height: 28px;
            object-fit: contain;
        }

        .company-cell {
            background: #17385f;
            color: #fff;
            font-size: 12px;
            font-weight: bold;
            padding: 7px 10px;
            vertical-align: middle;
        }

        .doc-title {
            width: 33%;
            background: #17385f;
            color: #fff;
            font-size: 10px;
            font-weight: bold;
            padding: 6px 8px;
            vertical-align: middle;
        }

        .intro {
            font-size: 6px;
            font-style: italic;
            line-height: 1.35;
            padding: 3px 6px;
            color: #555;
        }

        .action-table {
            width: 100%;
            margin: 3px 0 5px;
            font-size: 6px;
        }

        .action-table td {
            padding: 2px 3px;
            border-bottom: 1px solid #b5c2ce;
        }

        .vendor-code {
            border-bottom: 1px solid #777;
            min-width: 150px;
            display: inline-block;
            min-height: 5px;
            padding: 2px 5px 1px;
            vertical-align: middle;
            line-height: 1.4;
            position: relative;
            top: 0;
        }

        .vendor-code-label {
            display: inline-block;
            vertical-align: middle;
            padding: 2px 0;
            font-weight: bold;
        }

        .section {
            background: #17385f;
            color: #fff;
            font-weight: bold;
            font-size: 7px;
            padding: 3px 5px;
            margin-top: 4px;
        }

        .general {
            width: 100%;
            table-layout: fixed;
        }

        .general td {
            padding: 3px 5px;
            border-bottom: 1px solid #cbd1d7;
            vertical-align: middle;
            line-height: 1.3;
        }

        .num {
            width: 17px;
            text-align: center;
            color: #4d5965;
        }

        .label {
            width: 92px;
            font-weight: bold;
        }

        .value {
            border-bottom: 1px solid #d7dce1;
            overflow-wrap: anywhere;
        }

        .general .field-num {
            width: 17px;
        }

        .general .field-label {
            width: 92px;
            font-weight: bold;
        }

        .general .field-value {
            width: auto;
            overflow-wrap: anywhere;
        }

        .required {
            float: right;
            color: #4b5968;
            font-size: 6px;
        }

        .account-grid {
            width: 100%;
            table-layout: fixed;
        }

        .account-grid td {
            border-bottom: 1px solid #d7dce1;
            padding: 3px 4px;
            vertical-align: top;
        }

        .subhead {
            font-weight: bold;
            padding: 3px 4px;
            background: #f1f4f7;
            border-bottom: 1px solid #b6c3cf;
        }

        .small {
            font-size: 5.7px;
            line-height: 1.35;
        }

        .tax-title {
            font-weight: bold;
            margin: 1px 0 3px;
        }

        .tax-table {
            width: 100%;
            table-layout: fixed;
            font-size: 5.3px;
        }

        .tax-table td {
            border: 0;
            padding: 1px 2px;
            vertical-align: top;
        }

        .check {
            font-size: 7px;
            font-weight: bold;
        }

        .company-data {
            width: 100%;
            table-layout: fixed;
        }

        .company-data td {
            padding: 3px 4px;
            border-bottom: 1px solid #cbd1d7;
        }

        .bank-table {
            width: 100%;
            table-layout: fixed;
            margin: 5px 0 7px;
            font-size: 6px;
        }

        .bank-table th {
            background: #17385f;
            color: #fff;
            font-weight: bold;
            padding: 4px 2px;
            border: 1px solid #aab6c2;
        }

        .bank-table td {
            border: 1px solid #aab6c2;
            height: 15px;
            padding: 3px;
            text-align: center;
            overflow-wrap: anywhere;
        }

        .approval-table {
            width: 100%;
            table-layout: fixed;
            margin-top: 5px;
        }

        .approval-table th {
            border: 1px solid #687887;
            font-size: 6px;
            text-align: center;
            height: 27px;
            padding: 3px 2px;
            vertical-align: middle;
        }

        .approval-table td {
            border: 1px solid #687887;
            height: 90px;
            padding: 2px;
            vertical-align: top;
        }

        .sign {
            height: 68px;
            text-align: center;
            vertical-align: middle;
            padding-top: 2px;
        }

        .sign img.qr-image {
            display: block;
            width: 64px;
            height: 64px;
            margin: 0 auto;
            object-fit: contain;
        }

        .sign-label {
            font-size: 5px;
            color: #7b8792;
            font-style: italic;
        }

        .person {
            border-top: 1px solid #c7cfd6;
            padding: 2px;
            font-size: 5.5px;
            line-height: 1.3;
            overflow-wrap: anywhere;
        }

        .footer {
            font-size: 5px;
            color: #7d8791;
            text-align: right;
            margin-top: 4px;
        }

        .qr-logo-wrapper {
            width: 64px;
            height: 64px;
            margin: 0 auto;
            text-align: center;
        }

        .qr-image {
            display: block;
            width: 52px;
            height: 52px;
            margin: 0 auto;
            object-fit: contain;
        }

        .qr-center-logo {
            position: absolute;
            width: 70px;
            height: 70px;
            left: 18px;
            top: 18px;
            padding: 1px;
            background-color: #ffffff;
        }

        .change-tag {
            display: inline-block;
            margin-left: 4px;
            padding: 2px 4px;
            border-radius: 2px;
            font-size: 5px;
            font-weight: bold;
            vertical-align: middle;
            white-space: nowrap;
        }

        .change-added {
            color: #176b3a;
            background: #e1f3e7;
        }

        .change-updated {
            color: #856404;
            background: #fff3cd;
        }

        .change-removed {
            color: #a52a2a;
            background: #fbe5e5;
        }

        .change-deleted {
            color: #a52a2a;
            background: #fbe5e5;
        }
    </style>
</head>

<body>

    @php
    // LOGO PDF
    $logoSrc = $logoDataUri ?? null;

    // JENIS REQUEST
    $isCreate = $isCreate ?? (
    strtoupper($vendorRequest->request_type ?? '') === 'CREATE'
    );

    $isUpdate = $isUpdate ?? (
    strtoupper($vendorRequest->request_type ?? '') === 'UPDATE'
    );

    // DATA BANK DAN TAX
    $bankAccounts = collect($bankAccounts ?? []);
    $selectedTaxes = $selectedTaxes ?? ($vendor->withholdingTaxes ?? collect());
    $selectedTaxes = collect($selectedTaxes);

    // MARKER PERUBAHAN HANYA UNTUK UPDATE VENDOR
    $changeMarkers = $isUpdate ? ($changeMarkers ?? []) : [];

    // RENDER SATU MARKER
    $renderChangeTag = function ($field) use ($changeMarkers) {
    $status = strtoupper($changeMarkers[$field] ?? '');

    if (!in_array($status, ['ADDED', 'UPDATED', 'REMOVED', 'DELETED'], true)) {
    return '';
    }

    $class = match ($status) {
    'ADDED' => 'change-added',
    'UPDATED' => 'change-updated',
    'REMOVED' => 'change-removed',
    'DELETED' => 'change-deleted',
    default => '',
    };

    return '<span class="change-tag ' . $class . '">' .
        htmlspecialchars($status, ENT_QUOTES, 'UTF-8') .
        '</span>';
    };

    // RENDER MARKER DARI BEBERAPA FIELD.
    // Digunakan untuk field yang memiliki pilihan Other.
    $renderAnyChangeTag = function (array $fields) use ($renderChangeTag) {
    foreach ($fields as $field) {
    $tag = $renderChangeTag($field);

    if ($tag !== '') {
    return $tag;
    }
    }

    return '';
    };

    // URUTAN TAHAP APPROVAL
    $allApprovalStages = [
    'REQUESTER',
    'ASISTEN_KADIV',
    'KADIV_REQUESTER',
    'KADIV_ACCOUNTING',
    'KADIV_TAX',
    'SAP',
    ];

    $stageMap = [
    'REQUESTER' => 'Requested by,<br>Requester',
    'ASISTEN_KADIV' => 'Verified by,<br>Asisten Kadiv',
    'KADIV_REQUESTER' => 'Approved by,<br>Kadiv Requester',
    'KADIV_ACCOUNTING' => 'Approved by,<br>Accounting',
    'KADIV_TAX' => 'Approved by,<br>Tax',
    'SAP' => 'Accepted by,<br>SAP',
    ];

    // KELOMPOKKAN RIWAYAT APPROVAL BERDASARKAN TAHAP
    $approvalByStage = collect($approvals ?? [])
    ->groupBy(function ($approval) {
    $stage = strtoupper($approval->approval_stage ?? '');

    if ($stage === 'REQUESTER') {
    return 'REQUESTER';
    }

    if (in_array($stage, ['ASISTEN_KADIV', 'PROCUREMENT'], true)) {
    return 'ASISTEN_KADIV';
    }

    if ($stage === 'KADIV') {
    return 'KADIV_REQUESTER';
    }

    if ($stage === 'ACCOUNTING') {
    return 'KADIV_ACCOUNTING';
    }

    if ($stage === 'TAX') {
    return 'KADIV_TAX';
    }

    if ($stage === 'SAP') {
    return 'SAP';
    }

    return null;
    })
    ->filter(function ($items, $key) {
    return $key !== null;
    })
    ->map(function ($items) {
    return $items->sortByDesc('acted_at')->first();
    });

    // NEW VENDOR MENAMPILKAN SELURUH KOLOM APPROVAL.
    // UPDATE VENDOR MENAMPILKAN TAHAP YANG MEMILIKI RECORD APPROVAL.
    if ($isCreate) {
    $approvalStages = $allApprovalStages;
    } else {
    $approvalStages = collect($allApprovalStages)
    ->filter(function ($stage) use ($approvalByStage) {
    return $approvalByStage->has($stage);
    })
    ->values()
    ->all();
    }

    // STATUS PDF
    $isFinalPdf = strtoupper($vendorRequest->status ?? '') === 'COMPLETED';

    // DATA KATEGORI
    $kategori = $vendor->kategori ?? $vendor->category ?? null;

    $kategoriName = $kategori->category_desc
    ?? $kategori->name
    ?? null;

    if (strtolower(trim($kategoriName ?? '')) === 'other') {
    $kategoriName = $vendor->kategori_other ?: 'Other';
    }

    // DATA SUBKATEGORI
    $subcategoryNames = collect($subcategories ?? [])
    ->map(function ($item) {
    return is_array($item)
    ? ($item['subcategory'] ?? '')
    : (is_object($item)
    ? ($item->subcategory ?? '')
    : $item);
    })
    ->filter()
    ->unique()
    ->values();

    // DATA CURRENCY
    $orderCurrency = strtoupper(trim($vendor->order_currency ?? 'IDR'));
    $orderCurrencyOther = $vendor->order_currency_other ?? null;

    // DATA BANK
    $bankCount = $bankAccounts->count();
    @endphp


    <table class="topbar">
        <tr>
            <td class="logo-cell">
                @if($logoSrc)
                <img class="logo" src="{{ $logoSrc }}" alt="IBS">
                @else
                <span style="color:#bd2340;font-weight:bold;font-size:8px;">IBS</span>
                @endif
            </td>

            <td class="company-cell">
                PT. Infrastruktur Bisnis Sejahtera
            </td>
        </tr>
    </table>


    <table style="width:100%; table-layout:fixed;">
        <tr>
            <td class="doc-title">
                Master Data Vendor Request
            </td>

            <td class="intro">
                Diisi dengan informasi vendor yang lengkap agar vendor master data dapat digunakan untuk kebutuhan analisa atau lainnya.<br>
                [R] Isi tanda silang pada kolom yang sesuai untuk data yang diperlukan.
            </td>
        </tr>
    </table>


    <table class="action-table">
        <tr>
            <td style="width:24%;">
                @if($isCreate) ☒ @else ☐ @endif New
            </td>

            <td style="width:34%;">
                @if($isUpdate) ☒ @else ☐ @endif Change (*Vendor Code is required)
            </td>

            <td style="width:23%;">
                ☐ Delete/In Active (*Vendor Code is required)
            </td>

            <td style="width:19%;">
                ☐ Block (*Vendor Code is required)
            </td>
        </tr>

        <tr>
            <td colspan="4">
                <span class="vendor-code-label">Request Number:</span>
                <span class="vendor-code">
                    {{ $vendorRequest->form_number ?? '-' }}
                </span>
            </td>
        </tr>

        @if($isUpdate)
        <tr>
            <td colspan="4">
                <span class="vendor-code-label">Document Status:</span>
                <span class="vendor-code">
                    {{ $isFinalPdf ? 'FINAL' : 'DRAFT / MENUNGGU APPROVAL' }}
                </span>
            </td>
        </tr>
        @endif

        <tr>
            <td colspan="4">
                <span class="vendor-code-label">Vendor Code*:</span>
                <span class="vendor-code">
                    {{ $vendor->vendor_code ?: 'Belum diisi oleh SAP' }}
                </span>
            </td>
        </tr>
    </table>


    {{-- =====================================================
         GENERAL DATA
    ====================================================== --}}

    <div class="section">General Data</div>

    <table class="general">
        <tr>
            <td class="num">1.</td>
            <td class="label">Name</td>
            <td class="value" colspan="2">
                {{ $vendor->nama_perusahaan ?? '-' }}
                {!! $renderChangeTag('nama_perusahaan') !!}
            </td>

            <td class="num">2.</td>
            <td class="label">Search Term</td>
            <td class="value" colspan="2">
                {{ $vendor->search_term ?? '-' }}
                {!! $renderChangeTag('search_term') !!}
            </td>
        </tr>

        <tr>
            <td class="num">3.</td>
            <td class="label">Street Address</td>
            <td class="value" colspan="2">
                {{ $vendor->address ?? '-' }}
                {!! $renderChangeTag('address') !!}
            </td>

            <td class="num">4.</td>
            <td class="label">City</td>
            <td class="value" colspan="2">
                {{ $vendor->city ?? '-' }}
                {!! $renderChangeTag('city') !!}
            </td>
        </tr>

        <tr>
            <td class="num">5.</td>
            <td class="label">Postal Code</td>
            <td class="value" colspan="2">
                {{ $vendor->postal_code ?? '-' }}
                {!! $renderChangeTag('postal_code') !!}
            </td>

            <td class="num">6.</td>
            <td class="label">Country</td>
            <td class="value" colspan="2">
                {{ $vendor->country ?? 'Indonesia' }}
                {!! $renderChangeTag('country') !!}
            </td>
        </tr>

        <tr>
            <td class="num">7.</td>
            <td class="label">Telephone</td>
            <td class="value" colspan="2">
                {{ $vendor->phone ?? '-' }}
                {!! $renderChangeTag('phone') !!}
            </td>

            <td class="num">8.</td>
            <td class="label">Fax</td>
            <td class="value" colspan="2">
                {{ $vendor->fax ?? '-' }}
                {!! $renderChangeTag('fax') !!}
            </td>
        </tr>

        <tr>
            <td class="num">9.</td>
            <td class="label">Contact Person</td>
            <td class="value" colspan="2">
                {{ $vendor->pic_vendor ?? '-' }}
                {!! $renderChangeTag('pic_vendor') !!}
            </td>

            <td class="num">10.</td>
            <td class="label">NPWP</td>
            <td class="value" colspan="2">
                {{ $vendor->npwp ?? '-' }}
                {!! $renderChangeTag('npwp') !!}
            </td>
        </tr>

        <tr>
            <td class="num">11.</td>
            <td class="label">Email</td>
            <td class="value" colspan="2">
                {{ $vendor->email ?? '-' }}
                {!! $renderChangeTag('email') !!}
            </td>

            <td class="num">12.</td>
            <td class="label">Business Type</td>
            <td class="value" colspan="2">
                {{ $vendor->business_type ?? '-' }}
                {!! $renderChangeTag('business_type') !!}
            </td>
        </tr>

        <tr>
            <td class="num">13.</td>
            <td class="label">Kategori</td>
            <td class="value" colspan="2">
                {{ $kategoriName ?? '-' }}
                {!! $renderAnyChangeTag([
                'vendor_subcategories',
                'kategori_id',
                'kategori_other'
                ]) !!}
            </td>

            <td class="num">14.</td>
            <td class="label">Subkategori</td>
            <td class="value" colspan="2">
                {{ $subcategoryNames->isNotEmpty()
                    ? $subcategoryNames->implode(', ')
                    : '-' }}
                {!! $renderChangeTag('vendor_subcategories') !!}
            </td>
        </tr>
    </table>


    {{-- =====================================================
         ACCOUNTING DEPARTMENT
    ====================================================== --}}

    <div class="section">Company Code Data (Accounting Dept)</div>

    <table class="account-grid">
        <tr>
            <td style="width:22%;">
                <b>1. Account Group</b>
            </td>

            <td colspan="3">
                @if(strtolower(trim($vendor->accountGroup->name ?? '')) === 'other')
                Other - {{ $vendor->account_group_other ?: 'Belum diisi' }}
                @elseif($vendor->accountGroup)
                {{ $vendor->accountGroup->code ?? '' }}
                @if(!empty($vendor->accountGroup->code) && !empty($vendor->accountGroup->name))
                -
                @endif
                {{ $vendor->accountGroup->name ?? '' }}
                @elseif(!empty($vendor->account_group_other))
                Other - {{ $vendor->account_group_other }}
                @else
                -
                @endif

                {!! $renderAnyChangeTag(['account_group_id', 'account_group_other']) !!}
            </td>
        </tr>

        <tr>
            <td>
                <b>2. Recon. account</b>
            </td>

            <td colspan="3">
                @if(strtolower(trim($vendor->reconAccount->name ?? '')) === 'other')
                Other - {{ $vendor->recon_account_other ?: 'Belum diisi' }}
                @elseif($vendor->reconAccount)
                {{ $vendor->reconAccount->code ?? '' }}
                @if(!empty($vendor->reconAccount->code) && !empty($vendor->reconAccount->name))
                -
                @endif
                {{ $vendor->reconAccount->name ?? '' }}
                @elseif(!empty($vendor->recon_account_other))
                Other - {{ $vendor->recon_account_other }}
                @else
                -
                @endif

                {!! $renderAnyChangeTag([
                'recon_account_id',
                'recon_account_other'
                ]) !!}
            </td>
        </tr>

        <tr>
            <td>
                <b>3. Payment Method</b>
            </td>

            <td colspan="3">
                @if(!empty($vendor->payment_method_code))
                {{ $vendor->payment_method_code }}
                @if(!empty($vendor->payment_method))
                -
                @endif
                @endif

                {{ $vendor->payment_method ?? 'Transfer' }}

                {!! $renderChangeTag('payment_method') !!}
            </td>
        </tr>

        <tr>
            <td>
                <b>4. Withholding tax &amp; type code</b><br>
                <span class="small">(diisi oleh bagian pajak)</span>
            </td>


            <td colspan="2">
                <div style="
        display: flex;
        align-items: flex-start;
        gap: 6px;
        flex-wrap: wrap;
    ">
                    <div class="tax-container">
                        @if($selectedTaxes->isNotEmpty())
                        @foreach($selectedTaxes as $tax)
                        @php
                        $taxStatus = strtoupper($tax->_change_status ?? '');

                        $taxClass = match ($taxStatus) {
                        'ADDED' => 'change-added',
                        'DELETED' => 'change-deleted',
                        default => '',
                        };
                        @endphp

                        <div class="tax-item">
                            {{ $tax->name ?? $tax->description ?? '-' }}

                            @if(in_array($taxStatus, ['ADDED', 'DELETED'], true))
                            <span class="change-tag {{ $taxClass }}">
                                {{ $taxStatus }}
                            </span>
                            @endif
                        </div>
                        @endforeach
                        @elseif(!empty($vendor->withholding_tax))
                        <div class="tax-item">
                            {{ $vendor->withholding_tax }}
                        </div>
                        @else
                        <span class="tax-item">Tax belum dipilih</span>
                        @endif
                    </div>
                </div>
            </td>

        </tr>
    </table>


    {{-- =====================================================
         PURCHASING DEPARTMENT
    ====================================================== --}}

    <div class="section">Company Code Data (Purch Dept)</div>

    <table class="company-data">
        <tr>
            <td style="width:26%;">
                1. Company Code &amp; Purch Org
            </td>

            <td style="width:37%;">
                ☒ 1200 &nbsp; Company Code 1200
            </td>

            <td style="width:37%;">
                ☒ 1300 &nbsp; Company Code 1300 (All Comp. Code)

                {!! $renderChangeTag('company_code_purch_org') !!}
            </td>
        </tr>

        <tr>
            <td>
                2. Due Date Payment
            </td>

            <td colspan="2">
                @if($vendor->paymentTerm)
                @if(strtolower(trim($vendor->paymentTerm->name ?? '')) === 'other')
                Other - {{ $vendor->payment_term_other ?: 'Belum diisi' }}
                @else
                {{ $vendor->paymentTerm->code ?? '' }}
                @if(!empty($vendor->paymentTerm->code) && !empty($vendor->paymentTerm->name))
                -
                @endif
                {{ $vendor->paymentTerm->name ?? '' }}
                @endif
                @elseif(!empty($vendor->payment_term_other))
                Other - {{ $vendor->payment_term_other }}
                @else
                -
                @endif

                {!! $renderAnyChangeTag(['payment_term_id', 'payment_term_other']) !!}
            </td>
        </tr>
    </table>


    {{-- =====================================================
         PURCHASING ORGANIZATION DATA
    ====================================================== --}}

    <div class="section">Purchasing Organization Data</div>

    <table class="company-data">

        <tr>
            <td style="width:26%;">
                1. Order Currency
            </td>

            <td style="width:37%;">
                @if($orderCurrency === 'IDR') ☒ @else ☐ @endif IDR

                &nbsp;&nbsp;&nbsp;

                @if($orderCurrency === 'USD') ☒ @else ☐ @endif USD

                {!! $renderAnyChangeTag([
                'order_currency',
                'order_currency_other'
                ]) !!}
            </td>

            <td style="width:37%;">
                Others, Mention:

                @if($orderCurrency === 'OTHER')
                {{ $orderCurrencyOther ?: '-' }}
                @else
                -
                @endif
            </td>
        </tr>

        <tr>
            <td>
                2. Salesperson
            </td>

            <td colspan="2">
                {{ $vendor->salesperson ?? $vendor->pic_vendor ?? '-' }}
                {!! $renderChangeTag('salesperson') !!}
            </td>
        </tr>
    </table>


    {{-- =====================================================
         PAYMENT TRANSACTIONS / BANK ACCOUNTS
    ====================================================== --}}

    <div class="section">Payment Transactions</div>

    <table class="bank-table">
        <thead>
            <tr>
                <th style="width:20%;">Bank Name</th>
                <th style="width:20%;">Bank Account Number</th>
                <th style="width:28%;">Beneficiary</th>
                <th style="width:14%;">Currency (USD/IDR)</th>
                <th style="width:18%;">Swift Code</th>
            </tr>
        </thead>

        <tbody>
            @forelse($bankAccounts as $bank)
            @php
            $bankChangeStatus = strtoupper($bank->_change_status ?? '');

            $bankChangeClass = match ($bankChangeStatus) {
            'ADDED' => 'change-added',
            'UPDATED' => 'change-updated',
            'REMOVED' => 'change-removed',
            'DELETED' => 'change-deleted',
            default => '',
            };
            @endphp

            <tr>
                <td>
                    {{ $bank->bank_name ?? '-' }}

                    @if(in_array($bankChangeStatus, ['ADDED', 'UPDATED', 'REMOVED', 'DELETED'], true))
                    <span class="change-tag {{ $bankChangeClass }}">
                        {{ $bankChangeStatus }}
                    </span>
                    @endif
                </td>

                <td>
                    {{ $bank->account_number ?? '-' }}
                </td>

                <td>
                    {{ $bank->account_name ?? '-' }}
                </td>

                <td>
                    {{ $bank->currency ?? $vendor->order_currency ?? 'IDR' }}
                </td>

                <td>
                    {{ $bank->swift_code ?? '-' }}
                </td>
            </tr>
            @empty
            <tr>
                <td>&nbsp;</td>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
            </tr>
            @endforelse

            @for($i = $bankCount; $i < 3; $i++)
                <tr>
                <td>&nbsp;</td>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
                </tr>
                @endfor
        </tbody>
    </table>


    {{-- =====================================================
         APPROVAL
    ====================================================== --}}

    @if($isCreate)
    <table class="approval-table">
        <thead>
            <tr>
                @foreach($approvalStages as $stage)
                <th>
                    {!! $stageMap[$stage] !!}
                </th>
                @endforeach
            </tr>
        </thead>

        <tbody>
            <tr>
                @foreach($approvalStages as $stage)
                @php
                $approval = $approvalByStage->get($stage);
                $actor = $approval->actor ?? null;

                // Identitas orang yang benar-benar melakukan approval
                $actorName = $approval->acted_by_name
                ?? $actor->name
                ?? '-';

                $actorNik = $approval->acted_by_nik ?? '-';

                $isQrStage = in_array($stage, [
                'REQUESTER',
                'ASISTEN_KADIV',
                'KADIV_REQUESTER',
                'KADIV_ACCOUNTING',
                'KADIV_TAX',
                'SAP',
                ], true);

                // REQUESTER MENDAPATKAN QR SETELAH SUBMIT.
                // APPROVAL LAINNYA MENDAPATKAN QR SETELAH DISETUJUI.
                $hasQrStatus = $approval && (
                (
                $stage === 'REQUESTER' &&
                in_array($approval->status, [
                'Submitted',
                'Under Review',
                'Approved'
                ], true)
                )
                ||
                (
                $stage !== 'REQUESTER' &&
                $approval->status === 'Approved'
                )
                );

                // QR HANYA UNTUK NEW VENDOR.
                $qr = ($isCreate && $isQrStage && $hasQrStatus)
                ? ($qrCodes[$approval->id] ?? null)
                : null;
                @endphp

                <td>
                    <div class="sign">
                        @if($isCreate && $isQrStage && $hasQrStatus && $qr)
                        <div class="qr-logo-wrapper">
                            <img
                                src="{{ $qr }}"
                                class="qr-image"
                                alt="QR Approval">
                        </div>

                        @elseif($approval && $approval->status === 'Rejected')
                        <span class="sign-label">
                            Rejected
                        </span>

                        @else
                        <span class="sign-label">
                            Menunggu Approval
                        </span>
                        @endif
                    </div>

                    <div class="person">
                        Name: {{ $actorName }}<br>
                        NIK: {{ $actorNik }}<br>

                        Date &amp; Time:

                        {{ $approval && $approval->acted_at
                        ? $approval->acted_at
                            ->timezone('Asia/Jakarta')
                            ->format('d/m/Y H:i')
                        : '-' }}

                        WIB
                    </div>
                </td>
                @endforeach
            </tr>
        </tbody>
    </table>
    @endif


    <div class="footer">
        Vendor System — PT Infrastruktur Bisnis Sejahtera
    </div>

</body>

</html>