import { getStorageUrl } from "../../api/config";
import "./VendorDocumentsList.css";

export const VENDOR_DOCUMENT_TYPES = [
  ["STRUKTUR_ORGANISASI", "Struktur Organisasi Perusahaan"],
  ["AKTA_PENDIRIAN", "Akta Pendirian dan SK Kemenkumham"],
  ["AKTA_PERUBAHAN", "Akta Perubahan Terakhir dan SK Kemenkumham"],
  ["COMPANY_PROFILE", "Company Profile"],
  ["NPWP_SPPKP", "NPWP & SPPKP / Faktur Pajak"],
  ["NIB", "Nomor Induk Berusaha (NIB)"],
  ["IDENTITAS_PENGURUS", "Identitas Pengurus"],
  ["LAPORAN_KEUANGAN", "Laporan Keuangan"],
  ["DOKUMENTASI_LOKASI", "Dokumentasi Lokasi Usaha"],
  ["BPJS_KETENAGAKERJAAN", "BPJS Ketenagakerjaan"],
  ["PERIZINAN_PEKERJAAN", "Dokumen Perizinan Lingkup Pekerjaan"],
  ["SERTIFIKASI_KOMPETENSI", "Sertifikasi Kompetensi Keahlian"],
  ["DOKUMEN_PENDUKUNG", "Dokumen Pendukung Lainnya"],
];

const getPath = (document) =>
  document?.file_path ||
  document?.path ||
  document?.file ||
  document?.document_path ||
  document?.file_url ||
  document?.url ||
  "";

const normalizeType = (document) => {
  const raw = String(
    document?.document_type || document?.documentType || document?.type || "",
  )
    .toUpperCase()
    .trim()
    .replaceAll(" ", "_")
    .replaceAll("-", "_");

  const aliases = {
    NPWP: "NPWP_SPPKP",
    SPPKP: "NPWP_SPPKP",
    SIUP: "PERIZINAN_PEKERJAAN",
    SBU: "PERIZINAN_PEKERJAAN",
    SERTIFIKAT: "SERTIFIKASI_KOMPETENSI",
    KTP: "IDENTITAS_PENGURUS",
    PASPOR: "IDENTITAS_PENGURUS",
    BPJS: "BPJS_KETENAGAKERJAAN",
    DOMISILI: "DOKUMENTASI_LOKASI",
    FOTO_TEMPAT_USAHA: "DOKUMENTASI_LOKASI",
    COMPANYPROFILE: "COMPANY_PROFILE",
  };

  return aliases[raw] || raw;
};

export default function VendorDocumentsList({
  documents = [],
  getUrl = getStorageUrl,
  changedTypes = [],
}) {
  const documentList = Array.isArray(documents) ? documents : [];

  const changedTypeSet = new Set(
    changedTypes.map((type) => normalizeType({ document_type: type })),
  );

  const generalDocuments = documentList.filter((document) => {
    const bankId = document?.bank_account_id ?? document?.bankAccountId ?? null;

    return bankId === null && normalizeType(document) !== "REKENING";
  });

  return (
    <div className="vendor-documents-list">
      {VENDOR_DOCUMENT_TYPES.map(([type, label]) => {
        const files = generalDocuments.filter(
          (document) => normalizeType(document) === type,
        );

        return (
          <section className="vendor-document-row" key={type}>
            <strong>
              {label}

              {changedTypeSet.has(type) && (
                <span className="field-diff-badge">BERUBAH</span>
              )}
            </strong>

            {files.length > 0 ? (
              <ul>
                {files.map((file, index) => {
                  const path = getPath(file);

                  const name =
                    file?.original_name ||
                    file?.file_name ||
                    file?.document_name ||
                    (path ? path.split("/").pop() : "") ||
                    `Dokumen ${index + 1}`;

                  const url = path ? getUrl(path) : "";

                  return (
                    <li key={file?.id ?? `${type}-${path}-${index}`}>
                      {url ? (
                        <a href={url} target="_blank" rel="noreferrer">
                          {name} ↗
                        </a>
                      ) : (
                        <span>{name}</span>
                      )}

                      {file?.version && <small>Versi {file.version}</small>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <span className="vendor-document-empty">Belum diunggah</span>
            )}
          </section>
        );
      })}
    </div>
  );
}
