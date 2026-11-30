
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pembaruan Data Vendor Berhasil</title>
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
                                Pembaruan Data Vendor Berhasil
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
                                Kami informasikan bahwa pengajuan pembaruan data vendor
                                Anda telah berhasil diselesaikan. Seluruh proses
                                pemeriksaan dan persetujuan telah selesai, dan perubahan
                                data vendor telah berhasil diterapkan oleh SAP.
                            </p>

                            <!-- Success Information -->
                            <table width="100%" cellpadding="0" cellspacing="0"
                                style="margin-bottom: 22px;">
                                <tr>
                                    <td style="background-color: #ecfdf5; border-left: 4px solid #16a34a; padding: 14px 16px; border-radius: 0 6px 6px 0;">

                                        <p style="margin: 0 0 4px; font-size: 13px; font-weight: bold; color: #15803d;">
                                            Pembaruan Data Berhasil
                                        </p>

                                        <p style="margin: 0; font-size: 13px; line-height: 1.55; color: #475569;">
                                            Perubahan data vendor telah berhasil
                                            diterapkan dan data terbaru telah tersimpan
                                            di sistem.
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
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: bold;">
                                        {{ $formNumber ?? '-' }}
                                    </td>
                                </tr>

                                <tr>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Vendor Code</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: bold;">
                                        {{ $vendorCode ?? '-' }}
                                    </td>
                                </tr>

                                <tr style="background-color: #f8fafc;">
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Nama Vendor</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $vendorName ?? '-' }}
                                    </td>
                                </tr>

                                <tr>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Tanggal Pembaruan</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $completedAt ?? '-' }}
                                    </td>
                                </tr>

                                <tr style="background-color: #f8fafc;">
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #64748b;">
                                        <strong>Jenis Perubahan</strong>
                                    </td>
                                    <td style="border-bottom: 1px solid #e2e8f0; color: #0f172a;">
                                        {{ $updateDescription ?? 'Pembaruan data vendor' }}
                                    </td>
                                </tr>

                                <tr>
                                    <td style="color: #64748b;">
                                        <strong>Status</strong>
                                    </td>
                                    <td>
                                        <span style="background-color: #dcfce7; color: #15803d; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: bold;">
                                            Completed
                                        </span>
                                    </td>
                                </tr>

                            </table>

                            <!-- Follow Up -->
                            <table width="100%" cellpadding="0" cellspacing="0"
                                style="margin-bottom: 22px;">
                                <tr>
                                    <td style="background-color: #f8fafc; border-left: 4px solid #1f4e79; padding: 14px 16px; border-radius: 0 6px 6px 0;">

                                        <p style="margin: 0 0 4px; font-size: 13px; font-weight: bold; color: #1f4e79;">
                                            Informasi Selanjutnya
                                        </p>

                                        <p style="margin: 0; font-size: 13px; line-height: 1.55; color: #475569;">
                                            Data vendor terbaru telah tersimpan di
                                            sistem. Silakan gunakan aplikasi
                                            <strong>Vendor Management System (VMS)</strong>
                                            untuk melihat informasi pengajuan dan
                                            riwayat pembaruan data vendor.
                                        </p>

                                    </td>
                                </tr>
                            </table>

                            <p style="margin: 0 0 6px; font-size: 14px; color: #333333;">
                                Terima kasih,
                            </p>

                            <p style="margin: 0; font-size: 14px; font-weight: bold; color: #1f4e79;">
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
