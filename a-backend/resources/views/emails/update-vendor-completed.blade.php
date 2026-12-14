<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pembaruan Data Vendor Berhasil</title>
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
                                    Pembaruan Data Vendor Berhasil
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
                                    Kami informasikan bahwa pengajuan pembaruan data vendor
                                    Anda telah berhasil diselesaikan. Seluruh proses pemeriksaan
                                    dan persetujuan telah selesai, dan perubahan data vendor
                                    telah berhasil diterapkan oleh SAP.
                                </p>

                                <p>
                                    Pembaruan data vendor telah berhasil diproses dan
                                    informasi terbaru telah tersimpan di dalam sistem.
                                </p>

                                <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                    Detail Pembaruan Vendor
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
                                                <strong>Vendor Code</strong>
                                            </td>
                                            <td>: {{ $vendorCode ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Nama Vendor</strong>
                                            </td>
                                            <td>: {{ $vendorName ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Tanggal Pembaruan</strong>
                                            </td>
                                            <td>: {{ $completedAt ?? '-' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Jenis Perubahan</strong>
                                            </td>
                                            <td>: {{ $updateDescription ?? 'Pembaruan data vendor' }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Status</strong>
                                            </td>
                                            <td>: <strong style="color:#15803d;">Completed</strong></td>
                                        </tr>
                                    </tbody>
                                </table>

                                <br>

                                <h3 style="margin-top:15px;color:#744700;font-size:15px;">
                                    Informasi Selanjutnya
                                </h3>

                                <p>
                                    Data vendor terbaru telah tersimpan di sistem.
                                    Silakan buka aplikasi Vendor Management System (VMS)
                                    untuk melihat informasi pengajuan dan riwayat
                                    pembaruan data vendor.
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
