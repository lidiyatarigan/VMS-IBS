<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pengajuan Vendor Baru</title>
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
                                    Pengajuan Vendor Baru
                                </h2>
                            </td>
                        </tr>

                        <!-- Body -->
                        <tr>
                            <td style="padding:30px;color:#333333;font-size:14px;line-height:1.7;">

                                <p>
                                    Halo <strong>{{ $approverName }}</strong>,
                                </p>

                                <p>
                                    Terdapat pengajuan vendor baru yang membutuhkan pemeriksaan
                                    dan persetujuan Anda. Berikut adalah rincian pengajuan:
                                </p>

                                <h3 style="margin-top:25px;color:#744700;font-size:15px;">
                                    Detail Pengajuan
                                </h3>

                                <table width="100%" cellpadding="6" cellspacing="0" border="0"
                                    style="font-size:14px;">
                                    <tbody>
                                        <tr>
                                            <td width="180">
                                                <strong>Nomor Pengajuan</strong>
                                            </td>
                                            <td>: {{ $formNumber }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Nama Vendor</strong>
                                            </td>
                                            <td>: {{ $vendorName }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Pemohon</strong>
                                            </td>
                                            <td>: {{ $requesterName }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Tanggal Pengajuan</strong>
                                            </td>
                                            <td>: {{ $submittedAt }}</td>
                                        </tr>

                                        <tr>
                                            <td>
                                                <strong>Tahap Approval</strong>
                                            </td>
                                            <td>: {{ $approvalStage }}</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <br>

                                <h3 style="margin-top:15px;color:#744700;font-size:15px;">
                                    Tindak Lanjut
                                </h3>

                                <p>
                                    Silakan masuk ke aplikasi Vendor Management System (VMS)
                                    untuk memeriksa kelengkapan dan kesesuaian data vendor,
                                    kemudian memberikan persetujuan sesuai kewenangan Anda.
                                </p>

                                <p>
                                    Pastikan seluruh informasi dan dokumen pendukung telah
                                    diperiksa sebelum memberikan keputusan approval.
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
