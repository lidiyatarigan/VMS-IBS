import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./TaxDetail.css";

import {
  API_BASE_URL,
  getStorageUrl,
  getAuthHeaders,
  getPdfUrl,
} from "../../api/config";

import { AlertModal } from "../../components/common/AlertModal";
import VendorDocumentsList from "../../components/vendors/VendorDocumentsList";

// =====================================================
// HELPER FUNCTIONS
// =====================================================

const parseObject = (value) => {
  if (!value) return {};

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

  return typeof value === "object" && !Array.isArray(value) ? value : {};
};

const parseArray = (value) => {
  if (!value) return [];

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return Array.isArray(value) ? value : [];
};

const firstValue = (...values) =>
  values.find(
    (value) =>
      value !== null && value !== undefined && String(value).trim() !== "",
  );

const getLatestDetail = (details) => {
  const items = parseArray(details);

  if (!items.length) return {};

  return [...items].sort((a, b) => Number(a.id || 0) - Number(b.id || 0))[
    items.length - 1
  ];
};

const getDocumentPath = (document) =>
  firstValue(
    document?.file_path,
    document?.document_path,
    document?.storage_path,
    document?.path,
    document?.file,
    document?.file_url,
    document?.url,
  ) || "";

const getFileName = (path) => {
  if (!path) return "";
  return String(path).split("/").pop();
};

const getDocumentLabel = (document) =>
  firstValue(
    document?.document_name,
    document?.document_type_name,
    document?.document_type,
    document?.name,
    document?.file_name,
    document?.original_name,
    getFileName(getDocumentPath(document)),
  ) || "Dokumen Vendor";

const uniqueDocuments = (documents) => {
  const result = [];
  const seen = new Set();

  documents.forEach((document) => {
    if (!document || typeof document !== "object") return;

    const path = getDocumentPath(document);

    const key =
      document.id != null
        ? `id-${document.id}`
        : `${path}-${document.document_type || document.type || ""}-${document.bank_account_id || ""}`;

    if (seen.has(key)) return;

    seen.add(key);
    result.push(document);
  });

  return result;
};

const normalizeId = (value) =>
  value === null || value === undefined ? "" : String(value);

// =====================================================
// COMPONENT
// =====================================================

function TaxDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  // =====================================================
  // STATE
  // =====================================================

  const [request, setRequest] = useState(null);

  const [permissions, setPermissions] = useState({
    can_view: false,
    can_edit: false,
    can_approve: false,
    is_admin: false,
  });

  const [loading, setLoading] = useState(true);

  const [withholdingTaxes, setWithholdingTaxes] = useState([]);
  const [selectedWithholdingTaxIds, setSelectedWithholdingTaxIds] = useState(
    [],
  );

  const [vendorCategories, setVendorCategories] = useState([]);
  const [accountGroups, setAccountGroups] = useState([]);
  const [reconAccounts, setReconAccounts] = useState([]);
  const [paymentTerms, setPaymentTerms] = useState([]);

  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [processingApproval, setProcessingApproval] = useState(false);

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

  const isProcessing = savingDraft || submitting || processingApproval;

  // =====================================================
  // USER ROLE
  // =====================================================

  let storedUser = {};

  try {
    storedUser = JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    storedUser = {};
  }

  const userRole = String(
    storedUser?.role?.name ||
      storedUser?.role ||
      storedUser?.role_name ||
      storedUser?.roles?.[0]?.name ||
      "",
  )
    .toUpperCase()
    .trim();

  const token = localStorage.getItem("token");

  const handleViewPdf = async () => {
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
    } catch (error) {
      console.error("Gagal membuka PDF:", error);
      pdfWindow.close();

      showAlert({
        type: "error",
        title: "Gagal Membuka PDF",
        message: error.message || "Terjadi kesalahan saat membuka PDF.",
        confirmText: "Mengerti",
      });
    }
  };

  // =====================================================
  // REQUEST TYPE
  // =====================================================

  const requestType = String(request?.request_type || "").toUpperCase();

  const isUpdate =
    requestType === "UPDATE" ||
    requestType === "EXISTING" ||
    request?.is_update === true;

  const targetApprovalUrl = isUpdate
    ? "/approval?type=UPDATE"
    : "/approval?type=NEW";

  const isAdmin =
    userRole === "ADMIN" ||
    storedUser?.is_admin === true ||
    permissions.is_admin;

  // =====================================================
  // MODAL
  // =====================================================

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
    if (isProcessing) return;

    setModal((previous) => ({
      ...previous,
      open: false,
      onConfirm: null,
    }));
  };

  // =====================================================
  // REQUEST DATA
  // =====================================================

  const details = parseArray(request?.details);
  const detailRecord = getLatestDetail(details);

  const vendor = request?.vendor || {};

  const oldData = parseObject(request?.old_data ?? detailRecord?.old_data);

  const newData = parseObject(request?.new_data ?? detailRecord?.new_data);

  const diffMap = parseObject(request?.diff_data ?? detailRecord?.diff_data);

  const displayVendor = {
    ...vendor,
    ...newData,
  };

  const getFieldDiff = (fieldKey, currentValue) => {
    const savedDiff = diffMap[fieldKey];

    if (
      savedDiff &&
      typeof savedDiff === "object" &&
      (Object.prototype.hasOwnProperty.call(savedDiff, "old") ||
        Object.prototype.hasOwnProperty.call(savedDiff, "new"))
    ) {
      return savedDiff;
    }

    if (!isUpdate) return null;

    if (!Object.prototype.hasOwnProperty.call(oldData, fieldKey)) {
      return null;
    }

    const oldValue = oldData[fieldKey];

    const newValue = Object.prototype.hasOwnProperty.call(newData, fieldKey)
      ? newData[fieldKey]
      : currentValue;

    const normalize = (value) => {
      if (value === null || value === undefined) return "";

      if (typeof value === "object") {
        return JSON.stringify(value);
      }

      return String(value).trim();
    };

    if (normalize(oldValue) === normalize(newValue)) {
      return null;
    }

    return {
      old: oldValue,
      new: newValue,
    };
  };

  const formatPreviousValue = (value) => {
    if (value === null || value === undefined || value === "") {
      return "-";
    }

    if (typeof value === "object") {
      return (
        value.name ||
        value.description ||
        value.category_desc ||
        JSON.stringify(value)
      );
    }

    return String(value);
  };

  // =====================================================
  // PERMISSION
  // =====================================================

  const currentStage = String(request?.current_stage || "").toUpperCase();

  const currentStatus = String(request?.status || "").toUpperCase();

  // =====================================================
  // CANCEL APPROVE INFO
  // =====================================================

  const cancelApproveInfo = request?.cancel_approve_info;

  const cancelApproveReason =
    request?.cancellation_reason || cancelApproveInfo?.reason || "-";

  const showCancelApproveInfo =
    Boolean(cancelApproveInfo) &&
    currentStatus === "CANCEL_APPROVE" &&
    currentStage === "TAX" &&
    (userRole === "TAX" || isAdmin);

  const cancelApproveDate = cancelApproveInfo?.acted_at
    ? new Date(cancelApproveInfo.acted_at).toLocaleString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

  const editableStatuses = [
    "PENDING_L3",
    "PENDING_L4",
    "CANCEL_APPROVE",
    "PENDING",
    "UNDER REVIEW",
    "REVISION REQUIRED",
    "DRAFT",
  ];

  const approvableStatuses = [
    "PENDING_L3",
    "PENDING_L4",
    "CANCEL_APPROVE",
    "PENDING",
    "UNDER REVIEW",
    "DRAFT",
  ];

  const hasTaxAccess =
    (permissions.can_edit || permissions.can_approve || isAdmin) &&
    (isAdmin || userRole === "TAX") &&
    currentStage === "TAX";

  // Tax hanya boleh mengedit Withholding Tax untuk New Vendor
  const canEdit =
    !isUpdate && hasTaxAccess && editableStatuses.includes(currentStatus);

  // Untuk Update maupun New Vendor, Tax dapat melakukan approval
  const canApprove = hasTaxAccess && approvableStatuses.includes(currentStatus);

  // =====================================================
  // FETCH REQUEST
  // =====================================================

  const fetchRequest = async () => {
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/vendor-requests/${id}`, {
        headers: getAuthHeaders(false),
      });

      const result = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Mengambil Data",
          message: result.message || "Gagal mengambil data vendor.",
        });
        return;
      }

      const requestData = result.data;

      if (!requestData) {
        showAlert({
          type: "error",
          title: "Data Tidak Ditemukan",
          message: "Data pengajuan vendor tidak ditemukan.",
        });
        return;
      }

      const latestDetail = getLatestDetail(requestData.details);

      const pendingData = parseObject(
        requestData.new_data ?? latestDetail.new_data,
      );

      const pendingDiff = parseObject(
        requestData.diff_data ?? latestDetail.diff_data,
      );

      const normalizedRequest = {
        ...requestData,
        details: parseArray(requestData.details),
        new_data: pendingData,
        diff_data: pendingDiff,
        vendor: requestData.vendor || {},
      };

      setRequest(normalizedRequest);

      setPermissions({
        can_view: Boolean(result.permissions?.can_view),
        can_edit: Boolean(result.permissions?.can_edit),
        can_approve: Boolean(result.permissions?.can_approve),
        is_admin: Boolean(result.permissions?.is_admin),
      });

      let taxSource = pendingData.withholding_tax_ids;

      if (!Array.isArray(taxSource)) {
        taxSource = pendingData.withholding_taxes;
      }

      if (!Array.isArray(taxSource)) {
        taxSource =
          normalizedRequest.vendor?.withholding_taxes ||
          normalizedRequest.vendor?.withholdingTaxes ||
          [];
      }

      const taxIds = parseArray(taxSource)
        .map((item) => {
          if (typeof item === "object" && item !== null) {
            return (
              item.id ??
              item.withholding_tax_id ??
              item.pivot?.withholding_tax_id
            );
          }

          return item;
        })
        .filter((item) => item !== null && item !== undefined && item !== "")
        .map(String);

      setSelectedWithholdingTaxIds(taxIds);

      console.log("TAX REQUEST:", normalizedRequest);
      console.log("TAX DETAIL TERBARU:", latestDetail);
      console.log("TAX NEW DATA:", pendingData);
      console.log("TAX VENDOR:", normalizedRequest.vendor);
    } catch (error) {
      console.error("Error mengambil data request:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Gagal menghubungi server.",
      });
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // FETCH MASTER DATA
  // =====================================================

  const fetchMasterEndpoint = async (endpoint, setter, label) => {
    try {
      const response = await fetch(`${API_BASE_URL}/${endpoint}`, {
        headers: getAuthHeaders(false),
      });

      if (!response.ok) {
        console.warn(`Master ${label} gagal dimuat. HTTP ${response.status}`);
        return;
      }

      const result = await response.json();

      const data = result.data ?? result.items ?? result;

      setter(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(`Gagal mengambil master ${label}:`, error);
    }
  };

  const fetchMasterData = async () => {
    await fetchMasterEndpoint(
      "withholding-taxes",
      setWithholdingTaxes,
      "Withholding Tax",
    );
  };

  const fetchAdditionalMasterData = async () => {
    await Promise.all([
      fetchMasterEndpoint(
        "vendor-categories",
        setVendorCategories,
        "Kategori Vendor",
      ),
      fetchMasterEndpoint("account-groups", setAccountGroups, "Account Group"),
      fetchMasterEndpoint("recon-accounts", setReconAccounts, "Recon Account"),
      fetchMasterEndpoint("payment-terms", setPaymentTerms, "Payment Terms"),
    ]);
  };

  // =====================================================
  // TAX SELECTION
  // =====================================================

  const toggleWithholdingTax = (taxId) => {
    const idString = String(taxId);

    setSelectedWithholdingTaxIds((previous) => {
      if (previous.includes(idString)) {
        return previous.filter((item) => item !== idString);
      }

      return [...previous, idString];
    });
  };

  // =====================================================
  // BACK
  // =====================================================

  const confirmBack = () => {
    showAlert({
      type: "warning",
      title: "Kembali ke Approval?",
      message: "Perubahan yang belum disimpan tidak akan dikirim.",
      confirmText: "Ya, Kembali",
      cancelText: "Lanjut Periksa",
      showCancel: true,
      onConfirm: () => navigate(targetApprovalUrl),
    });
  };

  // =====================================================
  // SUBMIT TAX
  // =====================================================

  const submitTax = () => {
    if (selectedWithholdingTaxIds.length === 0) {
      showAlert({
        type: "error",
        title: "Withholding Tax Belum Dipilih",
        message: "Silakan pilih minimal satu jenis Withholding Tax.",
      });
      return;
    }

    showAlert({
      type: "warning",
      title: "Kirim Data ke SAP?",
      message:
        "Data Tax akan disimpan dan approval diteruskan ke tahap berikutnya.",
      confirmText: "Ya, Kirim",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: processSubmitTax,
    });
  };

  const processSubmitTax = async () => {
    try {
      setSubmitting(true);

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/tax`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify({
            withholding_tax_ids: selectedWithholdingTaxIds.map(Number),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menyetujui Tax",
          message: result.message || "Gagal menyimpan dan menyetujui data Tax.",
        });
        return;
      }

      showAlert({
        type: "success",
        title: "Approval Tax Berhasil",
        message:
          result.message ||
          "Data Tax berhasil disimpan dan diteruskan ke tahap berikutnya.",
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("Error submit Tax:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Terjadi kesalahan saat menyetujui data Tax.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // =====================================================
  // SAVE TAX DRAFT
  // =====================================================

  const saveTaxDraft = () => {
    showAlert({
      type: "warning",
      title: "Simpan Draft Tax?",
      message:
        "Data akan disimpan sebagai Draft dan belum dikirim ke tahap selanjutnya.",
      confirmText: "Ya, Simpan Draft",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: processSaveTaxDraft,
    });
  };

  const processSaveTaxDraft = async () => {
    try {
      setSavingDraft(true);

      const url = `${API_BASE_URL}/vendor-requests/${id}/tax/draft`;

      const payload = {
        withholding_tax_ids: selectedWithholdingTaxIds.map(Number),
      };

      console.group("========== DEBUG SAVE TAX DRAFT ==========");
      console.log("Request ID:", id);
      console.log("User Login:", storedUser);
      console.log("User Role:", userRole);
      console.log("Current Stage:", currentStage);
      console.log("Current Status:", currentStatus);
      console.log("Can Edit:", canEdit);
      console.log("API URL:", url);
      console.log("Payload:", payload);
      console.log("Headers:", getAuthHeaders(true));
      console.groupEnd();

      const response = await fetch(url, {
        method: "POST",
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      });

      console.log("========== TAX DRAFT RESPONSE ==========");
      console.log("HTTP Status:", response.status);
      console.log("HTTP OK:", response.ok);

      const responseText = await response.text();

      console.log("Raw Response:", responseText);

      let result = {};

      try {
        result = responseText ? JSON.parse(responseText) : {};
      } catch (parseError) {
        console.error("Response bukan JSON:", parseError);
      }

      console.log("Parsed Response:", result);

      if (!response.ok) {
        console.error("SAVE TAX DRAFT FAILED:", result);

        showAlert({
          type: "error",
          title: "Gagal Menyimpan Draft",
          message:
            result.message ||
            `Gagal menyimpan Draft Tax. HTTP ${response.status}`,
        });
        return;
      }

      console.log("SAVE TAX DRAFT SUCCESS:", result);

      showAlert({
        type: "success",
        title: "Draft Berhasil Disimpan",
        message: result.message || "Data Tax berhasil disimpan sebagai Draft.",
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("========== ERROR SAVE TAX DRAFT ==========");
      console.error("Error:", error);
      console.error("Stack:", error.stack);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: error.message || "Gagal menyimpan Draft Tax.",
      });
    } finally {
      setSavingDraft(false);
    }
  };

  // =====================================================
  // APPROVE / REJECT / CANCEL APPROVE
  // =====================================================

  const handleApproval = async (action) => {
    if (currentStage !== "TAX") {
      showAlert({
        type: "error",
        title: "Aksi Tidak Diizinkan",
        message: "Pengajuan tidak berada pada tahap Tax.",
      });
      return;
    }

    const isReject = action === "reject";
    const isCancel = action === "cancel-approve";
    const isApprove = action === "approve";

    const reason = isReject ? rejectionReason.trim() : cancelReason.trim();

    if ((isReject || isCancel) && !reason) {
      showAlert({
        type: "error",
        title: "Alasan Belum Diisi",
        message: "Silakan isi alasan terlebih dahulu.",
      });
      return;
    }

    try {
      setProcessingApproval(true);

      const body = isReject
        ? { rejection_reason: reason }
        : isCancel
          ? {
              reason,
              cancellation_reason: reason,
            }
          : {};

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/${id}/${action}`,
        {
          method: "POST",
          headers: getAuthHeaders(true),
          body: JSON.stringify(body),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Aksi Gagal",
          message: result.message || "Terjadi kesalahan.",
        });
        return;
      }

      setShowRejectForm(false);
      setRejectionReason("");
      setShowCancelForm(false);
      setCancelReason("");

      showAlert({
        type: "success",
        title: isReject
          ? "Pengajuan Berhasil Ditolak"
          : isCancel
            ? "Approval Berhasil Dibatalkan"
            : "Pengajuan Berhasil Disetujui",
        message:
          result.message ||
          (isReject
            ? "Pengajuan dikembalikan kepada Requester."
            : isCancel
              ? "Approval berhasil dibatalkan."
              : "Pengajuan berhasil disetujui dan diteruskan ke tahap berikutnya."),
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("Error approval Tax:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Gagal menghubungi server.",
      });
    } finally {
      setProcessingApproval(false);
    }
  };

  // =====================================================
  // REJECT FORM
  // =====================================================

  const openRejectForm = () => {
    setRejectionReason("");
    setShowCancelForm(false);
    setShowRejectForm(true);
  };

  const confirmReject = () => {
    if (!rejectionReason.trim()) {
      showAlert({
        type: "error",
        title: "Alasan Penolakan Belum Diisi",
        message: "Mohon isi alasan penolakan terlebih dahulu.",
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
      onConfirm: () => handleApproval("reject"),
    });
  };

  // =====================================================
  // USE EFFECT
  // =====================================================

  useEffect(() => {
    setRequest(null);
    setLoading(true);
    setSelectedWithholdingTaxIds([]);

    fetchRequest();
    fetchMasterData();
    fetchAdditionalMasterData();
  }, [id]);

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <div className="account-detail-page">
        <div className="account-detail-card">
          <div className="account-detail-loading">Memuat data vendor...</div>
        </div>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="account-detail-page">
        <div className="account-detail-card">
          Data vendor request tidak ditemukan.
        </div>
      </div>
    );
  }

  // =====================================================
  // BANK ACCOUNTS
  // =====================================================

  const pendingBankAccounts = parseArray(
    newData.bank_accounts ?? newData.bankAccounts,
  );

  const savedBankAccounts = parseArray(
    vendor.bank_accounts ?? vendor.bankAccounts,
  );

  const bankAccounts =
    pendingBankAccounts.length > 0 ? pendingBankAccounts : savedBankAccounts;

  const formatBankAccount = (data) => {
    if (!data) return "-";

    if (typeof data === "string") return data;

    const formatSingleBank = (bank) => {
      if (!bank || typeof bank !== "object") {
        return String(bank ?? "-");
      }

      return [
        `Bank Name: ${bank.bank_name || bank.bank || "-"}`,
        `Account Number: ${bank.account_number || bank.rekening || "-"}`,
        `Account Name: ${bank.account_name || bank.beneficiary || "-"}`,
        `Swift Code: ${bank.swift_code || "-"}`,
      ].join("\n");
    };

    if (Array.isArray(data)) {
      return data.map(formatSingleBank).join("\n\n");
    }

    return formatSingleBank(data);
  };

  // =====================================================
  // CATEGORY & SUBCATEGORY
  // =====================================================

  const findCategory = (item) => {
    const nestedCategory = parseObject(
      item?.category || item?.vendor_category || item?.vendorCategory,
    );

    const categoryId = firstValue(
      item?.category_id,
      item?.vendor_category_id,
      nestedCategory?.id,
    );

    const categoryCode = firstValue(
      item?.cat_code,
      item?.category_code,
      nestedCategory?.cat_code,
    );

    const masterCategory = vendorCategories.find(
      (category) =>
        (categoryId != null && String(category.id) === String(categoryId)) ||
        (categoryCode && String(category.cat_code) === String(categoryCode)),
    );

    return {
      ...(masterCategory || {}),
      ...nestedCategory,
    };
  };

  const vendorSubcategories = parseArray(
    firstValue(
      newData.vendor_subcategories,
      newData.vendorSubcategories,
      vendor.vendor_subcategories,
      vendor.vendorSubcategories,
    ),
  );

  const categoryRows = Object.values(
    vendorSubcategories.reduce((result, item) => {
      const category = findCategory(item);

      const categoryName =
        firstValue(
          category.category_desc,
          category.name,
          category.category_name,
          item.category_desc,
          item.category_name,
          typeof item.category === "string" ? item.category : null,
          item.category_other,
        ) || "-";

      const subcategory = parseObject(
        item.subcategory || item.vendor_subcategory || item.subCategory,
      );

      const subcategoryName =
        firstValue(
          typeof item.subcategory === "string" ? item.subcategory : null,
          subcategory.subcategory_name,
          subcategory.name,
          subcategory.subcategory_desc,
          item.subcategory_name,
          item.subcategory_desc,
          item.subcategory_other,
        ) || "-";

      if (!result[categoryName]) {
        result[categoryName] = {
          category: categoryName,
          subcategories: [],
        };
      }

      if (
        subcategoryName !== "-" &&
        !result[categoryName].subcategories.includes(subcategoryName)
      ) {
        result[categoryName].subcategories.push(subcategoryName);
      }

      return result;
    }, {}),
  );

  // =====================================================
  // DOCUMENTS
  // =====================================================

  const requestDocuments = [
    ...parseArray(request.documents),
    ...parseArray(request.documents?.documents),
    ...parseArray(newData.documents),
    ...parseArray(newData.vendor_documents),
    ...parseArray(detailRecord?.documents),
    ...parseArray(detailRecord?.vendor_documents),
  ];

  const vendorDocuments = [
    ...parseArray(vendor.documents),
    ...parseArray(vendor.vendor_documents),
  ];

  const nestedBankDocuments = bankAccounts.flatMap((bank) =>
    parseArray(bank.documents).map((document) => ({
      ...document,
      bank_account_id:
        document.bank_account_id ??
        document.bankAccountId ??
        bank.id ??
        bank.bank_account_id ??
        null,
    })),
  );

  const allDocuments = uniqueDocuments([
    ...vendorDocuments,
    ...requestDocuments,
    ...nestedBankDocuments,
  ]);

  const isBankDocument = (document) => {
    const type = String(
      document?.document_type || document?.documentType || document?.type || "",
    ).toUpperCase();

    return (
      document?.bank_account_id != null ||
      document?.bankAccountId != null ||
      type === "REKENING" ||
      type.includes("BANK")
    );
  };

  const generalDocuments = allDocuments.filter(
    (document) => !isBankDocument(document),
  );

  const allBankDocuments = allDocuments.filter(isBankDocument);

  console.log("BANK ACCOUNTS DETAIL:", JSON.stringify(bankAccounts, null, 2));

  console.log(
    "ALL BANK DOCUMENTS DETAIL:",
    JSON.stringify(allBankDocuments, null, 2),
  );

  console.log(
    "DOCUMENTS PER BANK DETAIL:",
    JSON.stringify(
      bankAccounts.map((bank) => ({
        id: bank.id,
        bank_account_id: bank.bank_account_id,
        bank_name: bank.bank_name,
        documents: bank.documents,
      })),
      null,
      2,
    ),
  );
  // =====================================================
  // PAYMENT TERM DISPLAY
  // =====================================================

  const paymentTermId = firstValue(
    newData.payment_term_id,
    displayVendor.payment_term_id,
    displayVendor.payment_term?.id,
    vendor.payment_term_id,
  );

  const selectedPaymentTerm = paymentTerms.find(
    (item) => String(item.id) === String(paymentTermId),
  );

  const paymentTermValue =
    firstValue(
      newData.payment_term_other,
      displayVendor.payment_term_other,
      displayVendor.payment_term?.name,
      displayVendor.payment_term?.payment_term_name,
      displayVendor.payment_term?.term_name,
      displayVendor.payment_term?.description,
      selectedPaymentTerm?.name,
      selectedPaymentTerm?.payment_term_name,
      selectedPaymentTerm?.term_name,
      selectedPaymentTerm?.description,
    ) || (paymentTermId ? `ID ${paymentTermId} (nama belum ditemukan)` : "-");

  // =====================================================
  // ACCOUNTING DISPLAY
  // =====================================================

  const accountGroupId = firstValue(
    newData.account_group_id,
    displayVendor.account_group_id,
    displayVendor.account_group?.id,
    vendor.account_group_id,
  );

  const reconAccountId = firstValue(
    newData.recon_account_id,
    displayVendor.recon_account_id,
    displayVendor.recon_account?.id,
    vendor.recon_account_id,
  );

  const accountGroup = parseObject(
    displayVendor.account_group || vendor.account_group,
  );

  const reconAccount = parseObject(
    displayVendor.recon_account || vendor.recon_account,
  );

  const masterAccountGroup = accountGroups.find(
    (item) =>
      String(item.id) === String(accountGroupId) ||
      String(item.code) === String(accountGroupId),
  );

  const masterReconAccount = reconAccounts.find(
    (item) =>
      String(item.id) === String(reconAccountId) ||
      String(item.code) === String(reconAccountId),
  );

  const accountGroupName = firstValue(
    masterAccountGroup?.name,
    masterAccountGroup?.account_group_name,
    masterAccountGroup?.description,
    masterAccountGroup?.account_group_desc,
    accountGroup.name,
    accountGroup.account_group_name,
    accountGroup.description,
    accountGroup.account_group_desc,
  );

  const reconAccountName = firstValue(
    masterReconAccount?.name,
    masterReconAccount?.recon_account_name,
    masterReconAccount?.description,
    masterReconAccount?.recon_account_desc,
    reconAccount.name,
    reconAccount.recon_account_name,
    reconAccount.description,
    reconAccount.recon_account_desc,
  );

  const accountGroupValue =
    newData.account_group_other ||
    displayVendor.account_group_other ||
    accountGroupName ||
    (accountGroupId ? `ID ${accountGroupId} (nama belum ditemukan)` : "-");

  const reconAccountValue =
    newData.recon_account_other ||
    displayVendor.recon_account_other ||
    reconAccountName ||
    (reconAccountId ? `ID ${reconAccountId} (nama belum ditemukan)` : "-");

  // =====================================================
  // TAX DISPLAY
  // =====================================================

  const masterVendorTaxes = parseArray(
    vendor.withholding_taxes ?? vendor.withholdingTaxes,
  );

  // Ambil data Withholding Tax sebelumnya dari snapshot old_data
  const oldTaxSource =
    oldData.withholding_tax_ids ??
    oldData.withholding_taxes ??
    oldData.withholdingTaxes;

  const hasOldTaxSnapshot =
    Object.prototype.hasOwnProperty.call(oldData, "withholding_tax_ids") ||
    Object.prototype.hasOwnProperty.call(oldData, "withholding_taxes") ||
    Object.prototype.hasOwnProperty.call(oldData, "withholdingTaxes");

  const oldTaxItems = parseArray(oldTaxSource);

  const extractTaxIds = (items) =>
    parseArray(items)
      .map((item) => {
        if (typeof item === "object" && item !== null) {
          return (
            item.id ?? item.withholding_tax_id ?? item.pivot?.withholding_tax_id
          );
        }

        return item;
      })
      .filter((item) => item !== null && item !== undefined && item !== "")
      .map(String)
      .sort();

  const oldTaxIds = extractTaxIds(oldTaxItems);
  const currentTaxIds = extractTaxIds(selectedWithholdingTaxIds);

  const taxChanged =
    isUpdate &&
    hasOldTaxSnapshot &&
    JSON.stringify(oldTaxIds) !== JSON.stringify(currentTaxIds);

  const getTaxNames = (ids, savedItems = []) =>
    ids.map((taxId) => {
      const master = withholdingTaxes.find(
        (item) => String(item.id) === String(taxId),
      );

      const saved = parseArray(savedItems).find(
        (item) => String(item.id ?? item.withholding_tax_id) === String(taxId),
      );

      return (
        master?.name ||
        master?.description ||
        master?.tax_name ||
        saved?.name ||
        saved?.description ||
        saved?.tax_name ||
        `Tax ID ${taxId}`
      );
    });

  const taxNames = getTaxNames(selectedWithholdingTaxIds, masterVendorTaxes);

  const oldTaxNames = getTaxNames(oldTaxIds, oldTaxItems);

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="account-detail-page">
      <div className="account-detail-card">
        {/* HEADER */}

        <div className="account-detail-header">
          <div>
            <h4>Detail Pengajuan Vendor</h4>
            <p>{displayVendor.nama_perusahaan || "Detail data vendor"}</p>
          </div>
        </div>

        {/* CANCEL APPROVE NOTICE */}

        {showCancelApproveInfo && (
          <div className="cancellation-notice-banner">
            <div className="cancellation-notice-header">
              <div className="d-flex align-items-center gap-2">
                <span style={{ fontSize: "18px" }}>⚠️</span>

                <h5 className="cancellation-notice-title">
                  Approval Dibatalkan
                </h5>
              </div>

              <span className="cancellation-notice-badge">Rollback</span>
            </div>

            <div className="cancellation-notice-body">
              <div className="cancellation-notice-detail">
                <strong>Dibatalkan oleh:</strong>{" "}
                {cancelApproveInfo?.name || "-"}
              </div>

              <div className="cancellation-notice-detail">
                <strong>Tahap pembatalan:</strong>{" "}
                {cancelApproveInfo?.stage_label ||
                  cancelApproveInfo?.stage ||
                  "-"}
              </div>

              <div className="cancellation-notice-detail">
                <strong>Tanggal pembatalan:</strong> {cancelApproveDate}
              </div>

              <div className="mt-2">
                <div className="text-muted small mb-1">
                  <strong>Alasan Pembatalan:</strong>
                </div>

                <div className="cancellation-notice-reason">
                  {cancelApproveReason}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DATA REQUESTER */}

        <div className="account-section">
          <div className="account-section-header">
            <div>
              <h5 className="account-section-title">Data Requester</h5>

              <p className="account-section-description">
                Data vendor yang telah diisi oleh Requester.
              </p>
            </div>

            <button
              type="button"
              onClick={handleViewPdf}
              className="account-view-pdf-button"
            >
              <i className="bi bi-file-earmark-pdf-fill"></i>
              <span>Lihat PDF</span>
            </button>
          </div>

          <div className="row account-detail-row">
            {[
              [
                "Nama Perusahaan",
                displayVendor.nama_perusahaan,
                "nama_perusahaan",
              ],
              ["Search Term", displayVendor.search_term, "search_term"],
              ["Business Type", displayVendor.business_type, "business_type"],
              ["City", displayVendor.city, "city"],
              ["Postal Code", displayVendor.postal_code, "postal_code"],
              ["Country", displayVendor.country, "country"],
              ["Telephone", displayVendor.phone, "phone"],
              ["Mobile Phone", displayVendor.mobile_phone, "mobile_phone"],
              ["Fax", displayVendor.fax, "fax"],
              ["Contact Person", displayVendor.pic_vendor, "pic_vendor"],
              ["Email", displayVendor.email, "email"],
              ["NPWP", displayVendor.npwp, "npwp"],
              ["Due Date Payment", paymentTermValue, "payment_term_id"],
              [
                "Order Currency",
                displayVendor.order_currency_other ||
                  displayVendor.order_currency,
                "order_currency",
              ],
            ].map(([label, value, fieldKey]) => {
              const diff = getFieldDiff(fieldKey, value);

              return (
                <div
                  className={`col-md-6 account-detail-field ${
                    diff ? "field-has-diff" : ""
                  }`}
                  key={label}
                >
                  <label className="account-detail-label">
                    {label}

                    {diff && <span className="field-diff-badge">BERUBAH</span>}
                  </label>

                  <input
                    className="account-detail-input"
                    value={
                      typeof value === "object"
                        ? value?.name || value?.description || ""
                        : (value ?? "")
                    }
                    readOnly
                  />

                  {diff && (
                    <div className="field-old-hint">
                      <strong>Nilai sebelumnya:</strong>{" "}
                      <span>{formatPreviousValue(diff.old)}</span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* STREET ADDRESS */}

            <div
              className={`col-12 account-detail-field ${
                getFieldDiff("address", displayVendor.address)
                  ? "field-has-diff"
                  : ""
              }`}
            >
              <label className="account-detail-label">
                Street Address
                {getFieldDiff("address", displayVendor.address) && (
                  <span className="field-diff-badge">BERUBAH</span>
                )}
              </label>

              <textarea
                className="account-detail-input account-detail-textarea"
                value={displayVendor.address || ""}
                readOnly
              />

              {getFieldDiff("address", displayVendor.address) && (
                <div className="field-old-hint">
                  <strong>Nilai sebelumnya:</strong>{" "}
                  <span>
                    {formatPreviousValue(
                      getFieldDiff("address", displayVendor.address).old,
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* COMPANY CODE */}

            <div className="col-md-6 account-detail-field">
              <label className="account-detail-label">
                Company Code / Purchasing Organization
              </label>

              <input
                className="account-detail-input"
                value={
                  displayVendor.company_code_purch_org ||
                  "1200 / 1300 - All Comp. Code"
                }
                readOnly
              />
            </div>
          </div>

          {/* CATEGORY & SUBCATEGORY */}

          <div className="account-subsection">
            <h6 className="account-subsection-title">
              Kategori dan Subkategori Vendor
            </h6>

            {categoryRows.length > 0 ? (
              <div className="account-table-wrapper">
                <table className="account-category-table">
                  <thead>
                    <tr>
                      <th style={{ width: "60px" }}>No.</th>
                      <th>Kategori</th>
                      <th>Subkategori</th>
                    </tr>
                  </thead>

                  <tbody>
                    {categoryRows.map((item, index) => (
                      <tr key={`${item.category}-${index}`}>
                        <td className="account-table-number">{index + 1}</td>

                        <td className="account-category-name">
                          {item.category}
                        </td>

                        <td>
                          <div className="d-flex flex-wrap gap-2">
                            {item.subcategories.map((subcategory) => (
                              <span
                                key={subcategory}
                                className="account-subcategory-badge"
                              >
                                {subcategory}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="account-table-empty">
                Belum ada kategori dan subkategori vendor.
              </div>
            )}
          </div>
        </div>

        {/* DATA BANK */}

        <div className="account-subsection account-bank-section">
          <h6 className="account-subsection-title">Data Bank</h6>

          <p className="account-bank-description">
            Seluruh rekening bank vendor beserta dokumen pendukungnya.
          </p>

          {diffMap.bank_accounts && (
            <div className="vcc-old-box mb-3">
              <span className="vcc-tag">Perubahan Rekening Bank Diajukan</span>

              <div style={{ whiteSpace: "pre-line" }}>
                <strong>Rekening Sebelumnya di Master:</strong>
                <br />
                {formatBankAccount(diffMap.bank_accounts.old)}
              </div>
            </div>
          )}

          {bankAccounts.length > 0 ? (
            <div className="account-bank-list">
              {bankAccounts.map((bank, index) => {
                const bankId = firstValue(bank.id, bank.bank_account_id);

                const nestedDocuments = parseArray(bank.documents);

                const matchedById = allBankDocuments.filter((document) => {
                  const documentBankId = firstValue(
                    document.bank_account_id,
                    document.bankAccountId,
                  );

                  return (
                    bankId != null &&
                    documentBankId != null &&
                    normalizeId(documentBankId) === normalizeId(bankId)
                  );
                });

                let bankDocuments = [];

                if (nestedDocuments.length > 0 || matchedById.length > 0) {
                  // Prioritaskan dokumen yang memiliki relasi ID rekening.
                  bankDocuments = uniqueDocuments([
                    ...nestedDocuments,
                    ...matchedById,
                  ]);
                } else if (
                  bankId == null &&
                  bankAccounts.length === allBankDocuments.length
                ) {
                  // Fallback untuk CREATE:
                  // ID rekening belum tersedia di new_data,
                  // tetapi jumlah dokumen sama dengan jumlah rekening.
                  bankDocuments = [allBankDocuments[index]];
                }

                return (
                  <div
                    className="account-bank-card"
                    key={bankId ?? `bank-${index}`}
                  >
                    <div className="account-bank-card-header">
                      <div className="account-bank-card-heading">
                        <div className="account-bank-icon">⌂</div>

                        <div>
                          <h6 className="account-bank-card-title">
                            Rekening Bank {index + 1}
                          </h6>

                          <p className="account-bank-card-subtitle">
                            Informasi rekening vendor
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="row account-detail-row account-bank-fields">
                      {[
                        ["Bank Name", bank.bank_name ?? bank.bank],
                        [
                          "Bank Account Number",
                          bank.account_number ?? bank.rekening,
                        ],
                        [
                          "Beneficiary",
                          bank.account_name ??
                            bank.benificiary ??
                            bank.beneficiary,
                        ],
                        ["Swift Code", bank.swift_code],
                      ].map(([label, value]) => (
                        <div
                          className="col-md-6 account-detail-field"
                          key={label}
                        >
                          <label className="account-detail-label">
                            {label}
                          </label>

                          <input
                            className="account-detail-input account-bank-input"
                            value={value || "-"}
                            readOnly
                          />
                        </div>
                      ))}
                    </div>

                    {/* BANK DOCUMENTS */}

                    <div className="account-bank-document">
                      <h6 className="account-bank-document-heading">
                        Dokumen Rekening Bank
                      </h6>

                      {bankDocuments.length > 0 ? (
                        <div className="account-bank-document-list">
                          {bankDocuments.map((document, docIndex) => {
                            const filePath = getDocumentPath(document);

                            const fileName =
                              document.file_name ||
                              document.original_name ||
                              getFileName(filePath) ||
                              getDocumentLabel(document);

                            if (!filePath) return null;

                            const fileUrl = getStorageUrl(filePath);

                            return (
                              <div
                                key={document.id || docIndex}
                                className="account-bank-document-item"
                              >
                                <span>{fileName}</span>

                                {fileUrl && (
                                  <a
                                    href={fileUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Lihat Dokumen
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="account-bank-document-empty">
                          Belum ada dokumen rekening yang diunggah.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="account-bank-empty">
              Belum ada data rekening bank.
            </div>
          )}
        </div>

        {/* GENERAL VENDOR DOCUMENTS */}

        <div className="account-document-section">
          <h5 className="account-section-title">Dokumen Vendor</h5>

          <p className="account-section-description">
            Dokumen pendukung yang telah diunggah oleh Requester.
          </p>

          {generalDocuments.length > 0 ? (
            <VendorDocumentsList documents={generalDocuments} />
          ) : (
            <div className="account-table-empty">
              Belum ada dokumen umum vendor yang diunggah.
            </div>
          )}
        </div>

        {/* DATA ACCOUNTING */}

        <div className="account-section">
          <h5 className="account-section-title">Data Accounting</h5>

          <div className="row account-detail-row">
            <div className="col-md-6 account-detail-field">
              <label className="account-detail-label">Account Group</label>

              <input
                className="account-detail-input"
                value={accountGroupValue}
                readOnly
              />
            </div>

            <div className="col-md-6 account-detail-field">
              <label className="account-detail-label">Recon Account</label>

              <input
                className="account-detail-input"
                value={reconAccountValue}
                readOnly
              />
            </div>

            <div className="col-md-6 account-detail-field">
              <label className="account-detail-label">Payment Method</label>

              <input
                className="account-detail-input"
                value={displayVendor.payment_method || ""}
                readOnly
              />
            </div>
          </div>
        </div>

        {/* DATA TAX */}

        <div className="account-section account-input-section">
          <h5 className="account-section-title">Data Tax</h5>

          <p className="account-section-description">
            {isUpdate
              ? "Informasi Withholding Tax hanya ditampilkan untuk diperiksa. Perubahan tidak dapat dilakukan pada proses Update Vendor."
              : canEdit
                ? "Lengkapi informasi Tax untuk vendor ini."
                : "Informasi Withholding Tax yang dipilih."}
          </p>

          <div className="row account-detail-row">
            <div className="col-12 account-detail-field">
              <label className="account-detail-label">
                Withholding Tax
                {canEdit && <span className="text-danger"> *</span>}
                {taxChanged && (
                  <span className="field-diff-badge">BERUBAH</span>
                )}
              </label>

              {isUpdate && hasOldTaxSnapshot && (
                <div className="field-old-hint">
                  <strong>Nilai sebelumnya:</strong>{" "}
                  <span>
                    {oldTaxNames.length > 0
                      ? oldTaxNames.join(", ")
                      : "Tidak ada Withholding Tax"}
                  </span>
                </div>
              )}

              <p className="account-section-description">
                Pilih satu atau beberapa jenis Withholding Tax yang sesuai.
              </p>

              {withholdingTaxes.length > 0 ? (
                <div className="withholding-tax-grid">
                  {withholdingTaxes.map((item) => {
                    const taxId = String(item.id);

                    const checked = selectedWithholdingTaxIds.includes(taxId);

                    return (
                      <label
                        key={item.id}
                        className={`withholding-tax-option ${
                          checked ? "selected" : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="withholding-tax-checkbox"
                          checked={checked}
                          onChange={() => toggleWithholdingTax(item.id)}
                          disabled={!canEdit || isProcessing}
                        />

                        <span className="withholding-tax-name">
                          {item.name ||
                            item.description ||
                            item.tax_name ||
                            `Tax ${item.id}`}
                        </span>

                        {checked && (
                          <span className="withholding-tax-checkmark">
                            Terpilih
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="alert alert-warning">
                  Data master Withholding Tax belum tersedia.
                </div>
              )}
            </div>
          </div>

          {/* ACTION BUTTONS */}

          {(canEdit || canApprove) && !showRejectForm && !showCancelForm && (
            <div className="account-detail-actions">
              <button
                type="button"
                className="account-detail-cancel"
                onClick={confirmBack}
                disabled={isProcessing}
              >
                Kembali
              </button>

              {isUpdate ? (
                canApprove && (
                  <>
                    <button
                      type="button"
                      className="account-detail-reject"
                      onClick={openRejectForm}
                      disabled={isProcessing}
                    >
                      Reject
                    </button>

                    <button
                      type="button"
                      className="account-detail-save"
                      onClick={() => handleApproval("approve")}
                      disabled={isProcessing}
                    >
                      {processingApproval ? "Memproses..." : "Approve"}
                    </button>
                  </>
                )
              ) : (
                <>
                  {canEdit && (
                    <button
                      type="button"
                      className="account-detail-draft"
                      onClick={saveTaxDraft}
                      disabled={isProcessing}
                    >
                      {savingDraft ? "Menyimpan..." : "Simpan Draft"}
                    </button>
                  )}

                  {canApprove && (
                    <>
                      <button
                        type="button"
                        className="account-detail-reject"
                        onClick={openRejectForm}
                        disabled={isProcessing}
                      >
                        Reject
                      </button>

                      <button
                        type="button"
                        className="account-detail-cancel-approve"
                        onClick={() => {
                          setCancelReason("");
                          setShowCancelForm(true);
                          setShowRejectForm(false);
                        }}
                        disabled={isProcessing}
                      >
                        Cancel Approve
                      </button>
                    </>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      className="account-detail-save"
                      onClick={submitTax}
                      disabled={isProcessing}
                    >
                      {submitting ? "Mengirim..." : "Simpan & Kirim"}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* CANCEL APPROVE FORM */}

          {showCancelForm && canApprove && (
            <div className="account-reject-form account-cancel-form">
              <h6>Alasan Pembatalan Approval (Cancel Approve)</h6>

              <p className="account-section-description">
                Pengajuan akan di-rollback ke Level 3 (Accounting) beserta
                alasan pembatalan ini agar dapat diperbaiki.
              </p>

              <label className="account-detail-label">
                Alasan Pembatalan <span className="text-danger">*</span>
              </label>

              <textarea
                className="account-detail-input account-detail-textarea"
                rows={4}
                placeholder="Tuliskan alasan pembatalan approval secara jelas..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={isProcessing}
              />

              <div className="account-detail-actions">
                <button
                  type="button"
                  className="account-detail-cancel"
                  onClick={() => {
                    setShowCancelForm(false);
                    setCancelReason("");
                  }}
                  disabled={isProcessing}
                >
                  Batal
                </button>

                <button
                  type="button"
                  className="account-detail-cancel-approve"
                  onClick={() => {
                    if (!cancelReason.trim()) {
                      showAlert({
                        type: "error",
                        title: "Alasan Pembatalan Belum Diisi",
                        message:
                          "Silakan isi alasan pembatalan approval terlebih dahulu.",
                      });
                      return;
                    }

                    showAlert({
                      type: "warning",
                      title: "Batalkan Approval?",
                      message:
                        "Pengajuan akan di-rollback ke Level 3 (Accounting).",
                      confirmText: "Ya, Rollback",
                      cancelText: "Kembali",
                      showCancel: true,
                      onConfirm: () => handleApproval("cancel-approve"),
                    });
                  }}
                  disabled={isProcessing || !cancelReason.trim()}
                >
                  {processingApproval
                    ? "Memproses..."
                    : "Konfirmasi Cancel Approve"}
                </button>
              </div>
            </div>
          )}

          {/* REJECT FORM */}
          {showRejectForm && canApprove && (
            <div className="procurement-reject-panel">
              <div className="procurement-reject-panel-header">
                <span className="procurement-reject-panel-icon">!</span>

                <div>
                  <h6>Alasan Penolakan</h6>
                  <p>
                    Pengajuan akan dikembalikan kepada Requester untuk
                    diperbaiki.
                  </p>
                </div>
              </div>

              <div className="procurement-reject-field">
                <label className="account-detail-label">
                  Alasan Penolakan <span className="text-danger">*</span>
                </label>

                <textarea
                  className="account-detail-input account-detail-textarea"
                  rows={4}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Tuliskan alasan penolakan secara jelas..."
                  disabled={isProcessing}
                />
              </div>

              <div className="procurement-reject-actions">
                <button
                  type="button"
                  className="account-detail-cancel"
                  onClick={() => {
                    setShowRejectForm(false);
                    setRejectionReason("");
                  }}
                  disabled={isProcessing}
                >
                  Batal
                </button>

                <button
                  type="button"
                  className="procurement-reject-confirm"
                  onClick={confirmReject}
                  disabled={isProcessing || !rejectionReason.trim()}
                >
                  Konfirmasi Reject
                </button>
              </div>
            </div>
          )}

          {/* READ ONLY BACK BUTTON */}

          {!canEdit && !canApprove && (
            <>
              <div className="account-detail-actions">
                <button
                  type="button"
                  className="account-detail-cancel"
                  onClick={() => navigate(targetApprovalUrl)}
                >
                  Kembali
                </button>
              </div>

              <div className="alert alert-info mt-3">
                "Halaman ini hanya menampilkan data Tax. Tidak ada tindakan yang
                tersedia untuk akun ini pada tahap sekarang."
              </div>
            </>
          )}
        </div>
      </div>

      {/* ALERT MODAL */}

      <AlertModal
        isOpen={modal.open}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        confirmText={modal.confirmText}
        cancelText={modal.cancelText}
        showCancel={modal.showCancel}
        isLoading={isProcessing}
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

export default TaxDetail;
