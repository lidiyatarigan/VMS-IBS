import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import "./KadivRequester.css";
import {
  API_BASE_URL as API,
  getStorageUrl,
  getPdfUrl,
} from "../../api/config";
import { AlertModal } from "../../components/common/AlertModal";
import VendorDocumentsList from "../../components/vendors/VendorDocumentsList";

function KadivDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  const [requestData, setRequestData] = useState(null);
  const [permissions, setPermissions] = useState({
    can_view: false,
    can_edit: false,
    can_approve: false,
    is_admin: false,
  });

  const [categories, setCategories] = useState([]);
  const [paymentTerms, setPaymentTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const [cancelApproveInfo, setCancelApproveInfo] = useState(null);

  const [searchParams] = useSearchParams();

  const isRequesterView = searchParams.get("mode") === "view";

  const [accountGroups, setAccountGroups] = useState([]);
  const [reconAccounts, setReconAccounts] = useState([]);
  const [withholdingTaxes, setWithholdingTaxes] = useState([]);

  const [modal, setModal] = useState({
    open: false,
    type: "info",
    title: "",
    message: "",
    confirmText: "OK",
    cancelText: "Kembali",
    showCancel: false,
    onConfirm: null,
  });

  // ==========================================
  // CUSTOM ALERT
  // ==========================================

  const showAlert = ({
    type = "info",
    title = "",
    message = "",
    confirmText = "OK",
    cancelText = "Kembali",
    showCancel = false,
    onConfirm = null,
  }) => {
    setModal({
      open: true,
      type,
      title,
      message,
      confirmText,
      cancelText,
      showCancel,
      onConfirm,
    });
  };

  const closeModal = () => {
    if (processing) return;

    setModal((prev) => ({
      ...prev,
      open: false,
      onConfirm: null,
    }));
  };

  const handleModalConfirm = () => {
    const callback = modal.onConfirm;

    setModal((prev) => ({
      ...prev,
      open: false,
      onConfirm: null,
    }));

    if (callback) {
      callback();
    }
  };

  // ==========================================
  // IDENTIFIKASI JENIS REQUEST
  // ==========================================

  const isUpdate =
    requestData?.is_update ||
    requestData?.request_type === "UPDATE" ||
    requestData?.request_type === "EXISTING";

  const targetApprovalUrl = isUpdate
    ? "/approval?type=UPDATE"
    : "/approval?type=NEW";

  const handleBack = () => {
    navigate(targetApprovalUrl);
  };

  const handleViewPdf = async () => {
    // Buka tab terlebih dahulu agar tidak diblokir browser.
    const pdfWindow = window.open("about:blank", "_blank");

    if (!pdfWindow) {
      showAlert({
        type: "error",
        title: "PDF Tidak Dapat Dibuka",
        message: "Izinkan pop-up pada browser untuk membuka PDF.",
        confirmText: "Mengerti",
      });
      return;
    }

    try {
      const response = await fetch(getPdfUrl(id), {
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

      showAlert({
        type: "error",
        title: "Gagal Membuka PDF",
        message: err.message || "Terjadi kesalahan saat membuka PDF.",
        confirmText: "Mengerti",
      });
    }
  };

  // ==========================================
  // KONFIRMASI APPROVE
  // ==========================================

  const confirmApprove = () => {
    showAlert({
      type: "warning",
      title: "Setujui Pengajuan?",
      message:
        "Apakah kamu yakin ingin menyetujui pengajuan vendor ini? Pengajuan akan diteruskan ke tahap berikutnya.",
      confirmText: "Ya, Setujui",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => handleProcess("approve"),
    });
  };

  // ==========================================
  // KONFIRMASI REJECT
  // ==========================================

  const confirmReject = () => {
    if (!rejectReason.trim()) {
      showAlert({
        type: "error",
        title: "Alasan Penolakan Belum Diisi",
        message:
          "Mohon isi alasan penolakan terlebih dahulu sebelum melanjutkan.",
        confirmText: "Mengerti",
      });

      return;
    }

    showAlert({
      type: "warning",
      title: "Tolak Pengajuan Vendor?",
      message:
        "Apakah kamu yakin ingin menolak pengajuan vendor ini? Pengajuan akan dikembalikan kepada Requester beserta alasan penolakan.",
      confirmText: "Ya, Tolak Pengajuan",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => handleProcess("reject"),
    });
  };

  // ==========================================
  // KONFIRMASI CANCEL APPROVE
  // ==========================================

  const confirmCancelApprove = () => {
    if (!cancelReason.trim()) {
      showAlert({
        type: "error",
        title: "Alasan Pembatalan Belum Diisi",
        message:
          "Mohon isi alasan pembatalan approval terlebih dahulu agar role sebelumnya dapat mengetahui alasannya.",
        confirmText: "Mengerti",
      });

      return;
    }

    showAlert({
      type: "warning",
      title: "Batalkan Approval (Cancel Approve)?",
      message:
        "Apakah kamu yakin ingin membatalkan approval pengajuan vendor ini? Pengajuan akan di-rollback ke tahap sebelumnya beserta alasan pembatalan.",
      confirmText: "Ya, Cancel Approve",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => handleProcess("cancel_approve"),
    });
  };

  // ==========================================
  // AMBIL DETAIL REQUEST
  // ==========================================

  useEffect(() => {
    const fetchRequest = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API}/vendor-requests/${id}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Gagal mengambil data vendor.");
        }

        const requestData = result.data;

        console.log("TOP LEVEL DIFF DATA:", requestData.diff_data);
        console.log("DETAILS:", requestData.details);
        console.log(
          "REQUEST VENDOR DOCUMENTS:",
          requestData.request_vendor_documents,
        );
        if (!requestData) {
          throw new Error("Data pengajuan tidak ditemukan.");
        }

        setRequestData(requestData);
        console.log("===== DEBUG UPDATE VENDOR KADIV =====");

        console.log("REQUEST DATA:", requestData);

        console.log("VENDOR LAMA:", requestData.vendor);

        console.log("DETAILS:", requestData.details);

        console.log(
          "NEW DATA DETAIL:",
          requestData.details?.map((item) => item.new_data),
        );

        console.log("NEW DATA REQUEST:", requestData.new_data);

        console.log("=====================================");
        setCancelApproveInfo(requestData.cancel_approve_info || null);

        if (result.permissions) {
          setPermissions(result.permissions);
        }
      } catch (err) {
        console.error("Detail vendor:", err);
        setError(err.message || "Gagal mengambil data vendor.");
      } finally {
        setLoading(false);
      }
    };

    fetchRequest();
  }, [id, token]);

  // ==========================================
  // MASTER KATEGORI
  // ==========================================

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await fetch(`${API}/vendor-categories`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        if (!response.ok) {
          throw new Error("Gagal mengambil kategori.");
        }

        const result = await response.json();

        setCategories(
          Array.isArray(result)
            ? result
            : Array.isArray(result.data)
              ? result.data
              : [],
        );
      } catch (err) {
        console.error("Master kategori:", err);
        setCategories([]);
      }
    };

    fetchCategories();
  }, [token]);

  // ==========================================
  // MASTER PAYMENT TERM
  // ==========================================

  useEffect(() => {
    const fetchPaymentTerms = async () => {
      try {
        const response = await fetch(`${API}/payment-terms`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        if (!response.ok) {
          throw new Error("Gagal mengambil payment terms.");
        }

        const result = await response.json();

        setPaymentTerms(
          Array.isArray(result)
            ? result
            : Array.isArray(result.data)
              ? result.data
              : [],
        );
      } catch (err) {
        console.error("Master payment terms:", err);
        setPaymentTerms([]);
      }
    };

    fetchPaymentTerms();
  }, [token]);

  // ==========================================
  // MASTER ACCOUNTING DAN TAX
  // ==========================================

  useEffect(() => {
    const fetchMasterData = async () => {
      const fetchMaster = async (endpoint, setter) => {
        try {
          const response = await fetch(`${API}/${endpoint}`, {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          });

          if (!response.ok) {
            throw new Error(`Gagal mengambil ${endpoint}`);
          }

          const result = await response.json();

          setter(
            Array.isArray(result)
              ? result
              : Array.isArray(result.data)
                ? result.data
                : [],
          );
        } catch (err) {
          console.error(`Master ${endpoint}:`, err);
          setter([]);
        }
      };

      await Promise.all([
        fetchMaster("account-groups", setAccountGroups),
        fetchMaster("recon-accounts", setReconAccounts),
        fetchMaster("withholding-taxes", setWithholdingTaxes),
      ]);
    };

    fetchMasterData();
  }, [token]);

  // ==========================================
  // HELPER
  // ==========================================

  const value = (...values) => {
    const found = values.find(
      (item) => item !== null && item !== undefined && item !== "",
    );

    return found === undefined ? "" : found;
  };

  const showValue = (item) => {
    if (item === null || item === undefined || item === "") {
      return "-";
    }

    if (typeof item === "object") {
      return item.name ?? item.code ?? "-";
    }

    return String(item);
  };

  const getRelationName = (item) => {
    if (!item) return "";
    if (typeof item === "string") return item;

    return value(item.name, item.code, item.label);
  };

  // ==========================================
  // DATA REQUEST DAN VENDOR
  // ==========================================

  const detailRecords = Array.isArray(requestData?.details)
    ? requestData.details
    : [];

  const detailRecord = detailRecords[detailRecords.length - 1] || {};

  // Gabungkan new_data dari seluruh detail request.
  const detailNewData = detailRecords.reduce((result, detail) => {
    const data =
      detail?.new_data && typeof detail.new_data === "object"
        ? detail.new_data
        : {};

    return { ...result, ...data };
  }, {});

  const vendor = requestData?.vendor || {};

  const newData = {
    ...detailNewData,
    ...(requestData?.new_data && typeof requestData.new_data === "object"
      ? requestData.new_data
      : {}),
  };

  // New Vendor maupun Update Vendor harus membaca new_data.
  const displayVendor = {
    ...vendor,
    ...newData,
  };

  // ==========================================
  // DATA ACCOUNTING, TAX, DAN SAP
  // ==========================================

  const getMasterLabel = (items, id) => {
    if (id === null || id === undefined || id === "") return "";

    const found = items.find((item) => String(item.id) === String(id));

    if (!found) return "";

    return [found.code, found.name || found.description || found.label]
      .filter(Boolean)
      .join(" - ");
  };

  const accountGroupLabel = displayVendor.account_group_other
    ? `Other - ${displayVendor.account_group_other}`
    : value(
        getRelationName(displayVendor.account_group),
        getMasterLabel(accountGroups, displayVendor.account_group_id),
        displayVendor.account_group_name,
      );

  const reconAccountLabel = displayVendor.recon_account_other
    ? `Other - ${displayVendor.recon_account_other}`
    : value(
        getRelationName(displayVendor.recon_account),
        getMasterLabel(reconAccounts, displayVendor.recon_account_id),
        displayVendor.recon_account_name,
      );

  const rawWithholdingTaxIds =
    displayVendor.withholding_tax_ids ??
    displayVendor.withholdingTaxes?.map((item) => item.id) ??
    [];

  const withholdingTaxIds = Array.isArray(rawWithholdingTaxIds)
    ? rawWithholdingTaxIds
    : [];

  const withholdingTaxLabels = withholdingTaxIds
    .map((id) => {
      const found = withholdingTaxes.find(
        (item) => String(item.id) === String(id),
      );

      return found
        ? [found.code, found.name || found.description]
            .filter(Boolean)
            .join(" - ")
        : "";
    })
    .filter(Boolean);

  const vendorCode = value(
    displayVendor.vendor_code,
    vendor.vendor_code,
    requestData?.vendor_code,
  );

  const companyCodePurchOrg = value(
    displayVendor.company_code_purch_org,
    vendor.company_code_purch_org,
    "1200 / 1300 (All Comp. Code)",
  );

  const diffMap =
    requestData?.diff_data && typeof requestData.diff_data === "object"
      ? requestData.diff_data
      : detailRecord?.diff_data && typeof detailRecord.diff_data === "object"
        ? detailRecord.diff_data
        : {};

  // ==========================================
  // HELPER DOKUMEN
  // ==========================================

  const getDocumentPath = (document) =>
    document?.file_path ||
    document?.path ||
    document?.file ||
    document?.document_path ||
    document?.file_url ||
    document?.url ||
    "";

  const getDocumentUrl = (path) => getStorageUrl(path);

  const getFileName = (path) => {
    if (!path) return "";
    return String(path).split("/").pop();
  };

  // ==========================================
  // DATA BANK
  // ==========================================

  // Rekening dari vendor master (untuk pembanding Update Vendor)
  const originalBankAccounts = Array.isArray(vendor.bank_accounts)
    ? vendor.bank_accounts
    : Array.isArray(vendor.bankAccounts)
      ? vendor.bankAccounts
      : [];

  // ==========================================
  // RINGKASAN PERUBAHAN REKENING BANK
  // ==========================================

  const bankDiff = diffMap.bank_accounts || {};

  const oldBankList = Array.isArray(bankDiff.old) ? bankDiff.old : [];

  const newBankList = Array.isArray(bankDiff.new) ? bankDiff.new : [];

  const normalizeBankValue = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase();

  const bankChangeSummary = (() => {
    const unchanged = [];
    const changed = [];
    const added = [];
    const removed = [];

    const matchedNewIndexes = new Set();

    oldBankList.forEach((oldBank) => {
      const oldAccountNumber = normalizeBankValue(oldBank.account_number);

      // Cocokkan rekening berdasarkan nomor rekening.
      const newIndex = newBankList.findIndex(
        (newBank, index) =>
          !matchedNewIndexes.has(index) &&
          normalizeBankValue(newBank.account_number) === oldAccountNumber,
      );

      if (newIndex === -1) {
        removed.push(oldBank);
        return;
      }

      matchedNewIndexes.add(newIndex);

      const newBank = newBankList[newIndex];

      const fields = [
        "bank_name",
        "account_name",
        "account_number",
        "swift_code",
      ];

      const hasChanged = fields.some(
        (field) =>
          normalizeBankValue(oldBank[field]) !==
          normalizeBankValue(newBank[field]),
      );

      if (hasChanged) {
        changed.push({
          old: oldBank,
          new: newBank,
        });
      } else {
        unchanged.push(newBank);
      }
    });

    newBankList.forEach((newBank, index) => {
      if (!matchedNewIndexes.has(index)) {
        added.push(newBank);
      }
    });

    return {
      unchanged,
      changed,
      added,
      removed,
      documentsChanged: bankDiff.documents_changed === true,
    };
  })();

  const getBankChangeStatus = (bank) => {
    const accountNumber = normalizeBankValue(bank.account_number);

    const isAdded = bankChangeSummary.added.some(
      (item) => normalizeBankValue(item.account_number) === accountNumber,
    );

    if (isAdded) {
      return "DITAMBAHKAN";
    }

    const isChanged = bankChangeSummary.changed.some(
      (item) => normalizeBankValue(item.new.account_number) === accountNumber,
    );

    if (isChanged) {
      return "BERUBAH";
    }

    return "";
  };

  const hasBankDiff =
    Boolean(diffMap.bank_accounts) && typeof diffMap.bank_accounts === "object";

  const bankHasChanges =
    hasBankDiff &&
    (bankChangeSummary.changed.length > 0 ||
      bankChangeSummary.added.length > 0 ||
      bankChangeSummary.removed.length > 0 ||
      bankChangeSummary.documentsChanged);

  const stagedBankAccounts =
    [
      newData.staged_bank_accounts,
      requestData?.staged_bank_accounts,
      detailRecord?.staged_bank_accounts,
    ].find((items) => Array.isArray(items) && items.length > 0) || [];

  const requestBankAccounts =
    [
      newData.bank_accounts,
      newData.bankAccounts,
      detailRecord?.bank_accounts,
      requestData?.bank_accounts,
      requestData?.bankAccounts,
    ].find((items) => Array.isArray(items) && items.length > 0) || [];

  const bankAccounts = Array.isArray(bankDiff.new)
    ? bankDiff.new
    : stagedBankAccounts.length > 0
      ? stagedBankAccounts
      : requestBankAccounts.length > 0
        ? requestBankAccounts
        : originalBankAccounts;

  // ==========================================
  // SUMBER DOKUMEN
  // ==========================================

  const getDocumentArray = (...sources) => {
    for (const source of sources) {
      if (Array.isArray(source)) {
        return source;
      }
    }

    return [];
  };

  const originalDocuments = getDocumentArray(
    vendor.documents,
    vendor.vendor_documents,
    vendor.vendorDocuments,
  );

  const newDocuments = getDocumentArray(
    newData.documents,
    newData.vendor_documents,
    newData.vendorDocuments,
  );

  const requestDocuments = getDocumentArray(
    newData.request_vendor_documents,
    newData.documents,
    newData.vendor_documents,
    detailRecord?.request_vendor_documents,
    detailRecord?.documents,
    detailRecord?.vendor_documents,
    requestData?.request_vendor_documents,
    requestData?.documents,
    requestData?.vendor_documents,
  );

  const bankAccountDocuments = bankAccounts.flatMap((bank) => [
    ...(Array.isArray(bank.documents) ? bank.documents : []),
    ...(Array.isArray(bank.vendor_documents) ? bank.vendor_documents : []),
    ...(Array.isArray(bank.bank_documents) ? bank.bank_documents : []),
  ]);

  const deletedGeneralDocumentIds = new Set(
    (
      newData.general_document_ids_to_delete ||
      newData.delete_document_ids ||
      []
    ).map(Number),
  );

  const sourceDocuments = [
    ...originalDocuments,
    ...newDocuments,
    ...requestDocuments,
    ...bankAccountDocuments,
  ].filter((document, index, array) => {
    const documentKey = [
      document.id ?? "",
      document.bank_account_id ?? "",
      document.document_type ?? "",
      document.version ?? "",
      getDocumentPath(document),
    ].join("|");

    return (
      array.findIndex((item) => {
        const itemKey = [
          item.id ?? "",
          item.bank_account_id ?? "",
          item.document_type ?? "",
          item.version ?? "",
          getDocumentPath(item),
        ].join("|");

        return itemKey === documentKey;
      }) === index
    );
  });

  const documents = sourceDocuments.filter(
    (document) =>
      !deletedGeneralDocumentIds.has(Number(document.id)) &&
      (document.bank_account_id === null ||
        document.bank_account_id === undefined ||
        document.bank_account_id === "") &&
      String(document.document_type || "").toUpperCase() !== "REKENING" &&
      Boolean(getDocumentPath(document)),
  );

  // ==========================================
  // JENIS DOKUMEN UMUM YANG BERUBAH
  // ==========================================

  const deletedGeneralIds = new Set(
    (
      newData.general_document_ids_to_delete ||
      newData.delete_document_ids ||
      []
    ).map(Number),
  );

  const changedGeneralDocumentTypes = new Set();

  // Ambil jenis dokumen lama yang dihapus.
  sourceDocuments.forEach((document) => {
    if (deletedGeneralIds.has(Number(document.id))) {
      const type = String(document.document_type || "")
        .toUpperCase()
        .trim()
        .replaceAll(" ", "_")
        .replaceAll("-", "_");

      if (type && type !== "REKENING") {
        changedGeneralDocumentTypes.add(type);
      }
    }
  });

  // Ambil jenis dokumen baru yang diunggah pada request ini.
  sourceDocuments.forEach((document) => {
    if (
      Number(document.vendor_request_id) === Number(requestData?.id) &&
      document.bank_account_id == null
    ) {
      const type = String(document.document_type || "")
        .toUpperCase()
        .trim()
        .replaceAll(" ", "_")
        .replaceAll("-", "_");

      if (type && type !== "REKENING") {
        changedGeneralDocumentTypes.add(type);
      }
    }
  });

  // ==========================================
  // KATEGORI DAN SUBKATEGORI
  // ==========================================

  const vendorSubcategories =
    displayVendor.vendor_subcategories ??
    displayVendor.vendorSubcategories ??
    vendor.vendor_subcategories ??
    vendor.vendorSubcategories ??
    [];

  const buildCategoryRows = (items) => {
    if (!Array.isArray(items)) {
      return [];
    }

    const grouped = new Map();

    items.forEach((item) => {
      const categoryId =
        item.category_id ?? item.category?.id ?? item.vendor_category_id;

      const categoryMaster = categories.find(
        (categoryItem) => String(categoryItem.id) === String(categoryId),
      );

      const categoryOther = item.category_other ?? "";

      const rawCategory =
        categoryMaster?.category_desc ||
        categoryMaster?.name ||
        item.category?.category_desc ||
        item.category?.name ||
        item.vendor_category?.category_desc ||
        item.category_name ||
        item.kategori_name ||
        (typeof item.category === "string" ? item.category : "") ||
        "";

      const isOther =
        String(rawCategory).trim().toLowerCase() === "other" ||
        Boolean(categoryOther);

      const categoryLabel = isOther
        ? `Other - ${categoryOther || "-"}`
        : rawCategory ||
          (categoryId ? `Kategori ID: ${categoryId}` : "Lainnya");

      let subcategories = [];

      if (Array.isArray(item.subcategories)) {
        subcategories = item.subcategories.map((sub) =>
          typeof sub === "string"
            ? sub
            : sub.name || sub.subcategory || sub.subcategory_name,
        );
      } else if (Array.isArray(item.subcategory)) {
        subcategories = item.subcategory;
      } else if (item.subcategory) {
        subcategories = String(item.subcategory)
          .split(",")
          .map((sub) => sub.trim());
      }

      if (!grouped.has(categoryLabel)) {
        grouped.set(categoryLabel, new Set());
      }

      subcategories.filter(Boolean).forEach((sub) => {
        grouped.get(categoryLabel).add(sub);
      });
    });

    return Array.from(grouped.entries()).map(([category, subcategories]) => ({
      category,
      subcategories: Array.from(subcategories),
    }));
  };

  const categoryRows = buildCategoryRows(vendorSubcategories);

  const categoryChange = diffMap.vendor_subcategories || null;

  const oldCategorySource =
    categoryChange?.old_items ?? categoryChange?.old ?? [];

  const oldCategoryRows = buildCategoryRows(oldCategorySource);

  const hasCategoryChange = Boolean(categoryChange);

  // ==========================================
  // NAMA KATEGORI DAN PAYMENT TERM
  // ==========================================

  const selectedCategory = categories.find(
    (item) => String(item.id) === String(displayVendor.kategori_id),
  );

  const categoryName = value(
    getRelationName(displayVendor.kategori),
    getRelationName(displayVendor.category),
    displayVendor.kategori_name,
    selectedCategory?.name,
  );

  const selectedPaymentTerm = paymentTerms.find(
    (item) => String(item.id) === String(displayVendor.payment_term_id),
  );

  const paymentName = value(
    selectedPaymentTerm?.name,
    selectedPaymentTerm?.payment_term_name,
    selectedPaymentTerm?.description,
    displayVendor.payment_term_name,
    getRelationName(displayVendor.payment_term),
    getRelationName(displayVendor.paymentTerm),
  );

  const paymentCode =
    selectedPaymentTerm?.code ||
    selectedPaymentTerm?.payment_term_code ||
    displayVendor.payment_term?.code ||
    displayVendor.paymentTerm?.code ||
    "";

  const getPaymentTermLabel = (id) => {
    if (id === null || id === undefined || id === "") {
      return "-";
    }

    const term = paymentTerms.find((item) => String(item.id) === String(id));

    if (!term) {
      return `ID: ${id}`;
    }

    return [
      term.code || term.payment_term_code,
      term.name || term.payment_term_name || term.description,
    ]
      .filter(Boolean)
      .join(" - ");
  };

  const paymentOldValue =
    diffMap.payment_term_other?.old ??
    getPaymentTermLabel(diffMap.payment_term_id?.old);

  const categoryIsOther =
    String(categoryName).toLowerCase() === "other" ||
    Boolean(displayVendor.kategori_other);

  const paymentIsOther = String(paymentName).trim().toLowerCase() === "other";

  const currency =
    String(displayVendor.order_currency || "")
      .trim()
      .toUpperCase() === "OTHER"
      ? displayVendor.order_currency_other || "Other"
      : displayVendor.order_currency;

  const getBankDocuments = (bank) => {
    if (!bank) return [];

    const documents = [];

    const addDocuments = (items) => {
      if (!Array.isArray(items)) return;

      items.forEach((document) => {
        const path = getDocumentPath(document);

        if (
          path &&
          String(document.document_type || "").toUpperCase() === "REKENING"
        ) {
          documents.push(document);
        }
      });
    };

    // 1. Dokumen yang langsung menempel pada rekening.
    addDocuments(bank.documents);
    addDocuments(bank.vendor_documents);
    addDocuments(bank.bank_documents);

    const normalizeAccountNumber = (number) => String(number ?? "").trim();

    const accountNumber = normalizeAccountNumber(bank.account_number);

    // 2. Cari rekening staging/request yang nomor rekeningnya sama.
    const relatedBankAccounts = [
      ...stagedBankAccounts,
      ...requestBankAccounts,
    ].filter(
      (item) =>
        accountNumber &&
        normalizeAccountNumber(item.account_number) === accountNumber,
    );

    // 3. Kumpulkan semua ID rekening yang berhubungan.
    const bankIds = [
      bank.id,
      bank.source_bank_account_id,
      bank.bank_account_id,
      ...relatedBankAccounts.flatMap((item) => [
        item.id,
        item.source_bank_account_id,
        item.bank_account_id,
      ]),
    ]
      .filter((id) => id !== null && id !== undefined && id !== "")
      .map(String);

    const uniqueBankIds = [...new Set(bankIds)];

    // 4. Ambil dokumen yang menempel pada rekening staging.
    relatedBankAccounts.forEach((item) => {
      addDocuments(item.documents);
      addDocuments(item.vendor_documents);
      addDocuments(item.bank_documents);
    });

    // 5. Ambil dokumen berdasarkan ID rekening.
    addDocuments(
      sourceDocuments.filter((document) =>
        uniqueBankIds.includes(String(document.bank_account_id ?? "")),
      ),
    );

    const uniqueDocuments = documents.filter((document, index, array) => {
      const key = [
        document.id ?? "",
        document.bank_account_id ?? "",
        getDocumentPath(document),
      ].join("|");

      return (
        array.findIndex((item) => {
          const itemKey = [
            item.id ?? "",
            item.bank_account_id ?? "",
            getDocumentPath(item),
          ].join("|");

          return itemKey === key;
        }) === index
      );
    });

    console.log("===== DEBUG GET BANK DOCUMENTS =====");
    console.log("BANK:", bank);
    console.log("ACCOUNT NUMBER:", accountNumber);
    console.log("RELATED BANK ACCOUNTS:", relatedBankAccounts);
    console.log("BANK IDS:", uniqueBankIds);
    console.log("HASIL DOKUMEN BANK:", uniqueDocuments);
    console.log("====================================");

    return uniqueDocuments;
  };

  // DEBUG DOKUMEN REKENING BANK
  useEffect(() => {
    if (!requestData) return;

    console.log("========== DETAIL DOKUMEN BANK ==========");

    console.log(
      "NEW DATA BANK ACCOUNTS:",
      JSON.stringify(newData.bank_accounts, null, 2),
    );

    console.log(
      "DETAIL NEW DATA:",
      JSON.stringify(detailRecord.new_data, null, 2),
    );

    console.log("SOURCE DOCUMENTS:", JSON.stringify(sourceDocuments, null, 2));

    console.log(
      "STAGED BANK ACCOUNTS:",
      JSON.stringify(newData.staged_bank_accounts, null, 2),
    );

    console.log(
      "REQUEST DOCUMENTS:",
      JSON.stringify(requestData.documents, null, 2),
    );

    console.log(
      "REQUEST VENDOR DOCUMENTS:",
      JSON.stringify(requestData.vendor_documents, null, 2),
    );

    console.log("=========================================");
  }, [requestData]);

  // ==========================================
  // SETUJUI / TOLAK / CANCEL APPROVE
  // ==========================================

  const handleProcess = async (action) => {
    if (processing) return;

    const isReject = action === "reject";

    if (isReject && !rejectReason.trim()) {
      showAlert({
        type: "error",
        title: "Alasan Penolakan Wajib Diisi",
        message:
          "Mohon isi alasan penolakan terlebih dahulu sebelum menolak pengajuan vendor.",
        confirmText: "Mengerti",
      });

      return;
    }

    if (action === "cancel_approve" && !cancelReason.trim()) {
      showAlert({
        type: "error",
        title: "Alasan Pembatalan Wajib Diisi",
        message: "Mohon isi alasan pembatalan approval terlebih dahulu.",
        confirmText: "Mengerti",
      });

      return;
    }

    setProcessing(true);

    try {
      let endpoint = `${API}/vendor-requests/${id}/approve`;

      if (isReject) {
        endpoint = `${API}/vendor-requests/${id}/reject`;
      } else if (action === "cancel_approve") {
        endpoint = `${API}/vendor-requests/${id}/cancel-approve`;
      }

      const body = isReject
        ? {
            rejection_reason: rejectReason.trim(),
          }
        : action === "cancel_approve"
          ? {
              reason: cancelReason.trim(),
              cancellation_reason: cancelReason.trim(),
            }
          : {};

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            Object.values(result.errors || {})
              .flat()
              .join("\n") ||
            "Gagal memproses pengajuan vendor.",
        );
      }

      showAlert({
        type: "success",
        title: isReject
          ? "Pengajuan Berhasil Ditolak"
          : action === "cancel_approve"
            ? "Approval Berhasil Dibatalkan"
            : "Pengajuan Berhasil Disetujui",
        message:
          result.message ||
          (isReject
            ? "Pengajuan vendor telah ditolak dan dikembalikan kepada Requester."
            : action === "cancel_approve"
              ? "Approval dibatalkan dan pengajuan di-rollback ke tahap sebelumnya."
              : "Pengajuan vendor berhasil disetujui dan diteruskan ke tahap berikutnya."),
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (err) {
      console.error("Proses Kadiv:", err);

      showAlert({
        type: "error",
        title: "Gagal Memproses Pengajuan",
        message:
          err.message || "Terjadi kesalahan saat memproses pengajuan vendor.",
        confirmText: "Mengerti",
      });
    } finally {
      setProcessing(false);
    }
  };

  // ==========================================
  // ROLE DAN PERMISSION
  // ==========================================

  let storedUser = {};

  try {
    storedUser = JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    storedUser = {};
  }

  const userRole = String(storedUser?.role || storedUser?.role_name || "")
    .toUpperCase()
    .trim();

  const isAdmin =
    userRole === "ADMIN" ||
    storedUser?.is_admin === true ||
    permissions.is_admin;

  const reqStage = String(requestData?.current_stage || "").toUpperCase();

  const showCancelApproveInfo =
    Boolean(cancelApproveInfo) &&
    String(requestData?.status || "").toUpperCase() === "CANCEL_APPROVE" &&
    ((userRole === "ASISTEN_KADIV" && reqStage === "ASISTEN_KADIV") ||
      (userRole === "KADIV" && reqStage === "KADIV"));

  const canApprove =
    (permissions.can_approve || isAdmin) &&
    (isAdmin ||
      (userRole === "ASISTEN_KADIV" && reqStage === "ASISTEN_KADIV") ||
      (userRole === "KADIV" && reqStage === "KADIV")) &&
    ["ASISTEN_KADIV", "KADIV"].includes(reqStage) &&
    [
      "PENDING_L1",
      "PENDING_L2",
      "PENDING",
      "UNDER REVIEW",
      "CANCEL_APPROVE",
    ].includes(String(requestData?.status || "").toUpperCase());

  // ==========================================
  // KOMPONEN FIELD READ-ONLY
  // ==========================================

  const Field = ({
    label,
    children,
    full = false,
    fieldKey = null,
    oldValue,
  }) => {
    const diff = fieldKey ? diffMap[fieldKey] : null;

    const hasDiff = diff !== null && diff !== undefined;

    const previousValue = oldValue !== undefined ? oldValue : diff?.old;

    return (
      <div
        className={`${full ? "col-12" : "col-md-6"} procurement-detail-field ${
          hasDiff ? "field-has-diff" : ""
        }`}
      >
        <label className="procurement-detail-label">
          {label}

          {hasDiff && <span className="field-diff-badge">BERUBAH</span>}
        </label>

        {children}

        {hasDiff && previousValue !== undefined && (
          <div className="field-old-hint">
            Sebelumnya: <span>{showValue(previousValue)}</span>
          </div>
        )}
      </div>
    );
  };

  const Input = ({ label, data, fieldKey = null, full = false, oldValue }) => (
    <Field label={label} full={full} fieldKey={fieldKey} oldValue={oldValue}>
      <input
        type="text"
        className="procurement-detail-input"
        value={showValue(data)}
        readOnly
      />
    </Field>
  );

  const TextArea = ({ label, data, fieldKey = null }) => (
    <Field label={label} full fieldKey={fieldKey}>
      <textarea
        className="procurement-detail-input procurement-detail-textarea"
        rows={3}
        value={showValue(data)}
        readOnly
      />
    </Field>
  );

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <div className="procurement-detail-page">
        <div className="procurement-detail-card">
          <div className="procurement-detail-loading">
            Memuat data vendor...
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // ERROR
  // ==========================================

  if (error || !requestData) {
    return (
      <div className="procurement-detail-page">
        <div className="procurement-detail-card">
          <div className="alert alert-danger">
            {error || "Data vendor tidak ditemukan."}
          </div>

          <button
            type="button"
            className="procurement-detail-cancel"
            onClick={() => navigate(targetApprovalUrl)}
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="procurement-detail-page kadiv-detail-page">
      <div className="procurement-detail-card">
        {/* HEADER */}

        <div className="procurement-detail-header">
          <h4>Detail Pengajuan Vendor</h4>

          <p>
            {displayVendor.nama_perusahaan ||
              "Periksa data vendor sebelum menyetujui"}
          </p>
        </div>

        {/* STATUS DAN TAHAP */}

        <div className="procurement-request-info">
          <div className="procurement-request-item">
            <span className="procurement-request-label">Status</span>

            <span className="procurement-request-value">
              {requestData.status || "-"}
            </span>
          </div>

          <div className="procurement-request-item">
            <span className="procurement-request-label">Tahap</span>

            <span className="procurement-request-value">
              {requestData.current_stage || "-"}
            </span>
          </div>
        </div>

        {/* INFORMASI CANCEL APPROVE */}

        {showCancelApproveInfo && (
          <div className="cancel-approve-alert">
            <div className="cancel-approve-icon">!</div>

            <div className="cancel-approve-content">
              <h5>Pengajuan Perlu Perbaikan</h5>

              <p className="cancel-approve-description">
                Pengajuan vendor dikembalikan untuk diperbaiki. Silakan periksa
                dan lengkapi kembali data pengajuan.
              </p>

              <div className="cancel-approve-details">
                <div>
                  <span>Tahap Pembatalan</span>
                  <strong>{cancelApproveInfo.stage_label || "-"}</strong>
                </div>

                <div>
                  <span>Dibatalkan oleh</span>
                  <strong>{cancelApproveInfo.name || "-"}</strong>
                </div>
              </div>

              <div className="cancel-approve-reason">
                <span>Alasan Pembatalan</span>
                <p>
                  {cancelApproveInfo.reason || "Tidak ada alasan pembatalan."}
                </p>
              </div>

              {cancelApproveInfo.acted_at && (
                <small className="cancel-approve-time">
                  Waktu pembatalan:{" "}
                  {new Date(cancelApproveInfo.acted_at).toLocaleString("id-ID")}
                </small>
              )}
            </div>
          </div>
        )}

        {/* FORM READ-ONLY */}

        <div className="procurement-detail-form">
          {/* ======================================
              DATA PERUSAHAAN
          ====================================== */}

          <div className="procurement-section">
            <div className="kadiv-company-section-header">
              <div>
                <h5 className="procurement-section-title">Data Perusahaan</h5>

                <p className="procurement-section-description">
                  Informasi utama perusahaan vendor
                </p>
              </div>

              <button
                type="button"
                onClick={handleViewPdf}
                className="kadiv-view-pdf-button"
              >
                <i className="bi bi-file-earmark-pdf-fill"></i>
                <span>Lihat PDF</span>
              </button>
            </div>

            <div className="row procurement-detail-row">
              <Input
                label="Nama Perusahaan"
                data={displayVendor.nama_perusahaan}
                fieldKey="nama_perusahaan"
              />

              <Input
                label="Search Term"
                data={displayVendor.search_term}
                fieldKey="search_term"
              />

              <Input label="City" data={displayVendor.city} fieldKey="city" />

              <Input
                label="Postal Code"
                data={displayVendor.postal_code}
                fieldKey="postal_code"
              />

              <Input
                label="Country"
                data={displayVendor.country}
                fieldKey="country"
              />

              <Input
                label="Telephone / Nomor Telepon"
                data={displayVendor.phone}
                fieldKey="phone"
              />

              <Input
                label="Mobile Phone"
                data={displayVendor.mobile_phone}
                fieldKey="mobile_phone"
              />

              <Input label="Fax" data={displayVendor.fax} fieldKey="fax" />

              <Input
                label="Contact Person"
                data={displayVendor.pic_vendor}
                fieldKey="pic_vendor"
              />

              <Input
                label="Email"
                data={displayVendor.email}
                fieldKey="email"
              />

              <TextArea
                label="Street Address"
                data={displayVendor.address}
                fieldKey="address"
              />
            </div>
          </div>

          {/* ======================================
              REQUESTER
          ====================================== */}

          <div className="procurement-section">
            <h5 className="procurement-section-title">Requester</h5>

            <p className="procurement-section-description">
              Informasi requester dan klasifikasi vendor
            </p>

            <div className="row procurement-detail-row">
              <Input label="NPWP" data={displayVendor.npwp} fieldKey="npwp" />

              <Input
                label="Business Type"
                data={displayVendor.business_type}
                fieldKey="business_type"
              />

              <Input
                label="Company Code / Purchasing Organization"
                data="1200 / 1300 (All Comp. Code)"
              />

              <Input
                label="Due Date Payment"
                data={
                  paymentIsOther
                    ? `Other - ${displayVendor.payment_term_other || "-"}`
                    : [paymentCode, paymentName].filter(Boolean).join(" - ") ||
                      "-"
                }
                fieldKey={
                  diffMap.payment_term_id
                    ? "payment_term_id"
                    : diffMap.payment_term_other
                      ? "payment_term_other"
                      : null
                }
                oldValue={paymentOldValue}
              />

              <Input
                label="Order Currency"
                data={currency}
                fieldKey="order_currency"
              />
            </div>

            {/* TABEL KATEGORI DAN SUBKATEGORI */}

            <div className="kadiv-category-section">
              <h6 className="kadiv-subsection-title">
                Kategori dan Subkategori Vendor
                {hasCategoryChange && (
                  <span className="field-diff-badge">BERUBAH</span>
                )}
              </h6>

              {hasCategoryChange && (
                <div className="field-old-hint">
                  <strong>Kategori Sebelumnya:</strong>

                  {oldCategoryRows.length > 0 ? (
                    <ul>
                      {oldCategoryRows.map((item, index) => (
                        <li key={`old-category-${index}`}>
                          {item.category}
                          {item.subcategories.length > 0 &&
                            ` - ${item.subcategories.join(", ")}`}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span> Data kategori sebelumnya tidak tersedia.</span>
                  )}
                </div>
              )}

              <p className="procurement-section-description">
                {hasCategoryChange
                  ? "Kategori dan subkategori terbaru yang diajukan Requester."
                  : "Kategori dan subkategori vendor saat ini."}
              </p>

              {categoryRows.length > 0 ? (
                <div className="kadiv-category-table-wrapper">
                  <table className="kadiv-category-table">
                    <thead>
                      <tr>
                        <th style={{ width: "40%" }}>Kategori Utama</th>
                        <th>Subkategori</th>
                      </tr>
                    </thead>

                    <tbody>
                      {categoryRows.map((item, index) => (
                        <tr key={`${item.category}-${index}`}>
                          <td>{item.category}</td>

                          <td>
                            {item.subcategories.length > 0 ? (
                              <div className="kadiv-subcategory-list">
                                {item.subcategories.map(
                                  (subcategory, subIndex) => (
                                    <span
                                      className="kadiv-subcategory-badge"
                                      key={`${subcategory}-${subIndex}`}
                                    >
                                      {subcategory}
                                    </span>
                                  ),
                                )}
                              </div>
                            ) : (
                              "-"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="kadiv-category-empty">
                  Belum ada kategori dan subkategori.
                </div>
              )}
            </div>
          </div>

          {/* ======================================
    ACCOUNTING
====================================== */}

          <div className="procurement-section">
            <h5 className="procurement-section-title">Accounting</h5>

            <p className="procurement-section-description">
              Informasi account group dan reconciliation account vendor.
            </p>

            <div className="row procurement-detail-row">
              <Input
                label="Account Group"
                data={accountGroupLabel}
                fieldKey="account_group_id"
              />

              <Input
                label="Recon Account"
                data={reconAccountLabel}
                fieldKey="recon_account_id"
              />

              <Input
                label="Payment Method"
                data={displayVendor.payment_method}
                fieldKey="payment_method"
              />
            </div>
          </div>

          {/* ======================================
    TAX
====================================== */}

          <div className="procurement-section">
            <h5 className="procurement-section-title">Tax</h5>

            <p className="procurement-section-description">
              Informasi withholding tax vendor.
            </p>

            <div className="row procurement-detail-row">
              <TextArea
                label="Withholding Tax"
                data={
                  withholdingTaxLabels.length > 0
                    ? withholdingTaxLabels.join(", ")
                    : ""
                }
                fieldKey="withholding_tax_ids"
              />
            </div>
          </div>

          {/* ======================================
    SAP
====================================== */}

          <div className="procurement-section">
            <h5 className="procurement-section-title">SAP</h5>

            <p className="procurement-section-description">
              Informasi kode vendor dan company code untuk integrasi SAP.
            </p>

            <div className="row procurement-detail-row">
              <Input
                label="Company Code / Purchasing Organization"
                data={companyCodePurchOrg}
                fieldKey="company_code_purch_org"
              />

              <Input
                label="Vendor Code SAP"
                data={vendorCode}
                fieldKey="vendor_code"
              />
            </div>
          </div>

          {/* ======================================
              DATA BANK
          ====================================== */}

          <div className="procurement-section kadiv-bank-section">
            <div className="kadiv-bank-section-heading">
              <div>
                <h5 className="procurement-section-title">
                  Data Bank
                  {bankHasChanges && (
                    <span className="field-diff-badge">BERUBAH</span>
                  )}
                </h5>

                <p className="procurement-section-description">
                  Informasi rekening bank vendor.
                </p>
              </div>
            </div>

            {isUpdate && bankHasChanges && (
              <div className="kadiv-bank-change-summary">
                <div className="kadiv-bank-summary-header">
                  <div>
                    <h6>Ringkasan Perubahan Rekening</h6>
                    <p>Perubahan rekening yang diajukan oleh Requester</p>
                  </div>

                  <span className="kadiv-bank-summary-total">
                    {bankChangeSummary.changed.length +
                      bankChangeSummary.added.length +
                      bankChangeSummary.removed.length}{" "}
                    perubahan
                  </span>
                </div>

                <div className="kadiv-bank-summary-counts">
                  <div>
                    <strong>{bankChangeSummary.changed.length}</strong>
                    <span>Diubah</span>
                  </div>

                  <div>
                    <strong>{bankChangeSummary.added.length}</strong>
                    <span>Ditambahkan</span>
                  </div>

                  <div>
                    <strong>{bankChangeSummary.removed.length}</strong>
                    <span>Dihapus</span>
                  </div>

                  <div>
                    <strong>{bankChangeSummary.unchanged.length}</strong>
                    <span>Tetap</span>
                  </div>
                </div>

                {bankChangeSummary.documentsChanged && (
                  <div className="kadiv-bank-document-notice">
                    <span>!</span>
                    <strong className="field-diff-badge">BERUBAH</strong>
                    Dokumen rekening mengalami perubahan.
                  </div>
                )}

                <details className="kadiv-bank-summary-details">
                  <summary>Lihat detail perubahan rekening</summary>

                  <div className="kadiv-bank-summary-content">
                    {/* REKENING DIUBAH */}
                    {bankChangeSummary.changed.map((item, index) => (
                      <div
                        className="kadiv-bank-change-item"
                        key={`changed-${index}`}
                      >
                        <span className="kadiv-bank-change-status changed">
                          Diubah
                        </span>

                        <div className="kadiv-bank-change-comparison">
                          <div>
                            <small>Sebelumnya</small>
                            <strong>{showValue(item.old.bank_name)}</strong>
                            <span>{showValue(item.old.account_number)}</span>
                            <span>
                              Pemilik: {showValue(item.old.account_name)}
                            </span>
                          </div>

                          <div className="kadiv-bank-change-arrow">→</div>

                          <div>
                            <small>Menjadi</small>
                            <strong>{showValue(item.new.bank_name)}</strong>
                            <span>{showValue(item.new.account_number)}</span>
                            <span>
                              Pemilik: {showValue(item.new.account_name)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* REKENING DITAMBAHKAN */}
                    {bankChangeSummary.added.map((bank, index) => (
                      <div
                        className="kadiv-bank-change-item"
                        key={`added-${index}`}
                      >
                        <span className="kadiv-bank-change-status added">
                          Ditambahkan
                        </span>

                        <strong>{showValue(bank.bank_name)}</strong>
                        <span>
                          Nomor Rekening: {showValue(bank.account_number)}
                        </span>
                        <span>Pemilik: {showValue(bank.account_name)}</span>
                      </div>
                    ))}

                    {/* REKENING DIHAPUS */}
                    {bankChangeSummary.removed.map((bank, index) => (
                      <div
                        className="kadiv-bank-change-item"
                        key={`removed-${index}`}
                      >
                        <span className="kadiv-bank-change-status removed">
                          Dihapus
                        </span>

                        <strong>{showValue(bank.bank_name)}</strong>
                        <span>
                          Nomor Rekening: {showValue(bank.account_number)}
                        </span>
                        <span>Pemilik: {showValue(bank.account_name)}</span>
                      </div>
                    ))}

                    {/* TIDAK BERUBAH */}
                    {bankChangeSummary.unchanged.length > 0 && (
                      <div className="kadiv-bank-unchanged">
                        <strong>Rekening tidak berubah:</strong>

                        {bankChangeSummary.unchanged.map((bank, index) => (
                          <span key={`unchanged-${index}`}>
                            {bank.bank_name} - {bank.account_number}
                          </span>
                        ))}
                      </div>
                    )}

                    {bankChangeSummary.changed.length === 0 &&
                      bankChangeSummary.added.length === 0 &&
                      bankChangeSummary.removed.length === 0 && (
                        <p className="kadiv-bank-no-change">
                          Tidak terdapat perubahan data rekening.
                        </p>
                      )}
                  </div>
                </details>
              </div>
            )}
            {bankAccounts.length > 0 ? (
              <div className="kadiv-bank-account-list">
                {bankAccounts.map((bank, index) => {
                  const bankDocuments = getBankDocuments(bank);

                  return (
                    <div
                      className="kadiv-bank-account-card"
                      key={bank.id ?? `bank-${index}`}
                    >
                      {/* HEADER REKENING */}

                      <div className="kadiv-bank-card-heading">
                        <div className="kadiv-bank-card-title-wrap">
                          <div className="kadiv-bank-card-icon">
                            <svg
                              width="22"
                              height="22"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M3 10h18" />
                              <path d="M5 10v9" />
                              <path d="M9 10v9" />
                              <path d="M15 10v9" />
                              <path d="M19 10v9" />
                              <path d="M3 21h18" />
                              <path d="m12 3 9 5H3l9-5Z" />
                            </svg>
                          </div>

                          <div>
                            <h6 className="kadiv-bank-card-title">
                              Rekening Bank {String(index + 1).padStart(2, "0")}
                              {getBankChangeStatus(bank) && (
                                <span className="field-diff-badge">
                                  {getBankChangeStatus(bank)}
                                </span>
                              )}
                            </h6>

                            <p className="kadiv-bank-card-subtitle">
                              Informasi rekening vendor
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="kadiv-bank-card-divider" />

                      {/* DETAIL REKENING */}

                      <div className="row kadiv-bank-fields-row">
                        <div className="col-md-6 col-lg-3 procurement-detail-field">
                          <label className="procurement-detail-label">
                            Nama Bank
                          </label>

                          <input
                            type="text"
                            className="procurement-detail-input kadiv-bank-input"
                            value={showValue(
                              bank.bank_name ?? bank.nama_bank ?? bank.bank,
                            )}
                            readOnly
                          />
                        </div>

                        <div className="col-md-6 col-lg-3 procurement-detail-field">
                          <label className="procurement-detail-label">
                            Nomor Rekening
                          </label>

                          <input
                            type="text"
                            className="procurement-detail-input kadiv-bank-input"
                            value={showValue(
                              bank.account_number ??
                                bank.rekening ??
                                bank.nomor_rekening,
                            )}
                            readOnly
                          />
                        </div>

                        <div className="col-md-6 col-lg-3 procurement-detail-field">
                          <label className="procurement-detail-label">
                            Nama Pemilik Rekening
                          </label>

                          <input
                            type="text"
                            className="procurement-detail-input kadiv-bank-input"
                            value={showValue(
                              bank.account_name ??
                                bank.beneficiary ??
                                bank.benificiary ??
                                bank.nama_pemilik,
                            )}
                            readOnly
                          />
                        </div>

                        <div className="col-md-6 col-lg-3 procurement-detail-field">
                          <label className="procurement-detail-label">
                            Swift Code
                          </label>

                          <input
                            type="text"
                            className="procurement-detail-input kadiv-bank-input"
                            value={showValue(bank.swift_code ?? bank.swift)}
                            readOnly
                          />
                        </div>
                      </div>

                      {/* DOKUMEN REKENING BANK */}

                      <div className="kadiv-bank-documents">
                        <h6 className="kadiv-bank-documents-title">
                          Dokumen Rekening Bank
                        </h6>

                        {bankDocuments.length > 0 ? (
                          <div className="kadiv-bank-documents-list">
                            {bankDocuments.map((document, documentIndex) => {
                              const path = getDocumentPath(document);

                              return (
                                <div
                                  className="procurement-existing-file"
                                  key={
                                    document.id ??
                                    `bank-doc-${index}-${documentIndex}`
                                  }
                                >
                                  <span
                                    className="procurement-existing-file-name"
                                    title={getFileName(path)}
                                  >
                                    {getFileName(path)}
                                  </span>

                                  <a
                                    href={getDocumentUrl(path)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="procurement-view-file"
                                  >
                                    Lihat Dokumen
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="kadiv-bank-no-document">
                            Belum ada dokumen rekening untuk bank ini.
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="kadiv-bank-empty">
                Belum ada data rekening bank.
              </div>
            )}
          </div>

          {/* ======================================
              DOKUMEN VENDOR
          ====================================== */}

          <div className="procurement-document-section">
            <h5 className="procurement-section-title">Upload Dokumen</h5>

            <p className="procurement-section-description">
              Dokumen pendukung vendor yang sudah diunggah.
            </p>

            <VendorDocumentsList
              documents={documents}
              getUrl={getDocumentUrl}
              changedTypes={
                requestData?.request_type === "UPDATE"
                  ? [...changedGeneralDocumentTypes]
                  : []
              }
            />
          </div>
        </div>

        {/* ======================================
            FORM ALASAN PENOLAKAN
        ====================================== */}

        {!isRequesterView && showRejectForm && (
          <div className="kadiv-reject-panel">
            <label htmlFor="rejectReason">
              Alasan Penolakan <span className="text-danger">*</span>
            </label>

            <textarea
              id="rejectReason"
              className="procurement-detail-input procurement-detail-textarea"
              rows={4}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Jelaskan alasan pengajuan vendor ditolak..."
              disabled={processing}
            />

            <div className="kadiv-reject-actions">
              <button
                type="button"
                className="procurement-detail-cancel"
                disabled={processing}
                onClick={() => {
                  setShowRejectForm(false);
                  setRejectReason("");
                }}
              >
                Batal
              </button>

              <button
                type="button"
                className="kadiv-reject-confirm"
                disabled={processing}
                onClick={confirmReject}
              >
                {processing ? "Memproses..." : "Konfirmasi Penolakan"}
              </button>
            </div>
          </div>
        )}

        {/* ======================================
            FORM CANCEL APPROVE
        ====================================== */}

        {!isRequesterView && !isUpdate && showCancelForm && (
          <div className="kadiv-reject-panel account-cancel-form">
            <label htmlFor="cancelReason">
              Alasan Pembatalan Approval (Cancel Approve){" "}
              <span className="text-danger">*</span>
            </label>

            <p className="account-section-description">
              Pengajuan akan di-rollback ke tahap sebelumnya beserta alasan
              pembatalan ini agar dapat diperbaiki.
            </p>

            <textarea
              id="cancelReason"
              className="procurement-detail-input procurement-detail-textarea"
              rows={4}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Tuliskan alasan pembatalan approval secara jelas..."
              disabled={processing}
            />

            <div className="kadiv-reject-actions">
              <button
                type="button"
                className="procurement-detail-cancel"
                disabled={processing}
                onClick={() => {
                  setShowCancelForm(false);
                  setCancelReason("");
                }}
              >
                Batal
              </button>

              <button
                type="button"
                className="kadiv-cancel-approve-button"
                disabled={processing || !cancelReason.trim()}
                onClick={confirmCancelApprove}
              >
                {processing ? "Memproses..." : "Konfirmasi Cancel Approve"}
              </button>
            </div>
          </div>
        )}

        {/* ======================================
            ACTION BUTTONS
        ====================================== */}

        <div className="procurement-detail-actions">
          <button
            type="button"
            className="procurement-detail-cancel"
            disabled={processing}
            onClick={handleBack}
          >
            Kembali
          </button>

          {!isRequesterView &&
            canApprove &&
            !showRejectForm &&
            !showCancelForm && (
              <>
                <button
                  type="button"
                  className="kadiv-reject-button"
                  disabled={processing}
                  onClick={() => {
                    setRejectReason("");
                    setShowRejectForm(true);
                    setShowCancelForm(false);
                  }}
                >
                  Reject
                </button>

                {!isUpdate && (
                  <button
                    type="button"
                    className="kadiv-cancel-approve-button"
                    disabled={processing}
                    onClick={() => {
                      setCancelReason("");
                      setShowCancelForm(true);
                      setShowRejectForm(false);
                    }}
                  >
                    Cancel Approve
                  </button>
                )}

                <button
                  type="button"
                  className="kadiv-approve-button"
                  disabled={processing}
                  onClick={confirmApprove}
                >
                  {processing ? "Memproses..." : "Approve"}
                </button>
              </>
            )}
        </div>
      </div>

      {/* ======================================
          CUSTOM ALERT MODAL
      ====================================== */}

      <AlertModal
        isOpen={modal.open}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText}
        cancelText={modal.cancelText}
        showCancel={modal.showCancel}
        isLoading={processing}
        onConfirm={handleModalConfirm}
        onCancel={closeModal}
      />
    </div>
  );
}

export default KadivDetail;
