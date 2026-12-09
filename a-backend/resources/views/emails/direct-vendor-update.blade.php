<!DOCTYPE html>
<html>

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pembaruan Data Vendor Berhasil</title>
</head>

<body style="margin:0; padding:0; background-color:#f4f6f9; font-family:Arial, Helvetica, sans-serif; color:#333333;">

    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6f9; padding:30px 15px;">
        <tr>
            <td align="center">

                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px; background-color:#ffffff; border-radius:8px; overflow:hidden;">

                    <tr>
                        <td style="background-color:#1f4e79; padding:24px 30px;">
                            <h2 style="margin:0; color:#ffffff; font-size:20px;">
                                Pembaruan Data Vendor Berhasil
                            </h2>
                            <p style="margin:4px 0 0; color:#d0e1f9; font-size:13px;">
                                Vendor Management System (VMS)
                            </p>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding:30px;">

                            <p style="font-size:15px;">
                                Halo <strong>{{ $requesterName ?? 'Requester' }}</strong>,
                            </p>

                            <p style="font-size:14px; line-height:1.6; color:#555555;">
                                Kami informasikan bahwa perubahan data umum vendor
                                Anda berhasil disimpan ke dalam sistem.
                            </p>

                            <table width="100%" cellpadding="12" cellspacing="0"
                                style="border-collapse:collapse; margin:20px 0; font-size:14px; border:1px solid #e2e8f0;">

                                <tr style="background-color:#f8fafc;">
                                    <td style="border-bottom:1px solid #e2e8f0; color:#64748b; width:40%;">
                                        <strong>Nama Vendor</strong>
                                    </td>
                                    <td style="border-bottom:1px solid #e2e8f0;">
                                        {{ $vendorName ?? '-' }}
                                    </td>
                                </tr>

                                <tr>
                                    <td style="color:#64748b;">
                                        <strong>Vendor Code</strong>
                                    </td>
                                    <td style="color:#0f172a;">
                                        {{ $vendorCode ?? '-' }}
                                    </td>
                                </tr>

                            </table>

                            <div style="background-color:#eff6ff; border-left:4px solid #1f4e79; padding:14px 16px; margin-bottom:22px;">
                                <p style="margin:0; font-size:13px; line-height:1.6; color:#475569;">
                                    Pembaruan ini merupakan perubahan data umum
                                    yang tidak memerlukan proses approval.
                                    Data terbaru telah berhasil disimpan.
                                </p>
                            </div>

                            <p style="margin:0 0 12px; font-size:14px; line-height:1.6; color:#333333;">
                                Terima kasih,
                            </p>

                            <p style="margin:0; font-size:14px; line-height:1.6; font-weight:bold; color:#1f4e79;">
                                Vendor Management System (VMS)
                            </p>

                        </td>
                    </tr>

                    <tr>
                        <td style="background-color:#f8fafc; padding:16px 30px; text-align:center; border-top:1px solid #e2e8f0;">
                            <p style="margin:0; font-size:12px; color:#94a3b8;">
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