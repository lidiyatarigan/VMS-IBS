
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Verifikasi Approval Vendor - IBS</title>

    <style>
        * {
            box-sizing: border-box;
        }

        body {
            margin: 0;
            padding: 25px 15px;
            font-family: Arial, sans-serif;
            background: #f3f6fa;
            color: #263445;
        }

        .container {
            max-width: 560px;
            margin: 30px auto;
            background: white;
            border-radius: 14px;
            overflow: hidden;
            box-shadow: 0 5px 25px rgba(0,0,0,.08);
        }

        .header {
            background: #17385f;
            padding: 25px;
            text-align: center;
            color: white;
        }

        .header h2 {
            margin: 0;
            font-size: 20px;
        }

        .header p {
            margin: 8px 0 0;
            font-size: 13px;
            color: #dce7f3;
        }

        .content {
            padding: 25px;
        }

        .status {
            text-align: center;
            padding: 20px 10px;
            border-radius: 10px;
            margin-bottom: 25px;
            background: #e9f7ef;
            color: #187343;
        }

        .status.invalid {
            background: #fdecec;
            color: #bd3030;
        }

        .status-icon {
            font-size: 42px;
            margin-bottom: 10px;
        }

        .status h3 {
            margin: 0 0 7px;
            font-size: 18px;
        }

        .status p {
            margin: 0;
            font-size: 13px;
        }

        .section-title {
            font-size: 14px;
            font-weight: bold;
            color: #17385f;
            margin-bottom: 15px;
            padding-bottom: 10px;
            border-bottom: 1px solid #e2e8ef;
        }

        .detail {
            display: flex;
            justify-content: space-between;
            gap: 15px;
            padding: 12px 0;
            border-bottom: 1px solid #edf0f4;
            font-size: 13px;
        }

        .detail:last-child {
            border-bottom: none;
        }

        .detail-label {
            color: #718096;
            min-width: 125px;
        }

        .detail-value {
            text-align: right;
            font-weight: 600;
            overflow-wrap: anywhere;
        }

        .approval-status {
            display: inline-block;
            padding: 5px 10px;
            background: #e8f1fc;
            color: #24558a;
            border-radius: 20px;
            font-size: 12px;
        }

        .footer {
            background: #f8fafc;
            border-top: 1px solid #e5eaf0;
            padding: 18px;
            text-align: center;
            font-size: 11px;
            color: #8491a0;
        }

        @media(max-width: 480px) {
            body {
                padding: 12px;
            }

            .container {
                margin: 10px auto;
            }

            .content {
                padding: 18px;
            }

            .detail {
                font-size: 12px;
            }

            .detail-label {
                min-width: 105px;
            }
        }
    </style>
</head>

<body>

<div class="container">

    <div class="header">
        <h2>PT. Infrastruktur Bisnis Sejahtera</h2>
        <p>Vendor Management System</p>
    </div>

    <div class="content">

        @if($approval)

            <div class="status">
                <div class="status-icon">✓</div>
                <h3>Data Approval Ditemukan</h3>
                <p>Token QR Code berhasil diverifikasi.</p>
            </div>

            <div class="section-title">
                Informasi Approval
            </div>

            <div class="detail">
                <span class="detail-label">Nomor Formulir</span>
                <span class="detail-value">
                    {{ $approval->vendorRequest->form_number ?? '-' }}
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">Nama Approver</span>
                <span class="detail-value">
                    {{ $approval->acted_by_name
                        ?: ($approval->actor->name ?? '-') }}
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">NIK</span>
                <span class="detail-value">
                    {{ $approval->acted_by_nik ?? '-' }}
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">Email</span>
                <span class="detail-value">
                    {{ $approval->acted_by_email ?? '-' }}
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">Tahap Approval</span>
                <span class="detail-value">
                    {{ $approval->approval_stage ?? '-' }}
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">Status</span>
                <span class="detail-value">
                    <span class="approval-status">
                        {{ $approval->status ?? '-' }}
                    </span>
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">Tanggal Approval</span>
                <span class="detail-value">
                    {{ $approval->acted_at
                        ? $approval->acted_at
                            ->timezone('Asia/Jakarta')
                            ->format('d/m/Y H:i:s') . ' WIB'
                        : '-' }}
                </span>
            </div>

            <div class="detail">
                <span class="detail-label">Catatan</span>
                <span class="detail-value">
                    {{ $approval->notes ?: '-' }}
                </span>
            </div>

        @else

            <div class="status invalid">
                <div class="status-icon">✕</div>
                <h3>Verifikasi Gagal</h3>
                <p>QR Code tidak valid atau tidak ditemukan.</p>
            </div>

        @endif

    </div>

    <div class="footer">
        Vendor Management System<br>
        PT. Infrastruktur Bisnis Sejahtera
    </div>

</div>

</body>
</html>
