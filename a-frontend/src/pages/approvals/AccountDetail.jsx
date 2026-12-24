import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./AccountDetail.css";

import {
  API_BASE_URL as API_URL,
  getStorageUrl,
  getPdfUrl,
} from "../../api/config";
import { AlertModal } from "../../components/common/AlertModal";
import VendorDocumentsList from "../../components/vendors/VendorDocumentsList";

function AccountDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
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
  // STATE
  // =====================================================

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);

  const [permissions, setPermissions] = useState({
    can_view: false,
    can_edit: false,
    can_approve: false,
    is_admin: false,
  });

  const [accountGroups, setAccountGroups] = useState([]);
  const [reconAccounts, setReconAccounts] = useState([]);
  const [categoryList, setCategoryList] = useState([]);
  const [paymentTermList, setPaymentTermList] = useState([]);

  const [accountGroupId, setAccountGroupId] = useState("");
  const [accountGroupOther, setAccountGroupOther] = useState("");
  const [reconAccountId, setReconAccountId] = useState("");
  const [reconAccountOther, setReconAccountOther] = useState("");

  const [saving, setSaving] = useState(false);
  const [processingApproval, setProcessingApproval] = useState(false);

  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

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

  // =====================================================
  // HELPER
  // =====================================================

  const parseData = (value) => {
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

  const getArrayData = (result) => {
    if (Array.isArray(result)) return result;
    if (Array.isArray(result?.data)) return result.data;
    if (Array.isArray(result?.data?.data)) return result.data.data;
    return [];
  };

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
    if (saving || processingApproval) return;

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

    if (callback) callback();
  };

  // =====================================================
  // REQUEST TYPE
  // =====================================================

  const isUpdate =
    request?.is_update ||
    request?.request_type === "UPDATE" ||
    request?.request_type === "EXISTING";

  const targetApprovalUrl = isUpdate
    ? "/approval?type=UPDATE"
    : "/approval?type=NEW";

  // =====================================================
  // USER & PERMISSION
  // =====================================================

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

  const cancelApproveInfo = request?.cancel_approve_info;

  const cancelApproveReason =
    request?.cancellation_reason || cancelApproveInfo?.reason || "-";

  const showCancelApproveInfo =
    Boolean(cancelApproveInfo) &&
    String(request?.status || "").toUpperCase() === "CANCEL_APPROVE" &&
    String(request?.current_stage || "").toUpperCase() === "ACCOUNTING" &&
    (userRole === "ACCOUNTING" || isAdmin);

  const cancelApproveDate = cancelApproveInfo?.acted_at
    ? new Date(cancelApproveInfo.acted_at).toLocaleString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

  const canEdit =
    !isUpdate &&
    (permissions.can_edit || isAdmin) &&
    (isAdmin || userRole === "ACCOUNTING") &&
    request?.current_stage === "ACCOUNTING" &&
    [
      "PENDING_L3",
      "CANCEL_APPROVE",
      "Pending",
      "Under Review",
      "Revision Required",
      "Draft",
      "DRAFT",
    ].includes(request?.status);

  const canApprove =
    (permissions.can_approve || isAdmin) &&
    (isAdmin || userRole === "ACCOUNTING") &&
    request?.current_stage === "ACCOUNTING" &&
    ["PENDING_L3", "Pending", "Under Review"].includes(request?.status);

  // =====================================================
  // FETCH REQUEST
  // =====================================================

  const fetchRequest = async () => {
    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/vendor-requests/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Gagal mengambil data pengajuan vendor.",
        );
      }

      const requestData = result.data;

      if (!requestData) {
        throw new Error("Data pengajuan tidak ditemukan.");
      }

      setRequest(requestData);

      const permissionData = result.permissions || {};

      setPermissions({
        can_view: permissionData.can_view === true,
        can_edit: permissionData.can_edit === true,
        can_approve: permissionData.can_approve === true,
        is_admin: permissionData.is_admin === true,
      });

      const detailRecords = Array.isArray(requestData.details)
        ? requestData.details
        : [];

      // Gabungkan semua new_data dari detail.
      const mergedDetailData = detailRecords.reduce(
        (result, detail) => ({
          ...result,
          ...parseData(detail.new_data),
        }),
        {},
      );

      const vendorData = {
        ...(requestData.vendor || {}),
        ...mergedDetailData,
        ...parseData(requestData.new_data),
      };

      console.log("ACCOUNTING REQUEST:", requestData);
      console.log("ACCOUNTING MERGED DATA:", vendorData);

      setAccountGroupId(
        String(
          vendorData.account_group_id ||
            vendorData.account_group?.id ||
            vendorData.accountGroup?.id ||
            "",
        ),
      );

      setAccountGroupOther(vendorData.account_group_other || "");

      setReconAccountId(
        String(
          vendorData.recon_account_id ||
            vendorData.recon_account?.id ||
            vendorData.reconAccount?.id ||
            "",
        ),
      );

      setReconAccountOther(vendorData.recon_account_other || "");
    } catch (error) {
      console.error("Error fetch Account Detail:", error);

      showAlert({
        type: "error",
        title: "Gagal Mengambil Data",
        message: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // FETCH MASTER DATA
  // =====================================================

  const fetchMasterData = async () => {
    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      };

      const [
        groupResponse,
        reconResponse,
        categoryResponse,
        paymentTermResponse,
      ] = await Promise.all([
        fetch(`${API_URL}/account-groups`, { headers }),
        fetch(`${API_URL}/recon-accounts`, { headers }),
        fetch(`${API_URL}/vendor-categories`, { headers }),
        fetch(`${API_URL}/payment-terms`, { headers }),
      ]);

      const [groupResult, reconResult, categoryResult, paymentTermResult] =
        await Promise.all([
          groupResponse.json(),
          reconResponse.json(),
          categoryResponse.json(),
          paymentTermResponse.json(),
        ]);

      if (groupResponse.ok) {
        setAccountGroups(getArrayData(groupResult));
      }

      if (reconResponse.ok) {
        setReconAccounts(getArrayData(reconResult));
      }

      if (categoryResponse.ok) {
        setCategoryList(getArrayData(categoryResult));
      } else {
        console.error("Gagal mengambil kategori:", categoryResult);
      }

      if (paymentTermResponse.ok) {
        setPaymentTermList(getArrayData(paymentTermResult));
      } else {
        console.error("Gagal mengambil payment terms:", paymentTermResult);
      }

      console.log("ACCOUNTING CATEGORY MASTER:", categoryResult);
      console.log("ACCOUNTING PAYMENT TERM MASTER:", paymentTermResult);
    } catch (error) {
      console.error("Gagal mengambil master data:", error);
    }
  };

  useEffect(() => {
    fetchRequest();
    fetchMasterData();
  }, [id]);

  // =====================================================
  // VENDOR DATA
  // =====================================================

  const detailRecords = Array.isArray(request?.details) ? request.details : [];

  const detailRecord =
    [...detailRecords].sort(
      (a, b) => Number(b.id || 0) - Number(a.id || 0),
    )[0] || {};

  const detailNewData = detailRecords.reduce(
    (result, detail) => ({
      ...result,
      ...parseData(detail.new_data),
    }),
    {},
  );

  const diffMap = detailRecords.reduce(
    (result, detail) => ({
      ...result,
      ...parseData(detail.diff_data),
    }),
    parseData(request?.diff_data),
  );

  const newData = {
    ...detailNewData,
    ...parseData(request?.new_data),
  };

  const vendor = request?.vendor || {};

  const displayVendor = {
    ...vendor,
    ...newData,
  };

  // =====================================================
  // BANK ACCOUNTS
  // =====================================================

  const bankAccounts =
    Array.isArray(newData.bank_accounts) && newData.bank_accounts.length > 0
      ? newData.bank_accounts
      : Array.isArray(vendor.bank_accounts)
        ? vendor.bank_accounts
        : Array.isArray(vendor.bankAccounts)
          ? vendor.bankAccounts
          : [];

  // =====================================================
  // CATEGORY & SUBCATEGORY
  // =====================================================

  const rawSubcategories = Array.isArray(newData.vendor_subcategories)
    ? newData.vendor_subcategories
    : Array.isArray(displayVendor.vendor_subcategories)
      ? displayVendor.vendor_subcategories
      : Array.isArray(displayVendor.vendorSubcategories)
        ? displayVendor.vendorSubcategories
        : [];

  const categoryMap = {};

  rawSubcategories.forEach((item) => {
    const categoryId =
      item?.category_id ||
      item?.kategori_id ||
      item?.category?.id ||
      item?.kategori?.id;

    const masterCategory = categoryList.find(
      (category) =>
        String(category.id) === String(categoryId) ||
        String(category.cat_code) === String(categoryId),
    );

    const categoryName =
      item?.category_other ||
      item?.category?.name ||
      item?.category?.category_desc ||
      item?.category_name ||
      item?.kategori?.name ||
      item?.kategori?.category_desc ||
      masterCategory?.name ||
      masterCategory?.category_desc ||
      masterCategory?.category_type ||
      (categoryId ? `Kategori ID ${categoryId}` : "Kategori lainnya");

    const subcategoryValue =
      item?.subcategory ||
      item?.name ||
      item?.subcategory_name ||
      item?.sub_category?.name ||
      item?.subCategory?.name ||
      item?.pivot?.subcategory ||
      "";

    if (!categoryMap[categoryName]) {
      categoryMap[categoryName] = [];
    }

    if (
      subcategoryValue &&
      !categoryMap[categoryName].includes(String(subcategoryValue))
    ) {
      categoryMap[categoryName].push(String(subcategoryValue));
    }

    const nestedSubcategories =
      item?.subcategories || item?.sub_categories || [];

    if (Array.isArray(nestedSubcategories)) {
      nestedSubcategories.forEach((subcategory) => {
        const name =
          typeof subcategory === "string"
            ? subcategory
            : subcategory?.name ||
              subcategory?.subcategory ||
              subcategory?.subcategory_name ||
              "";

        if (name && !categoryMap[categoryName].includes(String(name))) {
          categoryMap[categoryName].push(String(name));
        }
      });
    }
  });

  // Fallback kategori lama.
  if (
    Object.keys(categoryMap).length === 0 &&
    (displayVendor.kategori?.name ||
      displayVendor.kategori?.category_desc ||
      displayVendor.kategori_other ||
      displayVendor.kategori)
  ) {
    const oldCategory =
      displayVendor.kategori?.name ||
      displayVendor.kategori?.category_desc ||
      displayVendor.kategori_other ||
      displayVendor.kategori;

    categoryMap[
      typeof oldCategory === "string" ? oldCategory : "Kategori Vendor"
    ] = [];
  }

  const categoryRows = Object.entries(categoryMap).map(
    ([category, subcategories]) => ({
      category,
      subcategories,
    }),
  );

  // =====================================================
  // PAYMENT TERM
  // =====================================================

  const paymentTermId =
    newData.payment_term_id ||
    displayVendor.payment_term_id ||
    displayVendor.payment_term?.id ||
    "";

  const selectedPaymentTerm = paymentTermList.find(
    (item) => String(item.id) === String(paymentTermId),
  );

  const paymentTermDisplay =
    newData.payment_term_other ||
    displayVendor.payment_term_other ||
    displayVendor.payment_term?.name ||
    selectedPaymentTerm?.name ||
    selectedPaymentTerm?.payment_term ||
    selectedPaymentTerm?.description ||
    selectedPaymentTerm?.term_name ||
    (paymentTermId ? `Payment Term ID ${paymentTermId}` : "-");

  // =====================================================
  // DOCUMENT HELPERS
  // =====================================================

  const documentTypeAliases = {
    NPWP: "NPWP_SPPKP",
    SPPKP: "NPWP_SPPKP",
    SIUP: "PERIZINAN_PEKERJAAN",
    SERTIFIKAT: "SERTIFIKASI_KOMPETENSI",
    COMPANYPROFILE: "COMPANY_PROFILE",
  };

  const getDocumentType = (document) => {
    const rawType = String(
      document?.document_type ||
        document?.type ||
        document?.documentType ||
        "DOKUMEN_PENDUKUNG",
    )
      .toUpperCase()
      .trim()
      .replaceAll(" ", "_")
      .replaceAll("-", "_");

    return documentTypeAliases[rawType] || rawType;
  };

  const getDocumentPath = (document) =>
    document?.file_path ||
    document?.path ||
    document?.file ||
    document?.document_path ||
    document?.file_url ||
    document?.url ||
    null;

  const getDocumentName = (document) => {
    const filePath = getDocumentPath(document);

    return (
      document?.file_name ||
      document?.original_name ||
      document?.name ||
      (filePath ? filePath.split("/").pop() : "Dokumen")
    );
  };

  // =====================================================
  // COLLECT DOCUMENTS
  // =====================================================

  const documentSources = [
    vendor.documents,
    vendor.vendor_documents,
    vendor.vendorDocuments,
    displayVendor.documents,
    displayVendor.vendor_documents,
    displayVendor.vendorDocuments,
    newData.documents,
    newData.vendor_documents,
    newData.vendorDocuments,
    request?.documents,
    request?.vendor_documents,
    request?.vendorDocuments,
    detailRecord.documents,
    detailRecord.vendor_documents,
    detailRecord.vendorDocuments,
  ].filter(Array.isArray);

  const allDocuments = documentSources.flat();

  const uniqueDocuments = allDocuments.filter((document, index, array) => {
    return (
      array.findIndex((item) => {
        if (document?.id && item?.id) {
          return String(item.id) === String(document.id);
        }

        const currentPath = getDocumentPath(document);
        const otherPath = getDocumentPath(item);

        return (
          currentPath && otherPath && String(currentPath) === String(otherPath)
        );
      }) === index
    );
  });

  const generalDocuments = uniqueDocuments.filter((document) => {
    const bankId = document?.bank_account_id;
    const type = getDocumentType(document);

    return (
      (bankId === null || bankId === undefined || bankId === "") &&
      !["REKENING", "BANK_ACCOUNT", "BANK"].includes(type)
    );
  });

  const latestDocuments = generalDocuments;

  // =====================================================
  // BANK DOCUMENTS
  // =====================================================

  const getBankDocuments = (bank, index) => {
    if (!bank) return [];

    const hasPath = (document) => Boolean(getDocumentPath(document));

    const nestedDocuments = [
      ...(Array.isArray(bank.documents) ? bank.documents : []),
      ...(Array.isArray(bank.vendor_documents) ? bank.vendor_documents : []),
      ...(Array.isArray(bank.bank_documents) ? bank.bank_documents : []),
    ].filter(hasPath);

    if (nestedDocuments.length > 0) {
      return nestedDocuments;
    }

    const rekeningDocuments = uniqueDocuments
      .filter(
        (document) =>
          getDocumentType(document) === "REKENING" && hasPath(document),
      )
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));

    // Cocokkan dengan ID rekening jika ID tersedia.
    const bankId = bank.id ?? bank.bank_account_id;

    if (bankId !== null && bankId !== undefined) {
      const matchedDocuments = rekeningDocuments.filter(
        (document) =>
          document.bank_account_id !== null &&
          document.bank_account_id !== undefined &&
          String(document.bank_account_id) === String(bankId),
      );

      if (matchedDocuments.length > 0) {
        return matchedDocuments;
      }
    }

    // Fallback berdasarkan urutan rekening.
    // Contoh:
    // Rekening BRI      -> dokumen rekening pertama.
    // Rekening Mandiri  -> dokumen rekening kedua.
    if (
      rekeningDocuments.length === bankAccounts.length &&
      rekeningDocuments[index]
    ) {
      return [rekeningDocuments[index]];
    }

    return [];
  };

  // =====================================================
  // ACCOUNTING MASTER DATA DISPLAY
  // =====================================================

  const selectedAccountGroup = accountGroups.find(
    (item) => String(item.id) === String(accountGroupId),
  );

  const selectedReconAccount = reconAccounts.find(
    (item) => String(item.id) === String(reconAccountId),
  );

  const getFieldDiff = (...keys) => {
    for (const key of keys) {
      const diff = diffMap?.[key];

      if (
        diff &&
        typeof diff === "object" &&
        !Array.isArray(diff) &&
        Object.prototype.hasOwnProperty.call(diff, "old")
      ) {
        return diff;
      }
    }

    return null;
  };

  const accountGroupDiff = getFieldDiff(
    "account_group_id",
    "account_group_other",
    "account_group",
  );

  const reconAccountDiff = getFieldDiff(
    "recon_account_id",
    "recon_account_other",
    "recon_account",
  );

  const getOldMasterDisplay = (diff, masterList, otherValue) => {
    if (!diff) return null;

    const oldValue = diff.old;

    if (oldValue === null || oldValue === undefined || oldValue === "") {
      return "-";
    }

    if (typeof oldValue === "object") {
      return (
        oldValue.name ||
        oldValue.code ||
        oldValue.account_group_other ||
        oldValue.recon_account_other ||
        "-"
      );
    }

    const oldMaster = masterList.find(
      (item) => String(item.id) === String(oldValue),
    );

    if (oldMaster) {
      return `${oldMaster.code ? `${oldMaster.code} - ` : ""}${oldMaster.name}`;
    }

    return String(oldValue || otherValue || "-");
  };

  const oldAccountGroupDisplay = getOldMasterDisplay(
    accountGroupDiff,
    accountGroups,
    vendor.account_group_other,
  );

  const oldReconAccountDisplay = getOldMasterDisplay(
    reconAccountDiff,
    reconAccounts,
    vendor.recon_account_other,
  );

  const isAccountGroupOther =
    selectedAccountGroup?.name?.toLowerCase() === "other";

  const isReconAccountOther =
    selectedReconAccount?.name?.toLowerCase() === "other";

  const accountGroupDisplay = selectedAccountGroup
    ? `${
        selectedAccountGroup.code ? `${selectedAccountGroup.code} - ` : ""
      }${selectedAccountGroup.name}`
    : vendor.account_group_other || "-";

  const reconAccountDisplay = selectedReconAccount
    ? `${
        selectedReconAccount.code ? `${selectedReconAccount.code} - ` : ""
      }${selectedReconAccount.name}`
    : vendor.recon_account_other || "-";

  // =====================================================
  // READ ONLY FIELD
  // =====================================================

  const ReadOnlyField = ({ label, value, fieldKey = null }) => {
    const diff = fieldKey ? diffMap[fieldKey] : null;

    return (
      <div
        className={`col-md-6 account-detail-field ${
          diff ? "field-has-diff" : ""
        }`}
      >
        <label className="account-detail-label">
          {label}
          {diff && <span className="field-diff-badge">BERUBAH</span>}
        </label>

        <input
          type="text"
          className="account-detail-input"
          value={
            value === null || value === undefined || value === ""
              ? "-"
              : String(value)
          }
          readOnly
        />

        {diff?.old !== undefined && diff?.old !== null && (
          <div className="field-old-hint">
            Sebelumnya: <span>{String(diff.old)}</span>
          </div>
        )}
      </div>
    );
  };

  // =====================================================
  // BACK
  // =====================================================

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

  // =====================================================
  // VALIDATE ACCOUNTING
  // =====================================================

  const validateAccounting = () => {
    if (!accountGroupId) {
      showAlert({
        type: "error",
        title: "Account Group Belum Dipilih",
        message: "Silakan pilih Account Group terlebih dahulu.",
      });
      return false;
    }

    if (isAccountGroupOther && !accountGroupOther.trim()) {
      showAlert({
        type: "error",
        title: "Account Group Other Belum Diisi",
        message: "Silakan masukkan Account Group lainnya.",
      });
      return false;
    }

    if (!reconAccountId) {
      showAlert({
        type: "error",
        title: "Recon Account Belum Dipilih",
        message: "Silakan pilih Recon Account terlebih dahulu.",
      });
      return false;
    }

    if (isReconAccountOther && !reconAccountOther.trim()) {
      showAlert({
        type: "error",
        title: "Recon Account Other Belum Diisi",
        message: "Silakan masukkan Recon Account lainnya.",
      });
      return false;
    }

    return true;
  };

  // =====================================================
  // SUBMIT ACCOUNTING
  // =====================================================

  const submitAccounting = () => {
    if (!canEdit || !validateAccounting()) return;

    showAlert({
      type: "warning",
      title: "Kirim Data ke TAX?",
      message:
        "Apakah kamu yakin ingin menyimpan data Accounting dan mengirim pengajuan vendor ke tahap selanjutnya?",
      confirmText: "Ya, Kirim",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => processAccounting(false),
    });
  };

  // =====================================================
  // SAVE ACCOUNTING DRAFT
  // =====================================================

  const saveAccountingDraft = () => {
    if (!canEdit) return;

    showAlert({
      type: "warning",
      title: "Simpan Draft Accounting?",
      message:
        "Data Accounting akan disimpan sebagai draft dan belum diteruskan ke tahap selanjutnya.",
      confirmText: "Ya, Simpan Draft",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => processAccounting(true),
    });
  };

  // =====================================================
  // PROCESS ACCOUNTING
  // =====================================================

  const processAccounting = async (isDraft) => {
    try {
      setSaving(true);

      const endpoint = isDraft
        ? `${API_URL}/vendor-requests/${id}/accounting/draft`
        : `${API_URL}/vendor-requests/${id}/accounting`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          account_group_id: accountGroupId || null,
          account_group_other: accountGroupOther || null,
          recon_account_id: reconAccountId || null,
          recon_account_other: reconAccountOther || null,
          payment_method: "Transfer",
        }),
      });

      const result = await response.json();

      console.log("ACCOUNTING RESPONSE:", result);

      if (!response.ok) {
        showAlert({
          type: "error",
          title: isDraft
            ? "Gagal Menyimpan Draft"
            : "Gagal Mengirim Accounting",
          message: result.message || "Terjadi kesalahan saat menyimpan data.",
        });
        return;
      }

      showAlert({
        type: "success",
        title: isDraft
          ? "Draft Berhasil Disimpan"
          : "Accounting Berhasil Dikirim",
        message: isDraft
          ? "Data Accounting berhasil disimpan sebagai draft."
          : "Data Accounting berhasil disimpan dan diteruskan ke tahap selanjutnya.",
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("Error Accounting:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Silakan coba kembali.",
      });
    } finally {
      setSaving(false);
    }
  };

  const confirmApproveAccounting = () => {
    showAlert({
      type: "warning",
      title: "Setujui Pengajuan Vendor?",
      message:
        "Apakah kamu yakin ingin menyetujui pengajuan vendor ini dan meneruskannya ke tahap selanjutnya?",
      confirmText: "Ya, Approve",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: approveAccounting,
    });
  };

  // =====================================================
  // APPROVE ACCOUNTING
  // =====================================================

  const approveAccounting = async () => {
    if (!canApprove) return;

    try {
      setProcessingApproval(true);

      const response = await fetch(`${API_URL}/vendor-requests/${id}/approve`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menyetujui Pengajuan",
          message: result.message || "Terjadi kesalahan saat menyetujui.",
        });
        return;
      }

      showAlert({
        type: "success",
        title: "Pengajuan Berhasil Disetujui",
        message: "Pengajuan vendor berhasil diteruskan sesuai alur approval.",
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("Error Approve Accounting:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Gagal menyetujui pengajuan. Silakan coba kembali.",
      });
    } finally {
      setProcessingApproval(false);
    }
  };

  // =====================================================
  // CANCEL APPROVE
  // =====================================================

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
      title: "Batalkan Approval (Cancel Approve)?",
      message:
        "Apakah kamu yakin ingin membatalkan approval dan melakukan rollback?",
      confirmText: "Ya, Rollback",
      cancelText: "Kembali",
      showCancel: true,
      onConfirm: cancelApproveAccounting,
    });
  };

  const cancelApproveAccounting = async () => {
    try {
      setProcessingApproval(true);

      const response = await fetch(
        `${API_URL}/vendor-requests/${id}/cancel-approve`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reason: cancelReason.trim(),
            cancellation_reason: cancelReason.trim(),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Membatalkan Approval",
          message: result.message || "Terjadi kesalahan saat cancel approve.",
        });
        return;
      }

      showAlert({
        type: "success",
        title: "Approval Berhasil Dibatalkan",
        message: "Pengajuan berhasil di-rollback.",
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("Error Cancel Approve Accounting:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Gagal membatalkan approval. Silakan coba kembali.",
      });
    } finally {
      setProcessingApproval(false);
    }
  };

  // =====================================================
  // REJECT ACCOUNTING
  // =====================================================

  const rejectRequest = () => {
    if (!canApprove && !canEdit) return;

    const reason = rejectionReason.trim();

    if (!reason) {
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
        "Apakah kamu yakin ingin menolak pengajuan vendor ini? Pengajuan akan dikembalikan kepada Requester beserta alasan penolakan.",
      confirmText: "Ya, Tolak Pengajuan",
      cancelText: "Periksa Kembali",
      showCancel: true,
      onConfirm: () => processRejectRequest(reason),
    });
  };

  const processRejectRequest = async (reason) => {
    try {
      setProcessingApproval(true);

      const response = await fetch(`${API_URL}/vendor-requests/${id}/reject`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          rejection_reason: reason,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        showAlert({
          type: "error",
          title: "Gagal Menolak Pengajuan",
          message:
            result.message || "Terjadi kesalahan saat menolak pengajuan.",
        });
        return;
      }

      setShowRejectForm(false);
      setRejectionReason("");

      showAlert({
        type: "success",
        title: "Pengajuan Berhasil Ditolak",
        message:
          "Pengajuan vendor berhasil dikembalikan kepada Requester untuk diperbaiki.",
        confirmText: "OK",
        onConfirm: () => navigate(targetApprovalUrl),
      });
    } catch (error) {
      console.error("Error Reject Accounting:", error);

      showAlert({
        type: "error",
        title: "Terjadi Kesalahan",
        message: "Gagal menolak pengajuan. Silakan coba kembali.",
      });
    } finally {
      setProcessingApproval(false);
    }
  };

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

  // =====================================================
  // NOT FOUND
  // =====================================================

  if (!request) {
    return (
      <div className="account-detail-page">
        <div className="account-detail-card">
          <div className="account-detail-loading">
            Data vendor request tidak ditemukan.
          </div>

          <button
            type="button"
            className="account-detail-cancel"
            onClick={() => navigate(targetApprovalUrl)}
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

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

              <span className="cancellation-notice-badge">Cancel Approve</span>
            </div>

            <div className="cancellation-notice-body">
              <div className="cancellation-notice-detail">
                <div className="mb-2">
                  <span className="text-muted small">Dibatalkan oleh:</span>

                  <div>
                    <strong>{cancelApproveInfo.name || "-"}</strong>
                  </div>
                </div>

                <div className="mb-2">
                  <span className="text-muted small">Role / Tahap:</span>

                  <div>
                    <strong>
                      {cancelApproveInfo.stage_label ||
                        cancelApproveInfo.stage ||
                        "-"}
                    </strong>
                  </div>
                </div>

                <div className="mb-2">
                  <span className="text-muted small">Tanggal Pembatalan:</span>

                  <div>
                    <strong>{cancelApproveDate}</strong>
                  </div>
                </div>

                <div>
                  <span className="text-muted small">Alasan Pembatalan:</span>

                  <div className="cancellation-notice-reason">
                    <strong>{cancelApproveReason}</strong>
                  </div>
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

          {/* DATA PERUSAHAAN */}

          <div className="account-subsection">
            <h6 className="account-subsection-title">Data Perusahaan</h6>

            <div className="row account-detail-row">
              <ReadOnlyField
                label="Nama Perusahaan"
                value={displayVendor.nama_perusahaan}
                fieldKey="nama_perusahaan"
              />

              <ReadOnlyField
                label="Search Term"
                value={displayVendor.search_term}
                fieldKey="search_term"
              />

              <ReadOnlyField
                label="Business Type"
                value={displayVendor.business_type}
                fieldKey="business_type"
              />

              {/* KATEGORI */}

              <div className="col-12 account-detail-field">
                <div className="account-category-heading">
                  <div>
                    <label className="account-detail-label">
                      Kategori & Subkategori
                    </label>

                    <p className="account-table-description">
                      Kategori dan subkategori yang dipilih oleh Requester.
                    </p>
                  </div>

                  <span className="account-count-badge">
                    {categoryRows.length} Kategori
                  </span>
                </div>

                <div className="account-table-wrapper">
                  <table className="account-category-table">
                    <thead>
                      <tr>
                        <th className="account-table-number">No.</th>
                        <th>Kategori</th>
                        <th>Subkategori</th>
                      </tr>
                    </thead>

                    <tbody>
                      {categoryRows.length > 0 ? (
                        categoryRows.map((item, index) => (
                          <tr key={`${item.category}-${index}`}>
                            <td className="account-table-number">
                              {index + 1}
                            </td>

                            <td>
                              <span className="account-category-name">
                                {item.category}
                              </span>
                            </td>

                            <td>
                              <div className="account-subcategory-list">
                                {item.subcategories.length > 0 ? (
                                  item.subcategories.map(
                                    (subcategory, subIndex) => (
                                      <span
                                        className="account-subcategory-badge"
                                        key={`${subcategory}-${subIndex}`}
                                      >
                                        {subcategory}
                                      </span>
                                    ),
                                  )
                                ) : (
                                  <span>-</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3} className="account-table-empty">
                            Belum ada kategori dan subkategori.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ADDRESS */}

              <div
                className={`col-12 account-detail-field ${
                  diffMap.address ? "field-has-diff" : ""
                }`}
              >
                <label className="account-detail-label">
                  Street Address
                  {diffMap.address && (
                    <span className="field-diff-badge">BERUBAH</span>
                  )}
                </label>

                <textarea
                  className="account-detail-input account-detail-textarea"
                  value={displayVendor.address || ""}
                  readOnly
                />

                {diffMap.address?.old && (
                  <div className="field-old-hint">
                    Sebelumnya: <span>{diffMap.address.old}</span>
                  </div>
                )}
              </div>

              <ReadOnlyField
                label="City"
                value={displayVendor.city}
                fieldKey="city"
              />

              <ReadOnlyField
                label="Postal Code"
                value={displayVendor.postal_code}
                fieldKey="postal_code"
              />

              <ReadOnlyField
                label="Country"
                value={displayVendor.country}
                fieldKey="country"
              />

              <ReadOnlyField
                label="Telephone"
                value={displayVendor.phone}
                fieldKey="phone"
              />

              <ReadOnlyField
                label="Mobile Phone"
                value={displayVendor.mobile_phone}
                fieldKey="mobile_phone"
              />

              <ReadOnlyField
                label="Fax"
                value={displayVendor.fax}
                fieldKey="fax"
              />

              <ReadOnlyField
                label="Contact Person"
                value={displayVendor.pic_vendor}
                fieldKey="pic_vendor"
              />

              <ReadOnlyField
                label="Email"
                value={displayVendor.email}
                fieldKey="email"
              />
            </div>
          </div>

          {/* INFORMASI REQUESTER */}

          <div className="account-subsection">
            <h6 className="account-subsection-title">Informasi Requester</h6>

            <div className="row account-detail-row">
              <ReadOnlyField
                label="NPWP"
                value={displayVendor.npwp}
                fieldKey="npwp"
              />

              <ReadOnlyField
                label="Company Code / Purchasing Organization"
                value={
                  displayVendor.company_code_purch_org ||
                  "1200 / 1300 - All Comp. Code"
                }
              />

              <ReadOnlyField
                label="Due Date Payment"
                value={paymentTermDisplay}
                fieldKey="payment_term_id"
              />

              <ReadOnlyField
                label="Order Currency"
                value={
                  displayVendor.order_currency_other ||
                  displayVendor.order_currency
                }
                fieldKey="order_currency"
              />
            </div>
          </div>

          {/* DATA BANK */}

          <div className="account-subsection account-bank-section">
            <h6 className="account-subsection-title">Data Bank</h6>

            <p className="account-bank-description">
              Informasi seluruh rekening bank vendor yang telah diisi oleh
              Requester.
            </p>

            {diffMap.bank_accounts && (
              <div className="vcc-old-box mb-3">
                <span className="vcc-tag">
                  Perubahan Rekening Bank Diajukan
                </span>

                <div style={{ whiteSpace: "pre-line" }}>
                  <strong>Rekening Sebelumnya di Master:</strong>
                  <br />
                  {diffMap.bank_accounts.old}
                </div>
              </div>
            )}

            {bankAccounts.length > 0 ? (
              <div className="account-bank-list">
                {bankAccounts.map((bank, index) => {
                  const bankDocuments = getBankDocuments(bank, index);

                  return (
                    <div
                      className="account-bank-card"
                      key={bank.id ?? `bank-${index}`}
                    >
                      <div className="account-bank-card-header">
                        <div className="account-bank-card-heading">
                          <div className="account-bank-icon" aria-hidden="true">
                            <svg
                              width="21"
                              height="21"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M3 10h18" />
                              <path d="M5 10v9" />
                              <path d="M9 10v9" />
                              <path d="M15 10v9" />
                              <path d="M19 10v9" />
                              <path d="M3 19h18" />
                              <path d="M2 10 12 4l10 6" />
                            </svg>
                          </div>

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
                        <ReadOnlyField
                          label="Bank Name"
                          value={bank.bank_name ?? bank.bank}
                        />

                        <ReadOnlyField
                          label="Bank Account Number"
                          value={bank.account_number ?? bank.rekening}
                        />

                        <ReadOnlyField
                          label="Beneficiary"
                          value={
                            bank.account_name ??
                            bank.benificiary ??
                            bank.beneficiary
                          }
                        />

                        <ReadOnlyField
                          label="Swift Code"
                          value={bank.swift_code}
                        />
                      </div>

                      {/* DOKUMEN REKENING BANK */}

                      <div className="account-bank-document">
                        <div className="account-bank-document-heading">
                          <div>
                            <h6>Dokumen Rekening Bank</h6>
                            <p>Dokumen pendukung untuk rekening bank ini.</p>
                          </div>

                          <span className="account-count-badge">
                            {bankDocuments.length} File
                          </span>
                        </div>

                        {bankDocuments.length > 0 ? (
                          <div className="account-bank-document-list">
                            {bankDocuments.map((document, docIndex) => {
                              const filePath = getDocumentPath(document);
                              const fileName = getDocumentName(document);

                              return (
                                <div
                                  className="account-existing-file"
                                  key={
                                    document.id ??
                                    `${index}-bank-document-${docIndex}`
                                  }
                                >
                                  <div className="account-file-info">
                                    <span className="account-file-icon">
                                      FILE
                                    </span>

                                    <div>
                                      <span
                                        className="account-existing-file-name"
                                        title={fileName}
                                      >
                                        {fileName}
                                      </span>

                                      <small>
                                        {document.document_type ||
                                          "Dokumen Bank"}
                                      </small>
                                    </div>
                                  </div>

                                  {filePath ? (
                                    <a
                                      href={getStorageUrl(filePath)}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="account-view-file"
                                    >
                                      Lihat Dokumen
                                    </a>
                                  ) : (
                                    <span className="account-no-file-inline">
                                      File tidak tersedia
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="account-no-file">
                            Belum ada dokumen untuk rekening bank ini.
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

          {/* DOKUMEN VENDOR */}

          <div className="account-document-section">
            <div className="account-document-header">
              <div>
                <h5 className="account-section-title">Dokumen Vendor</h5>

                <p className="account-section-description">
                  Dokumen yang telah diunggah oleh Requester.
                </p>
              </div>

              <span className="account-count-badge">
                {latestDocuments.length} Dokumen
              </span>
            </div>

            <VendorDocumentsList documents={latestDocuments} />
          </div>
        </div>

        {/* DATA ACCOUNTING */}

        <div className="account-section account-input-section">
          <h5 className="account-section-title">Data Accounting</h5>

          <p className="account-section-description">
            {canEdit
              ? "Lengkapi informasi Accounting untuk vendor ini."
              : "Informasi Accounting untuk vendor ini."}
          </p>

          <div className="row account-detail-row">
            {/* ACCOUNT GROUP */}

            <div className="col-md-6 account-detail-field">
              <label className="account-detail-label">
                Account Group{" "}
                {canEdit && <span className="text-danger">*</span>}
                {isUpdate && accountGroupDiff && (
                  <span className="field-diff-badge">BERUBAH</span>
                )}
              </label>

              {canEdit ? (
                <select
                  className="account-detail-input account-detail-select"
                  value={String(accountGroupId || "")}
                  onChange={(e) => {
                    setAccountGroupId(e.target.value);
                    setAccountGroupOther("");
                  }}
                >
                  <option value="">Pilih Account Group</option>

                  {accountGroups.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.code ? `${item.code} - ${item.name}` : item.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  className="account-detail-input account-detail-readonly"
                  value={accountGroupDisplay}
                  readOnly
                />
              )}

              {isAccountGroupOther && (
                <input
                  type="text"
                  className="account-detail-input account-detail-other"
                  placeholder="Masukkan Account Group lainnya"
                  value={accountGroupOther}
                  onChange={(e) => setAccountGroupOther(e.target.value)}
                  readOnly={!canEdit}
                />
              )}

              {isUpdate && accountGroupDiff && (
                <div className="field-old-hint">
                  Sebelumnya: <strong>{oldAccountGroupDisplay}</strong>
                </div>
              )}
            </div>

            {/* RECON ACCOUNT */}

            <div className="col-md-6 account-detail-field">
              <label className="account-detail-label">
                Recon Account{" "}
                {canEdit && <span className="text-danger">*</span>}
                {isUpdate && reconAccountDiff && (
                  <span className="field-diff-badge">BERUBAH</span>
                )}
              </label>

              {canEdit ? (
                <select
                  className="account-detail-input account-detail-select"
                  value={String(reconAccountId || "")}
                  onChange={(e) => {
                    setReconAccountId(e.target.value);
                    setReconAccountOther("");
                  }}
                >
                  <option value="">Pilih Recon Account</option>

                  {reconAccounts.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.code ? `${item.code} - ${item.name}` : item.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  className="account-detail-input account-detail-readonly"
                  value={reconAccountDisplay}
                  readOnly
                />
              )}

              {isReconAccountOther && (
                <input
                  type="text"
                  className="account-detail-input account-detail-other"
                  placeholder="Masukkan Recon Account lainnya"
                  value={reconAccountOther}
                  onChange={(e) => setReconAccountOther(e.target.value)}
                  readOnly={!canEdit}
                />
              )}

              {isUpdate && reconAccountDiff && (
                <div className="field-old-hint">
                  Sebelumnya: <strong>{oldReconAccountDisplay}</strong>
                </div>
              )}
            </div>

            <ReadOnlyField
              label="Payment Method"
              value={displayVendor.payment_method || "Transfer"}
            />
          </div>

          {/* ACTION BUTTONS */}

          {(canEdit || canApprove) && !showRejectForm && (
            <div className="account-detail-actions">
              {/* KEMBALI */}
              <button
                type="button"
                className="account-detail-cancel"
                onClick={confirmBack}
                disabled={saving || processingApproval}
              >
                Kembali
              </button>

              {/* UPDATE: HANYA REJECT DAN APPROVE */}
              {isUpdate ? (
                <>
                  <button
                    type="button"
                    className="account-detail-reject"
                    onClick={() => {
                      setRejectionReason("");
                      setShowRejectForm(true);
                      setShowCancelForm(false);
                    }}
                    disabled={saving || processingApproval}
                  >
                    Reject
                  </button>

                  {canApprove && (
                    <button
                      type="button"
                      className="account-detail-save"
                      onClick={confirmApproveAccounting}
                      disabled={saving || processingApproval}
                    >
                      {processingApproval ? "Memproses..." : "Approve"}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {/* NEW VENDOR */}
                  {canEdit && (
                    <button
                      type="button"
                      className="account-detail-draft"
                      onClick={saveAccountingDraft}
                      disabled={saving || processingApproval}
                    >
                      {saving ? "Memproses..." : "Simpan Draft"}
                    </button>
                  )}

                  <button
                    type="button"
                    className="account-detail-reject"
                    onClick={() => {
                      setRejectionReason("");
                      setShowRejectForm(true);
                      setShowCancelForm(false);
                    }}
                    disabled={saving || processingApproval}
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
                    disabled={saving || processingApproval}
                  >
                    Cancel Approve
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      className="account-detail-save"
                      onClick={submitAccounting}
                      disabled={saving || processingApproval}
                    >
                      {saving ? "Memproses..." : "Simpan & Kirim"}
                    </button>
                  )}

                  {canApprove && !canEdit && (
                    <button
                      type="button"
                      className="account-detail-save"
                      onClick={confirmApproveAccounting}
                      disabled={saving || processingApproval}
                    >
                      {processingApproval ? "Memproses..." : "Approve"}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* CANCEL APPROVE FORM */}

          {!isUpdate && showCancelForm && (canApprove || canEdit) && (
            <div className="account-reject-form account-cancel-form">
              <h6>Alasan Pembatalan Approval (Cancel Approve)</h6>

              <p className="account-section-description">
                Pengajuan akan di-rollback ke tahap sebelumnya beserta alasan
                pembatalan ini.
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
                disabled={processingApproval}
              />

              <div className="account-detail-actions">
                <button
                  type="button"
                  className="account-detail-cancel"
                  onClick={() => {
                    setShowCancelForm(false);
                    setCancelReason("");
                  }}
                  disabled={processingApproval}
                >
                  Batal
                </button>

                <button
                  type="button"
                  className="account-detail-cancel-approve"
                  onClick={confirmCancelApprove}
                  disabled={processingApproval || !cancelReason.trim()}
                >
                  {processingApproval
                    ? "Memproses..."
                    : "Konfirmasi Cancel Approve"}
                </button>
              </div>
            </div>
          )}

          {/* READ ONLY BACK BUTTON */}

          {!canEdit && !canApprove && (
            <div className="account-detail-actions">
              <button
                type="button"
                className="account-detail-cancel"
                onClick={() => navigate(targetApprovalUrl)}
              >
                Kembali
              </button>
            </div>
          )}

          {/* REJECT FORM */}

          {showRejectForm && (canApprove || canEdit) && (
            <div className="account-reject-form">
              <h6>Alasan Penolakan</h6>

              <p className="account-section-description">
                Pengajuan akan dikembalikan ke Requester untuk diperbaiki.
              </p>

              <label className="account-detail-label">
                Alasan Penolakan <span className="text-danger">*</span>
              </label>

              <textarea
                className="account-detail-input account-detail-textarea"
                rows={4}
                placeholder="Tuliskan alasan penolakan..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                disabled={processingApproval}
              />

              <div className="account-detail-actions">
                <button
                  type="button"
                  className="account-detail-cancel"
                  onClick={() => {
                    setShowRejectForm(false);
                    setRejectionReason("");
                  }}
                  disabled={processingApproval}
                >
                  Batal
                </button>

                <button
                  type="button"
                  className="account-detail-reject"
                  onClick={rejectRequest}
                  disabled={processingApproval || !rejectionReason.trim()}
                >
                  {processingApproval ? "Memproses..." : "Konfirmasi Reject"}
                </button>
              </div>
            </div>
          )}

          {/* READ ONLY NOTICE */}

          {!canEdit && !canApprove && (
            <div className="account-section-description">
              Kamu memiliki akses untuk melihat data ini, tetapi tidak memiliki
              izin untuk mengubah atau menyetujui pengajuan.
            </div>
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
        isLoading={saving || processingApproval}
        onConfirm={handleModalConfirm}
        onCancel={closeModal}
      />
    </div>
  );
}

export default AccountDetail;
