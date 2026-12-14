<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pengajuan Vendor Ditolak</title>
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
                                    Pengajuan Vendor Ditolak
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
                                    Kami informasikan bahwa pengajuan vendor Anda belum
                                    dapat disetujui dan telah ditolak pada tahap
                                    <strong>{{ $rejectedStage ?? '-' }}</strong>.
                                    Silakan periksa detail pengajuan dan alasan penolakan
                                    berikut.
                                </p>

                                <p>
                                    Pengajuan Anda tidak dapat dilanjutkan berdasarkan
                                    hasil pemeriksaan dan keputusan approver terkait.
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
                                                <strong>Tanggal Penolakan</strong>
                                            </td>
                                            <td>: {{ $rejectedAt ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Tahap Penolakan</strong>
                                            </td>
                                            <td>: {{ $rejectedStage ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Status</strong>
                                            </td>
                                            <td>: <strong style="color:#b91c1c;">Rejected</strong></td>
                                        </tr>
                                    </tbody>
                                </table>

                                <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                    Alasan Penolakan
                                </h3>

                                <p style="white-space:pre-line;">
                                    {{ $rejectionReason ?? 'Tidak ada keterangan alasan penolakan.' }}
                                </p>

                                <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                    Tindak Lanjut
                                </h3>

                                <p>
                                    Silakan buka aplikasi
                                    <strong>Vendor Management System (VMS)</strong>
                                    untuk melihat detail pengajuan dan alasan penolakan.
                                    Apabila diperlukan, lakukan perbaikan atau koordinasikan
                                    dengan pihak terkait sesuai prosedur yang berlaku.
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
