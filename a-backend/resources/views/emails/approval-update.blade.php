<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pembaruan Status Approval Vendor</title>
</head>

<body style="margin:0;padding:0;background-color:#f4f4f4;font-family:Arial,Helvetica,sans-serif;">

<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f4f4">
    <tbody>
        <tr>
            <td align="center" style="padding:30px 15px;">

                <table width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"
                    style="border-radius:8px;overflow:hidden;">

                    <!-- Header -->
                    <tbody>
                        <tr>
                            <td style="background-color:#0b5394;padding:20px;">
                                <h2 style="margin:0;color:#ffffff;font-size:18px;">
                                    Pembaruan Status Approval Vendor
                                </h2>
                            </td>
                        </tr>

                        <!-- Body -->
                        <tr>
                            <td style="padding:30px;color:#333333;font-size:14px;line-height:1.7;">

                                <p>
                                    Halo <strong>{{ $requesterName ?? 'Requester' }}</strong>,
                                </p>

                                <p>
                                    Kami informasikan bahwa pengajuan vendor Anda telah
                                    mendapatkan persetujuan dari tahap
                                    <strong>{{ $approvedStage ?? '-' }}</strong>.
                                    Pengajuan akan dilanjutkan ke proses berikutnya
                                    sesuai alur approval yang berlaku.
                                </p>

                                <p>
                                    Tahap pemeriksaan tersebut telah disetujui dan
                                    pengajuan Anda akan diteruskan ke tahap selanjutnya
                                    sesuai alur persetujuan.
                                </p>

                                <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                    Detail Pengajuan Vendor
                                </h3>

                                <table width="100%" cellpadding="6" cellspacing="0" border="0"
                                    style="font-size:14px;">
                                    <tbody>
                                        <tr>
                                            <td width="180">
                                                <strong>Nomor Pengajuan</strong>
                                            </td>
                                            <td>: {{ $formNumber ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Nama Vendor</strong>
                                            </td>
                                            <td>: {{ $vendorName ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Jenis Pengajuan</strong>
                                            </td>
                                            <td>: {{ $requestType ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Tahap Disetujui</strong>
                                            </td>
                                            <td>: {{ $approvedStage ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Tahap Selanjutnya</strong>
                                            </td>
                                            <td>: {{ $nextStage ?? 'Menunggu proses selanjutnya' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Status Pengajuan</strong>
                                            </td>
                                            <td>: {{ $statusLabel ?? 'Dalam Proses Approval' }}</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                    Informasi Selanjutnya
                                </h3>

                                <p>
                                    Silakan pantau perkembangan pengajuan Anda melalui
                                    aplikasi <strong>Vendor Management System (VMS)</strong>.
                                    Anda akan menerima notifikasi kembali apabila
                                    terdapat perubahan status pengajuan.
                                </p>

                                <p>
                                    <br>
                                    Thanks and Regards,
                                    <br><br>
                                    <strong>Vendor Management System (VMS)</strong>
                                </p>

                            </td>
                        </tr>

                        <!-- Footer -->
                        <tr>
                            <td style="background:#f0f0f0;padding:12px;text-align:center;font-size:12px;color:#777;">
                                *** This is an auto-generated email from VMS. Please do not reply. ***
                                <br><br>
                                Copyright © {{ date('Y') }} PT. Infrastruktur Bisnis Sejahtera.
                                All rights reserved.
                            </td>
                        </tr>

                    </tbody>
                </table>

            </td>
        </tr>
    </tbody>
</table>

</body>
</html>
