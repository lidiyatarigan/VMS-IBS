<!DOCTYPE html>
<html>

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pengajuan Vendor Ditolak</title>
</head>

<body style="margin: 0; padding: 0; background-color: #f4f6f9; font-family: Arial, Helvetica, sans-serif; color: #333333;">

    <table width="100%" cellpadding="0" cellspacing="0"
        style="background-color: #f4f6f9; padding: 30px 15px;">
        <tr>
            <td align="center">

                <!-- Card Container -->
                <table width="100%" cellpadding="0" cellspacing="0"
                    style="max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden;">

                    <!-- Header -->
                    <tr>
                        <td style="background-color: #1f4e79; padding: 24px 30px; text-align: left;">
                            <h2 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 600;">
                                Pengajuan Vendor Ditolak
                            </h2>

                            <p style="margin: 4px 0 0; color: #d0e1f9; font-size: 13px;">
                                Vendor Management System (VMS)
                            </p>
                        </td>
                    </tr>

                    <!-- Body -->
                    <tr>
                        <td style="padding: 30px;">

                            <p style="margin: 0 0 15px; font-size: 15px;">
                                Halo <strong>{{ $requesterName ?? 'Requester' }}</strong>,
                            </p>

                            <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #555555;">
                                Kami informasikan bahwa pengajuan vendor Anda belum
                                dapat disetujui dan telah ditolak pada tahap
                                <strong>{{ $rejectedStage ?? '-' }}</strong>.
                                Silakan periksa alasan penolakan berikut.
                            </p>

                            <!-- Rejected Information -->
                            <table width="100%" cellpadding="0" cellspacing="0"
                                style="margin-bottom: 22px;">
                                <tr>
                                    <td style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 14px 16px; border-radius: 0 6px 6px 0;">

                                        <p style="margin: 0 0 4px; font-size: 13px; font-weight: bold; color: #b91c1c;">
                                            Pengajuan Ditolak
                                        </p>

                                        <p style="margin: 0; font-size: 13px; line-height: 1.55; color: #475569;">
                                            Pengajuan Anda tidak dapat dilanjutkan
                                            karena terdapat hal yang perlu diperhatikan
                                            berdasarkan hasil pemeriksaan approver.
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <!-- Detail Table -->
                            <table width="100%" cellpadding="12" cellspacing="0"
                                style="border-collapse: collapse; margin-bottom: 22px; font-size: 14px; border: 1px solid #e2e8f0;">

                                <tr style="background-color: #f8fafc;">
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b; width: 40%;">
                                        <strong>Nomor Pengajuan</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $formNumber ?? '-' }}
                                    </td>
                                </tr>

                                <tr>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Nama Vendor</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $vendorName ?? '-' }}
                                    </td>
                                </tr>

                                <tr style="background-color: #f8fafc;">
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Jenis Pengajuan</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $requestType ?? '-' }}
                                    </td>
                                </tr>

                                <tr>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Tanggal Penolakan</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $rejectedAt ?? '-' }}
                                    </td>
                                </tr>

                                <tr style="background-color: #f8fafc;">
                                    <td style="color: #64748b;">
                                        <strong>Tahap Penolakan</strong>
                                    </td>
                                    <td style="color: #0f172a;">
                                        {{ $rejectedStage ?? '-' }}
                                    </td>
                                </tr>

                            </table>

                            <!-- Rejection Reason -->
                            <table width="100%" cellpadding="0" cellspacing="0"
                                style="margin-bottom: 22px;">
                                <tr>
                                    <td style="background-color: #fff7ed; border-left: 4px solid #ea580c; padding: 14px 16px; border-radius: 0 6px 6px 0;">

                                        <p style="margin: 0 0 8px; font-size: 13px; font-weight: bold; color: #c2410c;">
                                            Alasan Penolakan
                                        </p>

                                        <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #475569; white-space: pre-line;">
                                            {{ $rejectionReason ?? 'Tidak ada keterangan alasan penolakan.' }}
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <!-- Follow Up -->
                            <table width="100%" cellpadding="0" cellspacing="0"
                                style="margin-bottom: 22px;">
                                <tr>
                                    <td style="background-color: #f8fafc; border-left: 4px solid #1f4e79; padding: 14px 16px; border-radius: 0 6px 6px 0;">

                                        <p style="margin: 0 0 4px; font-size: 13px; font-weight: bold; color: #1f4e79;">
                                            Tindak Lanjut
                                        </p>

                                        <p style="margin: 0; font-size: 13px; line-height: 1.55; color: #475569;">
                                            Silakan buka aplikasi
                                            <strong>Vendor Management System (VMS)</strong>
                                            untuk melihat detail pengajuan dan alasan
                                            penolakan. Apabila diperlukan, lakukan
                                            perbaikan atau koordinasikan dengan pihak
                                            terkait sesuai prosedur yang berlaku.
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.6; color: #333333;">
                                Terima kasih,
                            </p>

                            <p style="margin: 0; font-size: 14px; line-height: 1.6; font-weight: bold; color: #1f4e79;">
                                Vendor Management System (VMS)
                            </p>

                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #f8fafc; padding: 16px 30px; text-align: center; border-top: 1px solid #e2e8f0;">
                            <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                                Email ini dikirim secara otomatis oleh sistem.
                                Mohon tidak membalas email ini.
                            </p>
                        </td>
                    </tr>

                </table>

            </td>
        </tr>
    </table>

</body>

</html>