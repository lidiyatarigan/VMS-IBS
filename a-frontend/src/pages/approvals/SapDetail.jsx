import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./SapDetail.css";
import { API_BASE_URL, getStorageUrl, getAuthHeaders } from "../../api/config";
import { AlertModal } from "../../components/common/AlertModal";
import VendorDocumentsList from "../../components/vendors/VendorDocumentsList";

/* =========================================================
   HELPER
========================================================= */

const getDocumentPath = (document) =>
  document?.file_path ||
  document?.path ||
  document?.file ||
  document?.document_path ||
  null;

const showValue = (value) => {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (typeof value === "object") {
    return (
      value.name ||
      value.bank_name ||
      value.account_name ||
      value.account_number ||
      value.code ||
      "-"
    );
  }

  return String(value);
};

const formatDocumentName = (value = "") =>
  String(value)
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const parseArray = (value) => {
  if (Array.isArray(value)) return value;

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
};

const parseObject = (value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }

  return {};
};

const getLatestDocuments = (documents = []) => {
  if (!Array.isArray(documents)) return [];

  return documents
    .filter((document) => !document.bank_account_id)
    .filter((document) => getDocumentPath(document))
    .sort((a, b) => {
      const typeA = String(a.document_type || a.type || "");
      const typeB = String(b.document_type || b.type || "");

      return (
        typeA.localeCompare(typeB) ||
        Number(b.version || 0) - Number(a.version || 0)
      );
    });
};

const getBankDocuments = (bank, allDocuments = []) => {
  const bankId = bank?.id ?? bank?.bank_account_id;

  // Dokumen yang sudah melekat langsung pada rekening
  const embeddedDocuments = parseArray(bank?.documents);

  // Dokumen yang terhubung melalui bank_account_id
  const relatedDocuments = allDocuments.filter((document) => {
    const documentBankId =
      document?.bank_account_id ??
      document?.bank_account?.id ??
      document?.bankAccount?.id;

    return (
      documentBankId != null &&
      bankId != null &&
      String(documentBankId) === String(bankId)
    );
  });

  const combined = [...embeddedDocuments, ...relatedDocuments];

  // Hilangkan dokumen duplikat
  return combined
    .filter(
      (document, index, array) =>
        array.findIndex((item) => {
          if (document.id && item.id) {
            return String(document.id) === String(item.id);
          }

          return (
            getDocumentPath(document) &&
            getDocumentPath(document) === getDocumentPath(item)
          );
        }) === index,
    )
    .filter((document) => getDocumentPath(document));
};

/* =========================================================
   CATEGORY
========================================================= */

const getCategoryRows = (data) => {
  const rows = parseArray(
    data?.vendor_subcategories ||
      data?.vendorSubcategories ||
      data?.subcategories,
  );

  if (rows.length === 0) {
    const categoryName =
      data?.kategori?.category_desc ||
      data?.kategori?.name ||
      data?.kategori?.category_name ||
      data?.kategori_other ||
      (data?.kategori_id ? `Kategori ID: ${data.kategori_id}` : null);

    if (categoryName) {
      return [
        {
          id: "main-category",
          categoryName,
          subcategories: [],
        },
      ];
    }

    return [];
  }

  return rows.map((item, index) => {
    const category =
      item.category || item.vendor_category || item.vendorCategory || {};

    const categoryOther = item.category_other || data?.kategori_other || "";

    const rawCategoryName =
      item.category_name ||
      item.category?.category_desc ||
      item.vendor_category?.category_desc ||
      item.vendorCategory?.category_desc ||
      category.category_desc ||
      category.name ||
      category.category_name ||
      item.category_desc ||
      data?.kategori?.category_desc ||
      data?.kategori?.name ||
      "";

    const isOther =
      String(rawCategoryName).trim().toLowerCase() === "other" ||
      Boolean(categoryOther);

    const categoryName = isOther
      ? `Other - ${categoryOther || "-"}`
      : rawCategoryName ||
        (item.category_id
          ? `Kategori ID: ${item.category_id}`
          : data?.kategori_id
            ? `Kategori ID: ${data.kategori_id}`
            : "-");

    let subcategories = [];

    if (Array.isArray(item.subcategories)) {
      subcategories = item.subcategories
        .map((sub) =>
          typeof sub === "string"
            ? sub
            : sub.name || sub.subcategory || sub.subcategory_name,
        )
        .filter(Boolean);
    } else if (Array.isArray(item.subcategory)) {
      subcategories = item.subcategory;
    } else if (item.subcategory) {
      subcategories = String(item.subcategory)
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    }

    return {
      id: item.id ?? `${item.category_id || "category"}-${index}`,
      categoryName,
      subcategories,
    };
  });
};

const formatCategorySummary = (rows = []) => {
  if (!rows.length) return "-";

  return rows
    .map((item) => {
      const subcategories =
        item.subcategories?.length > 0
          ? ` (${item.subcategories.join(", ")})`
          : "";

      return `${item.categoryName}${subcategories}`;
    })
    .join(", ");
};

/* =========================================================
   RELATION LABEL
========================================================= */

const getRelationLabel = (relation, fallbackId, otherValue, fallbackName) => {
  const relationName =
    relation?.name ||
    relation?.description ||
    relation?.account_name ||
    relation?.category_desc ||
    relation?.payment_term_name ||
    fallbackName ||
    "";

  const relationCode = relation?.code || relation?.account_code || "";

  const isOther =
    String(relationName).trim().toLowerCase() === "other" ||
    (!relation && !fallbackName && !fallbackId && Boolean(otherValue));

  if (isOther) {
    return `Other - ${otherValue || "-"}`;
  }

  if (relationCode && relationName) {
    return `${relationCode} - ${relationName}`;
  }

  if (relationName) {
    return relationName;
  }

  if (relationCode) {
    return relationCode;
  }

  if (fallbackId !== null && fallbackId !== undefined && fallbackId !== "") {
    return `ID: ${fallbackId}`;
  }

  if (otherValue) {
    return `Other - ${otherValue}`;
  }

  return "-";
};

/* =========================================================
   WITHHOLDING TAX
========================================================= */

const getTaxRows = (data) => {
  const taxes = parseArray(data?.withholding_taxes || data?.withholdingTaxes);

  if (taxes.length > 0) {
    return taxes.map((tax, index) => {
      if (typeof tax === "string" || typeof tax === "number") {
        return {
          id: tax,
          name: `Tax ID: ${tax}`,
        };
      }

      return {
        id: tax.id ?? index,
        name:
          tax.name ||
          tax.description ||
          tax.tax_code ||
          tax.code ||
          `Tax ID: ${tax.id}`,
      };
    });
  }

  const ids = parseArray(data?.withholding_tax_ids);

  return ids.map((id) => ({
    id,
    name: `Tax ID: ${id}`,
  }));
};

/* =========================================================
   COMPONENT
========================================================= */

function SapDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [vendorCode, setVendorCode] = useState("");

  const [permissions, setPermissions] = useState({
    can_view: false,
    can_edit: false,
    can_approve: false,
    is_admin: false,
  });

  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const [rejecting, setRejecting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState(false);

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

  /* =========================================================
     USER & REQUEST TYPE
  ========================================================= */

  let storedUser = {};

  try {
    storedUser = JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    storedUser = {};
  }

  const userRole = String(
    storedUser?.role?.name || storedUser?.role || storedUser?.role_name || "",
  )
    .toUpperCase()
    .trim();

  const isAdmin =
    userRole === "ADMIN" ||
    storedUser?.is_admin === true ||
    permissions.is_admin;

  const requestType = String(request?.request_type || "").toUpperCase();
  const requestStatus = String(request?.status || "").toUpperCase();
  const currentStage = String(request?.current_stage || "").toUpperCase();

  const isUpdate =
    request?.is_update === true || ["UPDATE", "EXISTING"].includes(requestType);

  const targetApprovalUrl = isUpdate
    ? "/approval?type=UPDATE"
    : "/approval?type=NEW";

  // Status Completed
  const isCompleted =
    requestStatus === "COMPLETED" || currentStage === "COMPLETED";

  // NEW VENDOR - TAHAP 2
  // Termasuk ketika SAP menyimpan pengajuan sebagai DRAFT.
  const isPhase2 =
    !isUpdate &&
    ["FORM_APPROVED", "DRAFT"].includes(requestStatus) &&
    currentStage === "SAP" &&
    !isCompleted;

  // NEW VENDOR - TAHAP 1
  const isPhase1 =
    !isUpdate &&
    !["FORM_APPROVED", "DRAFT"].includes(requestStatus) &&
    currentStage === "SAP" &&
    !isCompleted;

  // UPDATE VENDOR
  // Update hanya membutuhkan final approval SAP.
  const isUpdateAtSap = isUpdate && currentStage === "SAP" && !isCompleted;

  // Hak akses mengisi Vendor Code hanya pada Tahap 2 New Vendor.
  const canEdit =
    isPhase2 &&
    (permissions.can_edit || isAdmin) &&
    (isAdmin || userRole === "SAP");

  // Hak akses approval hanya pada Tahap 1 atau Update Vendor.
  const canApprove =
    (isPhase1 || isUpdateAtSap) &&
    (permissions.can_approve || isAdmin) &&
    (isAdmin || userRole === "SAP");

  /* =========================================================
     REQUEST DATA
  ========================================================= */

  const detailRecord = useMemo(() => {
    const details = Array.isArray(request?.details) ? request.details : [];

    return (
      [...details].sort((a, b) => Number(b.id || 0) - Number(a.id || 0))[0] ||
      {}
    );
  }, [request]);

  const oldData = useMemo(
    () => parseObject(request?.old_data ?? detailRecord?.old_data),
    [request, detailRecord],
  );

  const newData = useMemo(() => {
    const details = Array.isArray(request?.details) ? request.details : [];

    const mergedDetails = [...details]
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0))
      .reduce((result, detail) => {
        let detailData = detail?.new_data || {};

        if (typeof detailData === "string") {
          try {
            detailData = JSON.parse(detailData);
          } catch {
            detailData = {};
          }
        }

        return {
          ...result,
          ...(detailData && typeof detailData === "object" ? detailData : {}),
        };
      }, {});

    let latestData = request?.new_data || {};

    if (typeof latestData === "string") {
      try {
        latestData = JSON.parse(latestData);
      } catch {
        latestData = {};
      }
    }

    /*
     * new_data dari show() menjadi prioritas karena sudah
     * berisi hasil lookup nama relasi.
     */
    return {
      ...mergedDetails,
      ...(latestData && typeof latestData === "object" ? latestData : {}),
    };
  }, [request]);

  const detailRecords = Array.isArray(request?.details) ? request.details : [];

  const diffMap = useMemo(() => {
    const result = {
      ...(request?.diff_data &&
      typeof request.diff_data === "object" &&
      !Array.isArray(request.diff_data)
        ? request.diff_data
        : {}),
    };

    detailRecords.forEach((detail) => {
      let data = detail?.diff_data || {};

      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          data = {};
        }
      }

      if (data && typeof data === "object" && !Array.isArray(data)) {
        Object.assign(result, data);
      }
    });

    return result;
  }, [request, detailRecords]);

  const hasChanged = (fields = []) =>
    fields.some(
      (field) =>
        diffMap?.[field] !== null &&
        diffMap?.[field] !== undefined &&
        diffMap?.[field] !== false,
    );

  const requesterChanged = hasChanged([
    "nama_perusahaan",
    "search_term",
    "business_type",
    "address",
    "city",
    "postal_code",
    "country",
    "phone",
    "mobile_phone",
    "fax",
    "pic_vendor",
    "email",
    "payment_term_id",
    "payment_term_other",
    "order_currency",
    "order_currency_other",
  ]);

  const accountingChanged = hasChanged([
    "account_group_id",
    "account_group_other",
    "recon_account_id",
    "recon_account_other",
    "payment_method",
  ]);

  const vendor = request?.vendor || {};

  const displayVendor = useMemo(
    () => ({
      ...vendor,
      ...newData,
    }),
    [vendor, newData],
  );

  // Withholding Tax terbaru dari pengajuan
  const withholdingTaxes = useMemo(
    () => getTaxRows(displayVendor),
    [displayVendor],
  );

  // Withholding Tax sebelumnya dari snapshot old_data.
  // Jika old_data tidak tersedia, gunakan data master vendor.
  const oldWithholdingTaxes = useMemo(() => {
    const hasOldTaxData =
      Object.prototype.hasOwnProperty.call(oldData, "withholding_taxes") ||
      Object.prototype.hasOwnProperty.call(oldData, "withholdingTaxes") ||
      Object.prototype.hasOwnProperty.call(oldData, "withholding_tax_ids");

    return getTaxRows(hasOldTaxData ? oldData : vendor);
  }, [oldData, vendor]);

  // Periksa apakah withholding tax mengalami perubahan.
  const withholdingTaxChanged = useMemo(() => {
    const explicitDiff =
      diffMap?.withholding_taxes ??
      diffMap?.withholding_tax_ids ??
      diffMap?.withholding_tax;

    if (explicitDiff !== undefined && explicitDiff !== null) {
      return true;
    }

    const hasOldTaxData =
      Object.prototype.hasOwnProperty.call(oldData, "withholding_taxes") ||
      Object.prototype.hasOwnProperty.call(oldData, "withholdingTaxes") ||
      Object.prototype.hasOwnProperty.call(oldData, "withholding_tax_ids");

    if (!hasOldTaxData) return false;

    const normalizeTaxes = (taxes) =>
      taxes
        .map((tax) =>
          String(tax.id ?? tax.name)
            .trim()
            .toLowerCase(),
        )
        .sort();

    return (
      JSON.stringify(normalizeTaxes(oldWithholdingTaxes)) !==
      JSON.stringify(normalizeTaxes(withholdingTaxes))
    );
  }, [diffMap, oldData, oldWithholdingTaxes, withholdingTaxes]);

  /* =========================================================
     BANK ACCOUNTS
========================================================= */

  const bankAccounts = useMemo(() => {
    const oldBanks =
      parseArray(vendor?.bank_accounts).length > 0
        ? parseArray(vendor?.bank_accounts)
        : parseArray(vendor?.bankAccounts);

    const stagedBanks =
      parseArray(request?.bank_accounts).length > 0
        ? parseArray(request?.bank_accounts)
        : parseArray(newData?.staged_bank_accounts);

    // Snapshot rekening terbaru dari pengajuan.
    const latestBanks = parseArray(newData?.bank_accounts);

    const hasLatestBankSnapshot = Array.isArray(newData?.bank_accounts);

    const finalBanks = hasLatestBankSnapshot
      ? latestBanks
      : stagedBanks.length > 0
        ? stagedBanks
        : oldBanks;

    // Pasangkan dokumen staging dengan rekening terbaru.
    return finalBanks.map((bank) => {
      const matchingStagedBank = stagedBanks.find((staged) => {
        const sameSourceId =
          bank.id != null &&
          staged.source_bank_account_id != null &&
          String(bank.id) === String(staged.source_bank_account_id);

        const sameAccountNumber =
          String(bank.account_number || "").trim() !== "" &&
          String(bank.account_number || "").trim() ===
            String(staged.account_number || "").trim();

        return sameSourceId || sameAccountNumber;
      });

      const latestStagedDocuments = parseArray(matchingStagedBank?.documents);

      const existingDocuments = parseArray(bank.documents);

      return {
        ...bank,

        // Jika ada dokumen staging terbaru, gunakan itu saja.
        // Jika tidak ada, gunakan dokumen rekening yang sudah terdaftar.
        documents:
          latestStagedDocuments.length > 0
            ? latestStagedDocuments
            : existingDocuments,
      };
    });
  }, [request, newData, vendor]);

  // ==========================================
  // RINGKASAN PERUBAHAN REKENING BANK
  // ==========================================

  const bankDiff = diffMap.bank_accounts || {};

  const originalBankAccounts = Array.isArray(vendor.bank_accounts)
    ? vendor.bank_accounts
    : Array.isArray(vendor.bankAccounts)
      ? vendor.bankAccounts
      : [];

  const hasBankDiff =
    Object.prototype.hasOwnProperty.call(bankDiff, "old") &&
    Object.prototype.hasOwnProperty.call(bankDiff, "new");

  const oldBankList = hasBankDiff ? parseArray(bankDiff.old) : [];

  const newBankList = hasBankDiff ? parseArray(bankDiff.new) : [];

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

    if (isAdded) return "DITAMBAHKAN";

    const isChanged = bankChangeSummary.changed.some(
      (item) => normalizeBankValue(item.new.account_number) === accountNumber,
    );

    if (isChanged) return "BERUBAH";

    return "";
  };

  // ==========================================
  // STATUS PERUBAHAN SETIAP BAGIAN
  // ==========================================

  const taxChanged = withholdingTaxChanged;

  const bankChanged =
    hasBankDiff &&
    (bankChangeSummary.changed.length > 0 ||
      bankChangeSummary.added.length > 0 ||
      bankChangeSummary.removed.length > 0 ||
      bankChangeSummary.documentsChanged);
      
  /* =========================================================
     DOCUMENTS
  ========================================================= */

  const allDocuments = useMemo(() => {
    const requestDocuments = [
      ...parseArray(request?.documents),
      ...parseArray(request?.bank_documents),
    ];

    const vendorDocuments = [
      ...parseArray(vendor?.documents),
      ...parseArray(vendor?.bank_documents),
    ];

    const newDataDocuments = [
      ...parseArray(newData?.documents),
      ...parseArray(newData?.bank_documents),
    ];

    // Ambil juga dokumen yang menempel langsung pada masing-masing rekening.
    const embeddedBankDocuments = [
      ...(Array.isArray(request?.bank_accounts) ? request.bank_accounts : []),
      ...(Array.isArray(request?.staged_bank_accounts)
        ? request.staged_bank_accounts
        : []),
      ...(Array.isArray(newData?.bank_accounts) ? newData.bank_accounts : []),
      ...(Array.isArray(newData?.staged_bank_accounts)
        ? newData.staged_bank_accounts
        : []),
      ...(Array.isArray(vendor?.bank_accounts) ? vendor.bank_accounts : []),
      ...(Array.isArray(vendor?.bankAccounts) ? vendor.bankAccounts : []),
    ].flatMap((bank) => parseArray(bank?.documents));

    const combined = [
      ...requestDocuments,
      ...vendorDocuments,
      ...newDataDocuments,
      ...embeddedBankDocuments,
    ];

    return combined
      .filter((document) => document && getDocumentPath(document))
      .filter(
        (document, index, array) =>
          array.findIndex((item) => {
            if (document.id && item.id) {
              return String(document.id) === String(item.id);
            }

            return (
              String(getDocumentPath(document)) ===
              String(getDocumentPath(item))
            );
          }) === index,
      );
  }, [request, vendor, newData]);

  const latestDocuments = useMemo(
    () => getLatestDocuments(allDocuments),
    [allDocuments],
  );

  /* =========================================================
     DISPLAY DATA
  ========================================================= */

  const categoryRows = useMemo(
    () => getCategoryRows(displayVendor),
    [displayVendor],
  );

  console.log("CATEGORY DATA:", displayVendor?.vendor_subcategories);
  console.log("CATEGORY RELATION:", displayVendor?.kategori);

  const categoryChange = diffMap?.vendor_subcategories;

  const categoryChanged =
    categoryChange !== null && categoryChange !== undefined;

  const oldCategoryRows = useMemo(() => {
    if (!categoryChanged) return [];

    const oldItems = parseArray(categoryChange.old_items ?? categoryChange.old);

    const currentItems = parseArray(
      displayVendor?.vendor_subcategories || displayVendor?.vendorSubcategories,
    );

    return getCategoryRows({
      vendor_subcategories: oldItems.map((item) => {
        const matchedItem = currentItems.find(
          (current) => Number(current.category_id) === Number(item.category_id),
        );

        const categoryRelation = displayVendor?.kategori;

        const matchedCategory =
          Number(categoryRelation?.id) === Number(item.category_id)
            ? categoryRelation
            : null;

        return {
          ...item,
          category_name:
            item.category_name ||
            matchedItem?.category_name ||
            matchedItem?.category?.category_desc ||
            matchedItem?.vendor_category?.category_desc ||
            matchedItem?.vendorCategory?.category_desc ||
            matchedCategory?.category_desc ||
            "",
        };
      }),
    });
  }, [categoryChanged, categoryChange, displayVendor]);

  const paymentTermLabel = getRelationLabel(
    displayVendor?.payment_term,
    displayVendor?.payment_term_id,
    displayVendor?.payment_term_other,
    displayVendor?.payment_term_name,
  );

  const [paymentTerms, setPaymentTerms] = useState([]);

  const oldPaymentTermId = diffMap?.payment_term_id?.old;

  const oldPaymentTermLabel =
    paymentTerms.find((item) => Number(item.id) === Number(oldPaymentTermId))
      ?.name || `ID: ${oldPaymentTermId}`;

  const accountGroupLabel = getRelationLabel(
    displayVendor?.account_group,
    displayVendor?.account_group_id,
    displayVendor?.account_group_other,
    displayVendor?.account_group_name,
  );

  const reconAccountLabel = getRelationLabel(
    displayVendor?.recon_account,
    displayVendor?.recon_account_id,
    displayVendor?.recon_account_other,
    displayVendor?.recon_account_name,
  );

  const sourceLabel =
    request?.source_type ||
    displayVendor?.source_type ||
    (requestType === "CREATE" || requestType === "NEW"
      ? "NEW"
      : ["IMPORT_EXISTING", "EXISTING", "UPDATE"].includes(requestType)
        ? "EXISTING"
        : "-");

  const displayedVendorCode =
    request?.sap_vendor_code ||
    request?.internal_vendor_code ||
    vendor?.vendor_code ||
    displayVendor?.vendor_code ||
    "";

  /* =========================================================
     ALERT
  ========================================================= */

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
    if (rejecting || savingDraft || submitting || approving) return;

    setModal((prev) => ({
      ...prev,
      open: false,
      onConfirm: null,
    }));
  };

  const confirmBack = () => {
    showAlert({
      type: "warning",
      title: "Kembali ke Approval?",
      message:
        "Apakah kamu yakin ingin kembali ke halaman Approval? Perubahan yang belum disimpan tidak akan dikirim.",
      confirmText: "Ya, Kembali",
      cancelText: "Lanjut Periksa",
      showCancel: true,
      onConfirm: () => navigate(targetApprovalUrl),
    });
  };

  useEffect(() => {
    const fetchPaymentTerms = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/payment-terms`, {
          headers: getAuthHeaders(false),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Gagal mengambil Payment Terms");
        }

        const data = result.data ?? result;

        setPaymentTerms(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Gagal mengambil Payment Terms:", error);
      }
    };

    fetchPaymentTerms();
  }, []);

  /* =========================================================
     FETCH REQUEST
  ========================================================= */

  const fetchRequest = async () => {
    try {
      setLoading(true);

      const response = await fetch(`${API_BASE_URL}/vendor-requests/${id}`, {
        headers: getAuthHeaders(false),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error("Gagal mengambil data request:", data);
        setRequest(null);
        return;
      }

      const requestData = data.data ?? data;
      const permissionData = data.permissions || {};

      setRequest(requestData);

      setPermissions({
        can_view: permissionData.can_view ?? false,
        can_edit: permissionData.can_edit ?? false,
        can_approve: permissionData.can_approve ?? false,
        is_admin: permissionData.is_admin ?? false,
      });

      setVendorCode("");
    } catch (error) {
      console.error("Error mengambil data SAP:", error);
      setRequest(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequest();
  }, [id]);

  /* =========================================================
     SAVE SAP DRAFT
  ========================================================= */

  const saveSapDraft = () => {
    showAlert({
      type: "warning",
      title: "Simpan Draft SAP?",
      message:
        "Apakah kamu yakin ingin menyimpan Vendor Code sebagai Draft? Vendor belum akan diselesaikan.",
      confirmText: "Ya, Simpan Draft",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: processSaveSapDraft,
    });
  };

  const processSaveSapDraft = async () => {
    try {
      setSavingDraft(true);

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/sap/draft`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            vendor_code: vendorCode.trim() || null,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menyimpan Draft",
          message:
            data.message || "Gagal menyimpan Draft SAP. Silakan coba kembali.",
        });
        return;
      }

      showAlert({
        type: "success",
        title: "Draft SAP Berhasil Disimpan",
        message: "Draft SAP berhasil disimpan.",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error(error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Terjadi kesalahan saat menyimpan Draft SAP.",
      });
    } finally {
      setSavingDraft(false);
    }
  };

  /* =========================================================
     SUBMIT SAP
  ========================================================= */

  const submitSap = () => {
    const code = vendorCode.trim();

    if (!/^\d{6}$/.test(code)) {
      showAlert({
        type: "error",
        title: "Vendor Code Tidak Valid",
        message: "Vendor Code wajib terdiri dari tepat 6 digit angka.",
      });
      return;
    }

    showAlert({
      type: "warning",
      title: "Simpan & Approve Vendor?",
      message:
        "Apakah kamu yakin ingin menyimpan Vendor Code dan menyelesaikan pengajuan vendor ini?",
      confirmText: "Ya, Approve",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: processSubmitSap,
    });
  };

  const processSubmitSap = async () => {
    try {
      setSubmitting(true);

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/sap`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            vendor_code: vendorCode.trim(),
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menyimpan Vendor Code",
          message:
            data.message ||
            "Gagal menyimpan Vendor Code. Silakan coba kembali.",
        });
        return;
      }

      showAlert({
        type: "success",
        title: "Vendor Berhasil Approved",
        message:
          "Vendor Code berhasil disimpan dan pengajuan vendor telah diselesaikan.",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error(error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Terjadi kesalahan saat menyimpan Vendor Code.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  /* =========================================================
     APPROVE PHASE 1
  ========================================================= */

  const processApprovePhase1 = async () => {
    try {
      setApproving(true);

      const endpoint = isUpdate
        ? `${API_BASE_URL}/vendor-requests/${id}/sap`
        : `${API_BASE_URL}/vendor-requests/${id}/approve`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: getAuthHeaders(true),
        ...(isUpdate ? { body: JSON.stringify({}) } : {}),
      });

      const data = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menyetujui Pengajuan",
          message:
            data.message || "Gagal memproses pengajuan. Silakan coba kembali.",
        });
        return;
      }

      showAlert({
        type: "success",

        title: isUpdate
          ? "Update Vendor Berhasil Diapprove"
          : "Form Vendor Berhasil Diapprove",

        message: isUpdate
          ? "Perubahan data vendor berhasil disetujui oleh SAP. Proses Update Vendor telah selesai dan data terbaru telah disimpan ke Master Vendor."
          : "Form registrasi vendor berhasil disetujui oleh SAP. Pengajuan sekarang masuk ke tahap pengisian Vendor Code.",

        confirmText: isUpdate ? "Kembali ke Approval" : "Lanjut Isi Kode SAP",

        onConfirm: () => {
          if (isUpdate) {
            navigate(targetApprovalUrl);
          } else {
            fetchRequest();
          }
        },
      });
    } catch (error) {
      console.error(error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Terjadi kesalahan saat memproses approval.",
      });
    } finally {
      setApproving(false);
    }
  };

  const confirmApprovePhase1 = () => {
    showAlert({
      type: "warning",
      title: isUpdate ? "Setujui Update Vendor?" : "Approve Form Vendor?",
      message: isUpdate
        ? "Apakah kamu yakin ingin menyetujui seluruh perubahan data vendor ini?"
        : "Apakah kamu yakin ingin menyetujui form registrasi vendor ini?",
      confirmText: "Ya, Approve",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: processApprovePhase1,
    });
  };

  /* =========================================================
     REJECT
  ========================================================= */

  const openRejectForm = () => {
    setRejectionReason("");
    setShowCancelForm(false);
    setShowRejectForm(true);
  };

  const rejectRequest = () => {
    const reason = rejectionReason.trim();

    if (!reason) {
      showAlert({
        type: "error",
        title: "Alasan Reject Belum Diisi",
        message: "Alasan Reject wajib diisi sebelum menolak pengajuan vendor.",
      });
      return;
    }

    showAlert({
      type: "warning",
      title: "Tolak Pengajuan Vendor?",
      message:
        "Pengajuan akan dikembalikan kepada Requester beserta alasan penolakan.",
      confirmText: "Ya, Tolak Pengajuan",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => processRejectRequest(reason),
    });
  };

  const processRejectRequest = async (reason) => {
    try {
      setRejecting(true);

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/reject`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            rejection_reason: reason,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menolak Pengajuan",
          message:
            data.message ||
            "Gagal melakukan Reject vendor. Silakan coba kembali.",
        });
        return;
      }

      setShowRejectForm(false);
      setRejectionReason("");

      showAlert({
        type: "success",
        title: "Pengajuan Berhasil Ditolak",
        message: "Request berhasil ditolak dan dikembalikan kepada Requester.",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error(error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Terjadi kesalahan saat menghubungi server.",
      });
    } finally {
      setRejecting(false);
    }
  };

  /* =========================================================
     CANCEL APPROVE
  ========================================================= */

  const confirmCancelApprove = () => {
    if (!cancelReason.trim()) {
      showAlert({
        type: "error",
        title: "Alasan Pembatalan Belum Diisi",
        message: "Mohon isi alasan pembatalan approval terlebih dahulu.",
      });
      return;
    }

    showAlert({
      type: "warning",
      title: "Batalkan Approval?",
      message: isPhase2
        ? "Pengajuan akan dikembalikan ke Tahap 1 (Review SAP)."
        : "Pengajuan akan di-rollback ke tahap sebelumnya.",
      confirmText: "Ya, Rollback",
      cancelText: "Kembali",
      showCancel: true,
      onConfirm: processCancelApprove,
    });
  };

  const processCancelApprove = async () => {
    try {
      setRejecting(true);

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/cancel-approve`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            reason: cancelReason.trim(),
            cancellation_reason: cancelReason.trim(),
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Membatalkan Approval",
          message: data.message || "Terjadi kesalahan saat cancel approve.",
        });
        return;
      }

      setShowCancelForm(false);
      setCancelReason("");

      showAlert({
        type: "success",
        title: "Approval Berhasil Dibatalkan",
        message:
          data.message ||
          "Pengajuan berhasil dikembalikan ke tahap sebelumnya.",
        onConfirm: () => {
          if (isPhase2) {
            fetchRequest();
          } else {
            navigate(targetApprovalUrl);
          }
        },
      });
    } catch (error) {
      console.error(error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Gagal membatalkan approval. Silakan coba kembali.",
      });
    } finally {
      setRejecting(false);
    }
  };

  /* =========================================================
     VIEW PDF
  ========================================================= */

  const handleViewPdf = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/pdf`,
        {
          headers: getAuthHeaders(false),
        },
      );

      if (!response.ok) {
        throw new Error("Gagal mengambil file PDF");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      window.open(url, "_blank");
    } catch (error) {
      console.error(error);

      showAlert({
        type: "error",
        title: "Gagal Membuka PDF",
        message: "Dokumen PDF belum tersedia atau gagal dibuka.",
      });
    }
  };

  /* =========================================================
     LOADING
  ========================================================= */

  if (loading) {
    return (
      <div className="sap-detail-page">
        <div className="sap-detail-card">
          <div className="sap-loading">Memuat data vendor...</div>
        </div>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="sap-detail-page">
        <div className="sap-detail-card">
          <div className="sap-loading">
            Data vendor request tidak ditemukan.
          </div>

          <button
            type="button"
            className="sap-btn sap-btn-secondary"
            onClick={() => navigate(targetApprovalUrl)}
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="sap-detail-page">
      <div className="sap-detail-card">
        {/* HEADER */}
        <div className="sap-page-header">
          <div className="sap-page-header-content">
            <span className="sap-eyebrow">VENDOR MANAGEMENT SYSTEM</span>

            <h4>Detail Pengajuan Vendor</h4>

            <p>{displayVendor?.nama_perusahaan || "Detail data vendor"}</p>
          </div>

          <button
            type="button"
            className="sap-view-pdf-button"
            onClick={handleViewPdf}
          >
            <i className="bi bi-file-earmark-pdf-fill"></i>
            <span>Lihat PDF</span>
          </button>
        </div>

        {/* STATUS */}

        <div className="sap-request-info">
          <div className="sap-info-item">
            <span>Status Pengajuan</span>
            <strong>
              {requestStatus === "DRAFT"
                ? "Draft"
                : isPhase1
                  ? "Menunggu Approval SAP"
                  : isPhase2
                    ? "Approved SAP - Menunggu Vendor Code"
                    : isCompleted
                      ? "Completed"
                      : request.status || "-"}
            </strong>
          </div>

          <div className="sap-info-item">
            <span>Tahap Workflow</span>
            <strong>
              {isPhase1
                ? "Level 5 - Review dan Approval SAP"
                : isPhase2
                  ? "Level 5 - Input Vendor Code SAP"
                  : isCompleted
                    ? "Selesai"
                    : request.current_stage || "-"}
            </strong>
          </div>

          <div className="sap-info-item">
            <span>Jenis Pengajuan</span>
            <strong>{isUpdate ? "Update Vendor" : "New Vendor"}</strong>
          </div>
        </div>

        {/* CANCELLATION NOTICE */}

        {request.cancellation_reason && (
          <div className="sap-notice sap-notice-warning">
            <strong>⚠️ Approval Dibatalkan (Cancel Approve)</strong>
            <p>{request.cancellation_reason}</p>
          </div>
        )}

        {/* 01 DATA REQUESTER */}

        <details className="sap-accordion" open>
          <summary>
            <span className="sap-accordion-number">01</span>
            <span className="sap-accordion-heading">
              <strong>
                Data Requester
                {isUpdate && requesterChanged && (
                  <span className="sap-changed-badge">BERUBAH</span>
                )}
              </strong>
              <small>Informasi perusahaan dan data pengajuan vendor</small>
            </span>
            <span className="sap-accordion-chevron">⌄</span>
          </summary>

          <div className="sap-accordion-content">
            <h6 className="sap-subheading">Data Perusahaan</h6>

            <div className="sap-field-grid">
              <ReadField
                label="Nama Perusahaan"
                value={displayVendor?.nama_perusahaan}
                changed={diffMap.nama_perusahaan}
              />

              <ReadField
                label="Search Term"
                value={displayVendor?.search_term}
                changed={diffMap.search_term}
              />

              <ReadField
                label="Business Type"
                value={displayVendor?.business_type}
                changed={diffMap.business_type}
              />

              <ReadField label="NPWP" value={displayVendor?.npwp} />

              <ReadField
                label="Street Address"
                value={displayVendor?.address}
                changed={diffMap.address}
                full
                textarea
              />

              <ReadField
                label="City"
                value={displayVendor?.city}
                changed={diffMap.city}
              />

              <ReadField
                label="Postal Code"
                value={displayVendor?.postal_code}
                changed={diffMap.postal_code}
              />

              <ReadField
                label="Country"
                value={displayVendor?.country}
                changed={diffMap.country}
              />

              <ReadField
                label="Telephone"
                value={displayVendor?.phone}
                changed={diffMap.phone}
              />

              <ReadField
                label="Mobile Phone"
                value={displayVendor?.mobile_phone}
                changed={diffMap.mobile_phone}
              />

              <ReadField
                label="Fax"
                value={displayVendor?.fax}
                changed={diffMap.fax}
              />

              <ReadField
                label="Contact Person"
                value={displayVendor?.pic_vendor}
                changed={diffMap.pic_vendor}
              />

              <ReadField
                label="Email"
                value={displayVendor?.email}
                changed={diffMap.email}
              />

              <ReadField
                label="Company Code / Purchasing Organization"
                value={
                  displayVendor?.company_code_purch_org ||
                  "1200 / 1300 (All Comp. Code)"
                }
              />

              <ReadField
                label="Due Date Payment"
                value={paymentTermLabel}
                changed={
                  diffMap?.payment_term_id || diffMap?.payment_term_other
                }
                oldValue={
                  diffMap?.payment_term_id ? oldPaymentTermLabel : undefined
                }
              />

              <ReadField
                label="Order Currency"
                value={
                  String(displayVendor?.order_currency || "")
                    .trim()
                    .toUpperCase() === "OTHER"
                    ? `Other - ${displayVendor?.order_currency_other || "-"}`
                    : displayVendor?.order_currency || "-"
                }
                changed={
                  diffMap?.order_currency || diffMap?.order_currency_other
                }
              />
            </div>

            {/* KATEGORI */}
            <div className="sap-subsection">
              <div className="sap-subsection-header">
                <div>
                  <h6 className="sap-subheading">
                    Kategori dan Subkategori Vendor
                  </h6>
                  <p>Informasi kategori usaha vendor</p>
                </div>

                {categoryChanged && (
                  <span className="sap-changed-badge">BERUBAH</span>
                )}
              </div>

              {categoryRows.length > 0 ? (
                <div className="sap-category-card">
                  <div className="sap-category-column">
                    <span className="sap-category-label">Kategori</span>
                    <strong className="sap-category-name">
                      {categoryRows[0].categoryName}
                    </strong>
                  </div>

                  <div className="sap-category-divider" />

                  <div className="sap-category-column">
                    <span className="sap-category-label">Subkategori</span>

                    <div className="sap-category-subcategories">
                      {[
                        ...new Set(
                          categoryRows.flatMap((item) => item.subcategories),
                        ),
                      ].length > 0 ? (
                        [
                          ...new Set(
                            categoryRows.flatMap((item) => item.subcategories),
                          ),
                        ].map((subcategory, index) => (
                          <span
                            className="sap-chip"
                            key={`${subcategory}-${index}`}
                          >
                            {subcategory}
                          </span>
                        ))
                      ) : (
                        <span className="sap-muted">-</span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="sap-empty">
                  Belum ada kategori dan subkategori vendor.
                </div>
              )}

              {categoryChanged && (
                <small className="sap-field-hint">
                  Sebelumnya: {formatCategorySummary(oldCategoryRows)}
                </small>
              )}
            </div>

            {/* INFORMASI TAMBAHAN */}
            <div className="sap-subsection">
              <h6 className="sap-subheading">Informasi Tambahan</h6>

              <div className="sap-field-grid">
                <ReadField
                  label="Vendor Code"
                  value={
                    vendor?.vendor_code ||
                    vendor?.sap_vendor_code ||
                    request?.sap_vendor_code ||
                    request?.internal_vendor_code ||
                    "-"
                  }
                />

                <ReadField label="Source" value={sourceLabel} />
              </div>
            </div>
          </div>
        </details>

        {/* 02 DATA BANK */}

        <details className="sap-accordion">
          <summary>
            <span className="sap-accordion-number">02</span>
            <span className="sap-accordion-heading">
              <strong>
                Data Bank
                {isUpdate && bankChanged && (
                  <span className="sap-changed-badge">BERUBAH</span>
                )}
              </strong>
              <small>Informasi rekening dan dokumen bank vendor</small>
            </span>
            <span className="sap-accordion-chevron">⌄</span>
          </summary>

          {isUpdate && diffMap.bank_accounts && (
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
                  Dokumen rekening mengalami perubahan.
                </div>
              )}

              <details className="kadiv-bank-summary-details">
                <summary>Lihat detail perubahan rekening</summary>

                <div className="kadiv-bank-summary-content">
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

          <div className="sap-accordion-content">
            {bankAccounts.length > 0 ? (
              <div className="sap-bank-list">
                {bankAccounts.map((bank, index) => {
                  const bankDocuments = getBankDocuments(bank, allDocuments);

                  const changedBank = bankChangeSummary.changed.find(
                    (item) =>
                      normalizeBankValue(item.new.account_number) ===
                      normalizeBankValue(bank.account_number),
                  );

                  const previousBank = changedBank?.old || null;

                  const previousBankDocuments = previousBank
                    ? getBankDocuments(previousBank, allDocuments)
                    : [];

                  return (
                    <div
                      className="sap-bank-card"
                      key={
                        bank.id ??
                        `${bank.bank_name}-${bank.account_number}-${index}`
                      }
                    >
                      <div className="sap-bank-card-header">
                        <div className="sap-bank-icon">🏦</div>

                        <div>
                          <h6 className="sap-bank-card-title">
                            Rekening Bank {String(index + 1).padStart(2, "0")}
                            {getBankChangeStatus(bank) && (
                              <span className="sap-changed-badge">
                                {getBankChangeStatus(bank)}
                              </span>
                            )}
                          </h6>

                          <p>Informasi rekening vendor</p>
                        </div>

                        {bank.is_primary === 1 || bank.is_primary === true ? (
                          <span className="sap-primary-badge">
                            Rekening Utama
                          </span>
                        ) : null}
                      </div>

                      <div className="sap-field-grid">
                        <ReadField
                          label="Bank Name"
                          value={bank.bank_name || bank.bank}
                        />

                        <ReadField
                          label="Bank Account Number"
                          value={bank.account_number || bank.rekening}
                        />

                        <ReadField
                          label="Beneficiary"
                          value={
                            bank.account_name ||
                            bank.beneficiary ||
                            bank.benificiary
                          }
                        />

                        <ReadField label="Swift Code" value={bank.swift_code} />
                      </div>

                      <div className="sap-bank-documents">
                        <h6>Dokumen Rekening Bank</h6>

                        {bankDocuments.length > 0 ? (
                          <div className="sap-document-list">
                            {bankDocuments.map((document, docIndex) => {
                              const path = getDocumentPath(document);
                              const fileName =
                                document.file_name ||
                                path?.split("/").pop() ||
                                "Dokumen Bank";

                              return (
                                <div
                                  className="sap-document-item"
                                  key={
                                    document.id ??
                                    `${bank.id ?? index}-${fileName}-${docIndex}`
                                  }
                                >
                                  <div className="sap-document-icon">📎</div>

                                  <div className="sap-document-info">
                                    <strong>
                                      {formatDocumentName(
                                        document.document_type ||
                                          document.type ||
                                          "Dokumen Bank",
                                      )}
                                    </strong>
                                    <small>{fileName}</small>
                                  </div>

                                  <a
                                    href={getStorageUrl(path)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="sap-view-document"
                                  >
                                    Lihat
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="sap-empty">
                            Belum ada dokumen untuk rekening ini.
                          </div>
                        )}
                      </div>

                      {/* DOKUMEN REKENING SEBELUMNYA */}
                      {previousBankDocuments.length > 0 && (
                        <div className="sap-bank-documents sap-bank-previous-documents">
                          <h6>Dokumen Rekening Sebelumnya</h6>

                          <div className="sap-document-list">
                            {previousBankDocuments.map((document, docIndex) => {
                              const path = getDocumentPath(document);

                              const fileName =
                                document.file_name ||
                                path?.split("/").pop() ||
                                "Dokumen Bank";

                              return (
                                <div
                                  className="sap-document-item"
                                  key={
                                    document.id ??
                                    `previous-${bank.id ?? index}-${fileName}-${docIndex}`
                                  }
                                >
                                  <div className="sap-document-icon">📎</div>

                                  <div className="sap-document-info">
                                    <strong>
                                      {formatDocumentName(
                                        document.document_type ||
                                          document.type ||
                                          "Dokumen Bank",
                                      )}
                                    </strong>

                                    <small>{fileName}</small>
                                  </div>

                                  <a
                                    href={getStorageUrl(path)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="sap-view-document"
                                  >
                                    Lihat
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="sap-empty">Belum ada data rekening bank.</div>
            )}
          </div>
        </details>

        {/* 03 DATA ACCOUNTING */}

        <details className="sap-accordion">
          <summary>
            <span className="sap-accordion-number">03</span>
            <span className="sap-accordion-heading">
              <strong>
                Data Accounting
                {isUpdate && accountingChanged && (
                  <span className="sap-changed-badge">BERUBAH</span>
                )}
              </strong>
              <small>Informasi akun dan pembayaran</small>
            </span>
            <span className="sap-accordion-chevron">⌄</span>
          </summary>

          <div className="sap-accordion-content">
            <div className="sap-field-grid">
              <ReadField label="Account Group" value={accountGroupLabel} />

              <ReadField label="Recon Account" value={reconAccountLabel} />

              <ReadField
                label="Payment Method"
                value={displayVendor?.payment_method || "-"}
              />
            </div>
          </div>
        </details>

        {/* 04 DATA TAX */}

        <details className="sap-accordion">
          <summary>
            <span className="sap-accordion-number">04</span>
            <span className="sap-accordion-heading">
              <strong>
                Data Tax
                {isUpdate && taxChanged && (
                  <span className="sap-changed-badge">BERUBAH</span>
                )}
              </strong>
              <small>Informasi withholding tax vendor</small>
            </span>
            <span className="sap-accordion-chevron">⌄</span>
          </summary>

          <div className="sap-accordion-content">
            <div className="sap-subsection-header">
              <div>
                <h6 className="sap-subheading">Withholding Tax</h6>
                <p>Informasi withholding tax vendor</p>
              </div>

              {isUpdate && withholdingTaxChanged && (
                <span className="sap-changed-badge">BERUBAH</span>
              )}
            </div>

            {/* DATA SEBELUMNYA */}
            {isUpdate && withholdingTaxChanged && (
              <div className="sap-tax-comparison">
                <strong className="sap-tax-label">Sebelumnya</strong>

                {oldWithholdingTaxes.length > 0 ? (
                  <div className="sap-chip-list">
                    {oldWithholdingTaxes.map((tax, index) => (
                      <span
                        className="sap-chip"
                        key={`old-tax-${tax.id}-${index}`}
                      >
                        {tax.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="sap-empty">
                    Tidak ada Withholding Tax sebelumnya.
                  </div>
                )}
              </div>
            )}

            {/* DATA TERBARU */}
            <div className="sap-tax-comparison">
              <strong className="sap-tax-label">
                {isUpdate && withholdingTaxChanged
                  ? "Diajukan"
                  : "Withholding Tax Terdaftar"}
              </strong>

              {withholdingTaxes.length > 0 ? (
                <div className="sap-chip-list">
                  {withholdingTaxes.map((tax, index) => (
                    <span
                      className="sap-chip"
                      key={`new-tax-${tax.id}-${index}`}
                    >
                      {tax.name}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="sap-empty">Belum ada Withholding Tax.</div>
              )}
            </div>
          </div>
        </details>

        {/* 05 DATA SAP */}

        <details className="sap-accordion" open>
          <summary>
            <span className="sap-accordion-number">05</span>
            <span className="sap-accordion-heading">
              <strong>Data SAP</strong>
              <small>Verifikasi dan penyelesaian Vendor Code</small>
            </span>
            <span className="sap-accordion-chevron">⌄</span>
          </summary>

          <div className="sap-accordion-content">
            {isPhase1 && (
              <div className="sap-phase-banner phase-1">
                <span className="sap-phase-badge">Tahap 1 dari 2</span>

                <h5>Approval Form</h5>

                <p>
                  Setelah formulir disetujui, pengajuan akan dilanjutkan ke
                  tahap pengisian Vendor Code SAP.
                </p>
              </div>
            )}

            {isPhase2 && (
              <div className="sap-phase-banner phase-2">
                <span className="sap-phase-badge">Tahap 2 dari 2</span>

                <h5>
                  {requestStatus === "DRAFT"
                    ? "Draft Input Vendor Code SAP"
                    : "Input Vendor Code SAP"}
                </h5>

                <p>
                  {requestStatus === "DRAFT"
                    ? "Pengajuan telah disimpan sebagai Draft. SAP dapat melanjutkan pengisian Vendor Code ketika siap."
                    : "Form registrasi vendor telah disetujui. Masukkan Vendor Code resmi dari sistem SAP untuk menyelesaikan pengajuan."}
                </p>

                {request.final_pdf_path && (
                  <button
                    type="button"
                    className="sap-btn sap-btn-outline"
                    onClick={handleViewPdf}
                  >
                    📄 Lihat PDF Form Approval
                  </button>
                )}
              </div>
            )}

            {isPhase2 && (
              <>
                <h6 className="sap-subheading sap-mt">Vendor Code SAP</h6>

                <div className="sap-field-grid">
                  <div className="sap-field">
                    <label>
                      Vendor Code SAP
                      {canEdit && <span className="sap-required">*</span>}
                    </label>

                    <input
                      type="text"
                      value={vendorCode}
                      onChange={(e) => {
                        const value = e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6);
                        setVendorCode(value);
                      }}
                      placeholder="Masukkan 6 digit Vendor Code SAP"
                      maxLength={6}
                      inputMode="numeric"
                      readOnly={!canEdit}
                      disabled={submitting || savingDraft || rejecting}
                    />

                    {isUpdate && vendor?.vendor_code && (
                      <small className="sap-field-hint">
                        Vendor Code sebelumnya: {vendor.vendor_code}
                      </small>
                    )}
                  </div>
                </div>
              </>
            )}

            {isCompleted && (
              <div className="sap-phase-banner phase-2">
                <span className="sap-phase-badge">Completed</span>

                <h5>Pengajuan Vendor Telah Selesai</h5>

                <p>
                  Vendor telah terdaftar di Master Vendor dengan Vendor Code SAP{" "}
                  <strong>{displayedVendorCode || vendorCode || "-"}</strong>.
                </p>

                {request.final_pdf_path && (
                  <button
                    type="button"
                    className="sap-btn sap-btn-outline"
                    onClick={handleViewPdf}
                  >
                    📄 Lihat PDF Final
                  </button>
                )}
              </div>
            )}

            {isUpdateAtSap && (
              <div className="sap-phase-banner phase-1">
                <span className="sap-phase-badge">Final Approval</span>

                <h5>Review Update Vendor</h5>

                <p>
                  Pilih Approve untuk menyetujui perubahan atau Reject untuk
                  mengembalikannya kepada Requester.
                </p>
              </div>
            )}

            {/* ACTION UPDATE */}

            {isUpdateAtSap &&
              canApprove &&
              !showRejectForm &&
              !showCancelForm && (
                <div className="sap-actions">
                  <button
                    type="button"
                    className="sap-btn sap-btn-secondary"
                    onClick={confirmBack}
                    disabled={approving || rejecting}
                  >
                    Kembali
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-danger"
                    onClick={openRejectForm}
                    disabled={approving || rejecting}
                  >
                    Reject
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-primary"
                    onClick={confirmApprovePhase1}
                    disabled={approving || rejecting}
                  >
                    {approving ? "Menyetujui..." : "Approve"}
                  </button>
                </div>
              )}

            {/* ACTION PHASE 1 */}

            {!isUpdate &&
              isPhase1 &&
              (canEdit || canApprove) &&
              !showRejectForm &&
              !showCancelForm && (
                <div className="sap-actions">
                  <button
                    type="button"
                    className="sap-btn sap-btn-secondary"
                    onClick={confirmBack}
                    disabled={approving || rejecting}
                  >
                    Kembali
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-danger"
                    onClick={openRejectForm}
                    disabled={approving || rejecting}
                  >
                    Reject
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-warning"
                    onClick={() => {
                      setCancelReason("");
                      setShowCancelForm(true);
                      setShowRejectForm(false);
                    }}
                    disabled={approving || rejecting}
                  >
                    Cancel Approve
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-primary"
                    onClick={confirmApprovePhase1}
                    disabled={approving || rejecting}
                  >
                    {approving ? "Menyetujui..." : "Approve"}
                  </button>
                </div>
              )}

            {/* ACTION PHASE 2 */}
            {!isUpdate &&
              isPhase2 &&
              (canEdit || canApprove) &&
              !showRejectForm &&
              !showCancelForm && (
                <div className="sap-actions">
                  {/* KEMBALI */}
                  <button
                    type="button"
                    className="sap-btn sap-btn-secondary"
                    onClick={confirmBack}
                    disabled={submitting || savingDraft || rejecting}
                  >
                    Kembali
                  </button>

                  {/* SIMPAN DRAFT */}
                  {canEdit && (
                    <button
                      type="button"
                      className="sap-btn sap-btn-outline"
                      onClick={saveSapDraft}
                      disabled={submitting || savingDraft || rejecting}
                    >
                      {savingDraft ? "Menyimpan..." : "Simpan Draft"}
                    </button>
                  )}

                  {/* REJECT */}
                  <button
                    type="button"
                    className="sap-btn sap-btn-danger"
                    onClick={openRejectForm}
                    disabled={submitting || savingDraft || rejecting}
                  >
                    Reject
                  </button>

                  {/* APPROVE */}
                  {canEdit && (
                    <button
                      type="button"
                      className="sap-btn sap-btn-primary"
                      onClick={submitSap}
                      disabled={submitting || savingDraft || rejecting}
                    >
                      {submitting ? "Menyimpan..." : "Approve"}
                    </button>
                  )}
                </div>
              )}

            {/* CANCEL APPROVE FORM */}

            {!isUpdate && showCancelForm && (canApprove || canEdit) && (
              <div className="sap-action-form">
                <h6>Alasan Pembatalan Approval</h6>

                <p>
                  {isPhase2
                    ? "Pengajuan akan dikembalikan ke Tahap 1 (Review SAP)."
                    : "Pengajuan akan dikembalikan ke tahap sebelumnya."}
                </p>

                <label>Alasan Pembatalan *</label>

                <textarea
                  className="sap-input sap-textarea"
                  rows={4}
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder="Tuliskan alasan pembatalan..."
                  disabled={rejecting}
                />

                <div className="sap-actions">
                  <button
                    type="button"
                    className="sap-btn sap-btn-secondary"
                    onClick={() => {
                      setShowCancelForm(false);
                      setCancelReason("");
                    }}
                    disabled={rejecting}
                  >
                    Batal
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-warning"
                    onClick={confirmCancelApprove}
                    disabled={rejecting || !cancelReason.trim()}
                  >
                    {rejecting ? "Memproses..." : "Konfirmasi Cancel Approve"}
                  </button>
                </div>
              </div>
            )}

            {/* REJECT FORM */}

            {showRejectForm && (canApprove || canEdit) && (
              <div className="sap-action-form">
                <h6>Alasan Penolakan</h6>

                <p>
                  Pengajuan akan dikembalikan kepada Requester untuk diperbaiki.
                </p>

                <label>Alasan Penolakan *</label>

                <textarea
                  className="sap-input sap-textarea"
                  rows={4}
                  value={rejectionReason}
                  onChange={(event) => setRejectionReason(event.target.value)}
                  placeholder="Tuliskan alasan penolakan..."
                  disabled={rejecting}
                />

                <div className="sap-actions">
                  <button
                    type="button"
                    className="sap-btn sap-btn-secondary"
                    onClick={() => {
                      setShowRejectForm(false);
                      setRejectionReason("");
                    }}
                    disabled={rejecting}
                  >
                    Batal
                  </button>

                  <button
                    type="button"
                    className="sap-btn sap-btn-danger"
                    onClick={rejectRequest}
                    disabled={rejecting || !rejectionReason.trim()}
                  >
                    {rejecting ? "Memproses..." : "Konfirmasi Reject"}
                  </button>
                </div>
              </div>
            )}

            {/* READ ONLY */}

            {(isCompleted || (!canEdit && !canApprove)) && (
              <div className="sap-actions">
                <button
                  type="button"
                  className="sap-btn sap-btn-secondary"
                  onClick={() => navigate(targetApprovalUrl)}
                >
                  Kembali
                </button>
              </div>
            )}

            {!canEdit && !canApprove && !isCompleted && (
              <div className="sap-readonly-notice">
                Kamu memiliki akses untuk melihat data ini, tetapi tidak
                memiliki izin untuk mengubah atau menyelesaikan pengajuan.
              </div>
            )}
          </div>
        </details>

        {/* 06 DOKUMEN VENDOR */}

        <details className="sap-accordion">
          <summary>
            <span className="sap-accordion-number">06</span>
            <span className="sap-accordion-heading">
              <strong>Dokumen Vendor</strong>
              <small>Dokumen legalitas yang telah diunggah</small>
            </span>
            <span className="sap-accordion-chevron">⌄</span>
          </summary>

          <div className="sap-accordion-content">
            <VendorDocumentsList documents={latestDocuments} />
          </div>
        </details>
      </div>

      <AlertModal
        isOpen={modal.open}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText}
        cancelText={modal.cancelText}
        showCancel={modal.showCancel}
        isLoading={submitting || savingDraft || rejecting || approving}
        onConfirm={() => {
          const callback = modal.onConfirm;
          closeModal();

          if (callback) callback();
        }}
        onCancel={closeModal}
      />
    </div>
  );
}

/* =========================================================
   READ ONLY FIELD
========================================================= */

const formatSapValue = (value) => {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (Array.isArray(value)) {
    return value.length > 0
      ? value.map((item) => formatSapValue(item)).join(", ")
      : "-";
  }

  if (typeof value === "object") {
    return (
      value.name ||
      value.code ||
      value.category_desc ||
      value.label ||
      value.value ||
      value.id ||
      "-"
    );
  }

  return String(value);
};

function ReadField({
  label,
  value,
  changed,
  oldValue,
  full = false,
  textarea = false,
}) {
  const isChanged =
    changed !== null && changed !== undefined && changed !== false;

  const previousValue =
    oldValue !== undefined
      ? formatSapValue(oldValue)
      : typeof changed === "object"
        ? formatSapValue(changed.old)
        : null;

  return (
    <div className={`sap-field ${full ? "sap-field-full" : ""}`}>
      <label>
        {label}
        {isChanged && <span className="sap-changed-badge">BERUBAH</span>}
      </label>

      {textarea ? (
        <textarea
          className="sap-input sap-textarea"
          value={formatSapValue(value)}
          readOnly
          rows={3}
        />
      ) : (
        <input className="sap-input" value={formatSapValue(value)} readOnly />
      )}

      {isChanged && typeof changed === "object" && (
        <small className="sap-field-hint">Sebelumnya: {previousValue}</small>
      )}
    </div>
  );
}
export default SapDetail;
