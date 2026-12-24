import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./VendorDetail.css";
import {
  API_BASE_URL as API_URL,
  STORAGE_BASE_URL as STORAGE_URL,
  getAuthUser,
  getPdfUrl,
} from "../../api/config";
import VendorDocumentsList from "../../components/vendors/VendorDocumentsList";

function VendorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const user = getAuthUser();

  const userRole = String(
    user?.role || user?.role_name || (user?.is_admin ? "ADMIN" : ""),
  )
    .toUpperCase()
    .trim();

  const isAdmin = userRole === "ADMIN" || user?.is_admin === true;

  const isRequester =
    userRole === "REQUESTER" ||
    userRole === "PROCUREMENT" ||
    (!isAdmin &&
      !["ASISTEN_KADIV", "KADIV", "ACCOUNTING", "TAX", "SAP"].includes(
        userRole,
      ));

  const canEdit = isAdmin || isRequester;

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (canEdit) {
      navigate("/vendors/existing");
    } else {
      navigate("/vendors/all");
    }
  };

  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const token = localStorage.getItem("token");

  const latestRequestId =
    vendor?.latest_request?.id ?? vendor?.latestRequest?.id;

  const handleViewPdf = async () => {
    if (!latestRequestId) {
      window.alert("Dokumen PDF belum tersedia untuk vendor ini.");
      return;
    }

    const pdfWindow = window.open("about:blank", "_blank");

    if (!pdfWindow) {
      window.alert("Izinkan pop-up pada browser untuk membuka PDF.");
      return;
    }

    try {
      const response = await fetch(getPdfUrl(latestRequestId), {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/pdf",
        },
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(
          result.message || `Gagal mengambil PDF (${response.status}).`,
        );
      }

      const blob = await response.blob();

      if (!blob.type.includes("pdf")) {
        throw new Error("Respons server bukan file PDF.");
      }

      const pdfUrl = URL.createObjectURL(blob);
      pdfWindow.location.href = pdfUrl;
    } catch (err) {
      console.error("Gagal membuka PDF:", err);
      pdfWindow.close();
      window.alert(err.message || "Terjadi kesalahan saat membuka PDF.");
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    async function loadVendor() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/vendors/${id}`, {
          signal: controller.signal,
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(result.message || "Gagal mengambil detail vendor.");
        }

        setVendor(result.data ?? result);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Terjadi kesalahan.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadVendor();

    return () => controller.abort();
  }, [id, token]);

  // Data relasi vendor
  const banks = vendor?.bank_accounts ?? vendor?.bankAccounts ?? [];

  const taxes = vendor?.withholding_taxes ?? vendor?.withholdingTaxes ?? [];

  const documents = Array.isArray(vendor?.documents)
    ? vendor.documents
    : Array.isArray(vendor?.vendor_documents)
      ? vendor.vendor_documents
      : Array.isArray(vendor?.vendorDocuments)
        ? vendor.vendorDocuments
        : [];

  const subcategories =
    vendor?.vendor_subcategories ?? vendor?.vendorSubcategories ?? [];

  // URL dokumen
  const documentUrl = (path) => {
    if (!path) return null;

    const value = String(path);

    if (/^https?:\/\//i.test(value)) {
      return value;
    }

    const cleanPath = value
      .replace(/^\/+/, "")
      .replace(/^public\//, "")
      .replace(/^storage\//, "");

    return `${STORAGE_URL.replace(/\/+$/, "")}/${cleanPath}`;
  };

  const showValue = (value) => {
    if (value === null || value === undefined || value === "") {
      return "-";
    }

    return value;
  };

  const getMasterLabel = (item) => {
    if (!item) return "-";

    const code = item.code ?? item.kode;
    const name = item.name ?? item.nama ?? item.description;

    if (code && name && String(code) !== String(name)) {
      return `${code} - ${name}`;
    }

    return name ?? code ?? "-";
  };

  const readOnlyField = (
    label,
    value,
    { fullWidth = false, multiline = false } = {},
  ) => {
    const displayValue = showValue(value);

    return (
      <div
        className={`vendor-detail-field ${fullWidth ? "full-width" : ""}`}
        key={label}
      >
        <label className="vendor-detail-label">{label}</label>

        <div
          className={[
            "vendor-detail-value",
            displayValue === "-" ? "empty" : "",
            multiline ? "multiline" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {displayValue}
        </div>
      </div>
    );
  };

  const isOtherSelected = (relation, directValue, otherValue) => {
    const name = String(
      relation?.name ??
        relation?.nama ??
        relation?.description ??
        relation?.code ??
        directValue ??
        "",
    )
      .trim()
      .toLowerCase();

    return (
      name === "other" ||
      name.includes("other") ||
      String(otherValue ?? "").trim() !== ""
    );
  };

  const category = vendor?.kategori ?? vendor?.category;

  const paymentTerm = vendor?.payment_term ?? vendor?.paymentTerm;

  const accountGroup = vendor?.account_group ?? vendor?.accountGroup;

  const reconAccount = vendor?.recon_account ?? vendor?.reconAccount;

  const currencyIsOther =
    String(vendor?.order_currency ?? "")
      .trim()
      .toUpperCase() === "OTHER" ||
    String(vendor?.order_currency_other ?? "").trim() !== "";

  // Nama subkategori
  const subcategoryNames = subcategories
    .map((item) => item.subcategory)
    .filter((name) => name && String(name).trim() !== "");

  // Dokumen rekening bank
  const getBankDocuments = (bank) => {
    const bankDocuments =
      Array.isArray(bank?.documents) && bank.documents.length > 0
        ? bank.documents
        : documents.filter(
            (document) =>
              String(document.bank_account_id ?? "") === String(bank?.id ?? ""),
          );

    return bankDocuments.filter(
      (document) =>
        document.file_path ||
        document.path ||
        document.file_name ||
        document.file_url ||
        document.url,
    );
  };

  if (loading) {
    return (
      <div className="vendor-detail-page">
        <div className="vendor-detail-message">Memuat detail vendor...</div>
      </div>
    );
  }

  if (error || !vendor) {
    return (
      <div className="vendor-detail-page">
        <div className="vendor-detail-message">
          <p>{error || "Data vendor tidak ditemukan."}</p>

          <button
            type="button"
            className="vendor-detail-button vendor-detail-button-back"
            onClick={() => navigate("/vendors/existing")}
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="vendor-detail-page">
      <div className="vendor-detail-card">
        <header className="vendor-detail-header">
          <div>
            <span className="vendor-detail-eyebrow">VENDOR MASTER DATA</span>

            <h4>Detail Existing Vendor</h4>

            <p>{vendor.nama_perusahaan || "Informasi vendor terdaftar"}</p>
          </div>
        </header>

        {/* DATA PERUSAHAAN */}
        <section className="vendor-detail-section">
          <div className="vendor-detail-section-header">
            <div>
              <h5 className="vendor-detail-section-title">Data Perusahaan</h5>

              <p className="vendor-detail-section-description">
                Informasi perusahaan dan identitas vendor.
              </p>
            </div>

            <button
              type="button"
              onClick={handleViewPdf}
              className="vendor-detail-view-pdf-button"
              disabled={!latestRequestId}
            >
              <i className="bi bi-file-earmark-pdf-fill"></i>
              <span>Lihat PDF</span>
            </button>
          </div>

          <h6 className="vendor-detail-subsection-title">Informasi Vendor</h6>

          <div className="vendor-detail-grid">
            {readOnlyField(
              "No. Request",
              vendor.latest_request?.form_number ||
                vendor.latestRequest?.form_number,
            )}

            {readOnlyField(
              "Tipe Request",
              vendor.latest_request?.request_type ||
                vendor.latestRequest?.request_type ||
                (vendor.source_type === "EXISTING" ? "EXISTING" : "NEW"),
            )}

            {readOnlyField("Nama Perusahaan", vendor.nama_perusahaan)}

            {readOnlyField("Vendor Code", vendor.vendor_code)}

            {readOnlyField("Search Term", vendor.search_term)}

            {readOnlyField("Business Type", vendor.business_type)}

            {readOnlyField("Kategori Vendor", getMasterLabel(category))}

            {readOnlyField(
              "Subkategori",
              subcategoryNames.length > 0
                ? [...new Set(subcategoryNames)].join(", ")
                : "-",
            )}

            {isOtherSelected(
              category,
              vendor.kategori,
              vendor.kategori_other,
            ) &&
              readOnlyField("Keterangan Kategori Other", vendor.kategori_other)}

            {readOnlyField("Street Address", vendor.address, {
              fullWidth: true,
              multiline: true,
            })}

            {readOnlyField("City", vendor.city)}

            {readOnlyField("Postal Code", vendor.postal_code)}

            {readOnlyField("Country", vendor.country)}

            {readOnlyField("NPWP", vendor.npwp)}

            {readOnlyField(
              "Company Code / Purchasing Organization",
              vendor.company_code_purch_org,
              { fullWidth: true },
            )}
          </div>
        </section>

        {/* CONTACT INFORMATION */}
        <section className="vendor-detail-section">
          <h5 className="vendor-detail-section-title">Contact Information</h5>

          <p className="vendor-detail-section-description">
            Informasi kontak utama perusahaan.
          </p>

          <div className="vendor-detail-grid">
            {readOnlyField("Contact Person", vendor.pic_vendor)}

            {readOnlyField("Email", vendor.email)}

            {readOnlyField("Telephone", vendor.phone)}

            {readOnlyField("Mobile Phone", vendor.mobile_phone)}

            {readOnlyField("Fax", vendor.fax)}
          </div>
        </section>

        {/* DATA BANK */}
        <section className="vendor-detail-section">
          <h5 className="vendor-detail-section-title">Data Bank</h5>

          <p className="vendor-detail-section-description">
            Informasi rekening bank, pemilik rekening, dan dokumen rekening
            vendor.
          </p>

          {banks.length > 0 ? (
            <div className="vendor-detail-table-wrap">
              <table className="vendor-detail-table">
                <thead>
                  <tr>
                    <th>Bank Name</th>
                    <th>Bank Account Number</th>
                    <th>Beneficiary</th>
                    <th>Swift Code</th>
                    <th>Dokumen Rekening</th>
                  </tr>
                </thead>

                <tbody>
                  {banks.map((bank) => {
                    const bankDocuments = getBankDocuments(bank);

                    return (
                      <tr key={bank.id}>
                        <td>{showValue(bank.bank_name)}</td>

                        <td>{showValue(bank.account_number)}</td>

                        <td>{showValue(bank.account_name)}</td>

                        <td>{showValue(bank.swift_code)}</td>

                        <td>
                          {bankDocuments.length > 0 ? (
                            <div className="vendor-detail-bank-documents">
                              {bankDocuments.map((document) => {
                                const path =
                                  document.file_path ?? document.path;

                                const url = documentUrl(path);

                                return (
                                  <div
                                    key={
                                      document.id ?? path ?? document.file_name
                                    }
                                  >
                                    {url ? (
                                      <a
                                        className="vendor-detail-document-link"
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        {document.file_name || "Lihat dokumen"}{" "}
                                        ↗
                                      </a>
                                    ) : (
                                      <span>{document.file_name}</span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="vendor-detail-value empty">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="vendor-detail-empty">Belum ada rekening bank.</div>
          )}

          {/* INFORMASI PEMBAYARAN - TETAP DI DALAM DATA BANK */}
          <div className="vendor-detail-grid vendor-bank-payment-grid">
            {readOnlyField("Due Date Payment", getMasterLabel(paymentTerm))}

            {isOtherSelected(
              paymentTerm,
              vendor.payment_term,
              vendor.payment_term_other,
            ) && readOnlyField("Payment Term Other", vendor.payment_term_other)}

            {readOnlyField("Order Currency", vendor.order_currency)}

            {currencyIsOther &&
              readOnlyField(
                "Keterangan Currency Other",
                vendor.order_currency_other,
              )}
          </div>
        </section>

        {/* DATA ACCOUNTING */}
        <section className="vendor-detail-section">
          <h5 className="vendor-detail-section-title">Data Accounting</h5>

          <p className="vendor-detail-section-description">
            Informasi accounting vendor.
          </p>

          <div className="vendor-detail-grid">
            {readOnlyField("Account Group", getMasterLabel(accountGroup))}

            {readOnlyField("Recon Account", getMasterLabel(reconAccount))}

            {readOnlyField("Payment Method", vendor.payment_method)}

            {isOtherSelected(
              accountGroup,
              vendor.account_group,
              vendor.account_group_other,
            ) &&
              readOnlyField(
                "Keterangan Account Group Other",
                vendor.account_group_other,
              )}

            {isOtherSelected(
              reconAccount,
              vendor.recon_account,
              vendor.recon_account_other,
            ) &&
              readOnlyField(
                "Keterangan Recon Account Other",
                vendor.recon_account_other,
              )}
          </div>
        </section>

        {/* DATA TAX */}
        <section className="vendor-detail-section">
          <h5 className="vendor-detail-section-title">Data Tax</h5>

          <p className="vendor-detail-section-description">
            Withholding Tax yang terdaftar untuk vendor.
          </p>

          {taxes.length > 0 ? (
            <div className="vendor-detail-tax-grid">
              {taxes.map((tax) => (
                <div className="vendor-detail-tax-item" key={tax.id}>
                  <span className="vendor-detail-tax-name">
                    {tax.code ? `${tax.code} - ` : ""}
                    {tax.name ?? tax.description ?? `Tax ${tax.id}`}
                  </span>

                  <span className="vendor-detail-tax-status">Terpilih ✓</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="vendor-detail-empty">
              Belum ada withholding tax.
            </div>
          )}
        </section>

        {/* DATA SAP */}
        <section className="vendor-detail-section">
          <h5 className="vendor-detail-section-title">Data SAP</h5>

          <p className="vendor-detail-section-description">
            Informasi identitas vendor di SAP.
          </p>

          <div className="vendor-detail-grid">
            {readOnlyField("Vendor Code", vendor.vendor_code)}
          </div>
        </section>

        {/* DOKUMEN VENDOR */}
        <section className="vendor-detail-section">
          <h5 className="vendor-detail-section-title">Dokumen Vendor</h5>

          <p className="vendor-detail-section-description">
            Dokumen umum vendor yang sudah diunggah.
          </p>

          <VendorDocumentsList documents={documents} getUrl={documentUrl} />
        </section>

        {/* ACTIONS */}
        <footer className="vendor-detail-actions">
          <button
            type="button"
            className="vendor-detail-button vendor-detail-button-back"
            onClick={handleBack}
          >
            Kembali
          </button>

          {canEdit && (
            <button
              type="button"
              className="vendor-detail-button vendor-detail-button-edit"
              onClick={() => navigate(`/vendors/edit/${vendor.id}`)}
            >
              Edit Vendor
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

export default VendorDetail;
