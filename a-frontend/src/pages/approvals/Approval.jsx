import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import "./Approval.css";
import { API_BASE_URL, getPdfUrl, getAuthHeaders } from "../../api/config";

// =========================================================
// HELPER DATA REQUEST
// =========================================================

const parseRequestData = (value) => {
  if (!value) return {};

  if (typeof value === "object" && !Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  return {};
};

const getRequestVendorData = (request) => {
  const vendor = parseRequestData(request?.vendor);
  const details = Array.isArray(request?.details) ? request.details : [];

  const requestData = details.reduce((result, detail) => {
    const newData = parseRequestData(detail?.new_data);

    return {
      ...result,
      ...newData,
    };
  }, {});

  return {
    ...vendor,
    ...requestData,
  };
};

const getRequestHistories = (request) => {
  return request?.approval_histories || request?.approvalHistories || [];
};

const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toUpperCase();

const getApprovalType = (request) => {
  const type = normalize(request?.request_type);

  if (type === "CREATE") return "NEW";
  if (type === "UPDATE") return "UPDATE";

  // IMPORT_EXISTING dan tipe lain tidak termasuk menu Approval
  return null;
};

const getApprovalTypeLabel = (request) => {
  const type = getApprovalType(request);

  if (type === "NEW") return "New";
  if (type === "UPDATE") return "Update";

  return "-";
};

const ROLE_APPROVAL_STAGES = {
  ASISTEN_KADIV: ["ASISTEN_KADIV"],
  KADIV: ["KADIV", "KADIV_REQUESTER"],
  ACCOUNTING: ["ACCOUNTING"],
  TAX: ["TAX"],
  SAP: ["SAP"],
};

const getLatestRoleHistory = (request, role, expectedStatus) => {
  const stages = ROLE_APPROVAL_STAGES[role];

  let histories = getRequestHistories(request);

  if (stages) {
    histories = histories.filter((history) =>
      stages.includes(normalize(history.approval_stage)),
    );
  }

  const sortedHistories = [...histories].sort((a, b) => {
    // ID menjadi fallback jika created_at tidak tersedia
    const dateA = new Date(a.created_at || 0).getTime();
    const dateB = new Date(b.created_at || 0).getTime();

    if (dateA !== dateB) return dateB - dateA;

    return Number(b.id || 0) - Number(a.id || 0);
  });

  const latestHistory = sortedHistories[0];

  if (
    !latestHistory ||
    normalize(latestHistory.status) !== normalize(expectedStatus)
  ) {
    return null;
  }

  return latestHistory;
};

const formatHistoryDate = (history) => {
  const dateValue = history?.acted_at || history?.created_at;
  if (!dateValue) return "-";

  return new Date(dateValue).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getSortedRequestHistories = (request) => {
  return [...getRequestHistories(request)].sort((a, b) => {
    const dateA = new Date(a.acted_at || a.created_at || 0).getTime();
    const dateB = new Date(b.acted_at || b.created_at || 0).getTime();

    if (dateA !== dateB) return dateA - dateB;
    return Number(a.id || 0) - Number(b.id || 0);
  });
};

// =========================================================
// CEK APPROVAL ROLE YANG MASIH VALID
// =========================================================

const getLatestValidRoleApprovalHistory = (request, role) => {
  const stages = ROLE_APPROVAL_STAGES[role];

  if (!stages) return null;

  const histories = getSortedRequestHistories(request);

  // Ambil riwayat approval milik role yang sedang login.
  const roleHistories = histories.filter((history) =>
    stages.includes(normalize(history.approval_stage)),
  );

  const latestRoleHistory = roleHistories[roleHistories.length - 1];

  if (!latestRoleHistory) return null;

  const approvedStatuses = ["APPROVED", "COMPLETED", "APPROVED (COMPLETED)"];

  if (!approvedStatuses.includes(normalize(latestRoleHistory.status))) {
    return null;
  }

  // Cari Cancel Approve yang terjadi setelah approval role tersebut.
  const approvalIndex = histories.findIndex(
    (history) => history.id === latestRoleHistory.id,
  );

  const hasLaterCancelApprove = histories.some(
    (history, index) =>
      index > approvalIndex &&
      ["CANCEL_APPROVE", "CANCEL APPROVE"].includes(normalize(history.status)),
  );

  if (hasLaterCancelApprove) return null;

  return latestRoleHistory;
};

const getHistoryStatusLabel = (status) => {
  const value = normalize(status);

  if (
    value === "APPROVED" ||
    value === "COMPLETED" ||
    value === "APPROVED (COMPLETED)"
  ) {
    return "Approved";
  }
  if (value === "REJECTED") return "Rejected";
  if (value === "CANCEL_APPROVE" || value === "CANCEL APPROVE")
    return "Cancel Approve";

  return status || "Aktivitas";
};

const getHistoryStatusClass = (status) => {
  const value = normalize(status);
  if (
    value === "APPROVED" ||
    value === "COMPLETED" ||
    value === "APPROVED (COMPLETED)"
  ) {
    return "approved";
  }
  if (value === "REJECTED") return "rejected";
  if (value === "CANCEL_APPROVE" || value === "CANCEL APPROVE") return "cancel";
  return "default";
};

const hasReachedRoleStage = (request, role) => {
  const stages = ROLE_APPROVAL_STAGES[role];

  // Admin dan Requester tidak dibatasi filter tahap
  if (role === "ADMIN" || role === "REQUESTER") {
    return true;
  }

  if (!stages) return false;

  const histories = getRequestHistories(request);

  return histories.some((history) =>
    stages.includes(normalize(history.approval_stage)),
  );
};

const isCompletedRequest = (request) => {
  const status = normalize(request.status);
  const stage = normalize(request.current_stage);

  return (
    stage === "COMPLETED" || ["APPROVED", "COMPLETED", "DONE"].includes(status)
  );
};

const matchesSearch = (request, keyword) => {
  if (!keyword) return true;

  const vendor = getRequestVendorData(request);

  const searchableValues = [
    vendor.vendor_code,
    vendor.nama_perusahaan,
    vendor.pic_vendor,
    vendor.email,
    request.id,
    request.form_number,
    request.rejection_reason,
    request.vendor_code,
  ];

  return searchableValues
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(keyword));
};

// =========================================================
// MASTER CARD APPROVAL
// =========================================================

const ALL_APPROVAL_CARDS = [
  {
    value: "ALL",
    label: "Semua",
    description: "Seluruh pengajuan aktif",
    stage: null,
    statuses: null,
    permission: "all",
  },
  {
    value: "REQUESTER",
    label: "Requester",
    description: "Seluruh pengajuan yang sedang diproses",
    stage: "REQUESTER",
    statuses: null,
    permission: "can_view",
  },
  {
    value: "ASISTEN_KADIV",
    label: "Asisten Kadiv (L1)",
    description: "Verifikasi dokumen vendor",
    stage: "ASISTEN_KADIV",
    statuses: [
      "PENDING_L1",
      "PENDING",
      "UNDER REVIEW",
      "IN_PROGRESS",
      "DRAFT",
      "CANCEL_APPROVE",
    ],
    permission: "can_approve",
  },
  {
    value: "KADIV_REQUESTER",
    label: "Kadiv SCM (L2)",
    description: "Approval pengajuan vendor SCM",
    stage: "KADIV",
    statuses: [
      "PENDING_L2",
      "PENDING",
      "UNDER REVIEW",
      "IN_PROGRESS",
      "DRAFT",
      "CANCEL_APPROVE",
    ],
    permission: "can_approve",
  },
  {
    value: "ACCOUNTING",
    label: "Accounting (L3)",
    description: "Input Account Group & Recon Account",
    stage: "ACCOUNTING",
    statuses: [
      "PENDING_L3",
      "PENDING",
      "UNDER REVIEW",
      "IN_PROGRESS",
      "REJECTED",
      "REVISION REQUIRED",
      "DRAFT",
      "CANCEL_APPROVE",
    ],
    permission: "can_edit",
  },
  {
    value: "TAX",
    label: "Tax (L4)",
    description: "Input Withholding Tax (PPh)",
    stage: "TAX",
    statuses: [
      "PENDING_L4",
      "PENDING_L3",
      "PENDING",
      "UNDER REVIEW",
      "IN_PROGRESS",
      "REJECTED",
      "REVISION REQUIRED",
      "DRAFT",
      "CANCEL_APPROVE",
    ],
    permission: "can_edit",
  },
  {
    value: "SAP",
    label: "SAP Team (L5)",
    description: "Review Full Form & Input SAP Code",
    stage: "SAP",
    statuses: [
      "PENDING_L3",
      "PENDING_L4",
      "PENDING_L5",
      "FORM_APPROVED",
      "PENDING",
      "UNDER REVIEW",
      "IN_PROGRESS",
      "REJECTED",
      "REVISION REQUIRED",
      "DRAFT",
      "CANCEL_APPROVE",
    ],
    permission: "can_edit",
  },
];

// =========================================================
// COMPONENT
// =========================================================

function Approval() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [requests, setRequests] = useState([]);
  const [historyRequests, setHistoryRequests] = useState([]);
  const [rejectedRequests, setRejectedRequests] = useState([]);
  const [selectedHistoryRequest, setSelectedHistoryRequest] = useState(null);

  const tabParam = normalize(searchParams.get("tab"));

  const [activeTab, setActiveTab] = useState(
    tabParam === "HISTORY"
      ? "HISTORY"
      : tabParam === "REJECTED"
        ? "REJECTED"
        : "PROCESS",
  );

  const [search, setSearch] = useState("");
  const [cardFilter, setCardFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [rejectedLoading, setRejectedLoading] = useState(false);

  const [stagePermissions, setStagePermissions] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);

  // =========================================================
  // USER ROLE
  // =========================================================

  const storedUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const userRole = normalize(storedUser?.role || storedUser?.role_name);

  const isRequester = userRole === "REQUESTER";

  const isUserAdmin =
    isAdmin || storedUser?.is_admin === true || userRole === "ADMIN";

  // =========================================================
  // CARD SESUAI HAK AKSES USER
  // =========================================================

  const approvalCards = useMemo(() => {
    if (isUserAdmin) {
      return ALL_APPROVAL_CARDS;
    }

    const roleStageMapping = {
      REQUESTER: ["REQUESTER"],
      ASISTEN_KADIV: ["ASISTEN_KADIV"],
      KADIV: ["KADIV"],
      ACCOUNTING: ["ACCOUNTING"],
      TAX: ["TAX"],
      SAP: ["SAP"],
    };

    const allowedStages = roleStageMapping[userRole] || [];

    return ALL_APPROVAL_CARDS.filter((card) => {
      if (card.value === "ALL") return false;

      if (!allowedStages.includes(card.stage)) return false;

      if (card.value === "REQUESTER" && isRequester) {
        return true;
      }

      const permission = stagePermissions[card.stage];

      console.log("CEK CARD ACCOUNTING:", {
        role: userRole,
        stage: card.stage,
        permission,
      });

      return (
        permission?.can_view === true ||
        permission?.can_edit === true ||
        permission?.can_approve === true
      );
    });
  }, [stagePermissions, isUserAdmin, userRole, isRequester]);

  // =========================================================
  // FETCH REQUEST DALAM PROSES
  // =========================================================

  const fetchRequests = async () => {
    setLoading(true);

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Token login tidak ditemukan.");
      }

      let currentUser = {};

      try {
        currentUser = JSON.parse(localStorage.getItem("user") || "{}");
      } catch {
        currentUser = {};
      }

      const currentRole = normalize(
        currentUser?.role || currentUser?.role_name,
      );

      const adminFromStorage =
        currentUser?.is_admin === true || currentRole === "ADMIN";

      const roleStageMapping = {
        REQUESTER: ["REQUESTER"],
        ASISTEN_KADIV: ["ASISTEN_KADIV"],
        KADIV: ["KADIV"],
        ACCOUNTING: ["ACCOUNTING"],
        TAX: ["TAX"],
        SAP: ["SAP"],
      };

      const stageList = adminFromStorage
        ? ["REQUESTER", "ASISTEN_KADIV", "KADIV", "ACCOUNTING", "TAX", "SAP"]
        : roleStageMapping[currentRole] || [];

      if (stageList.length === 0) {
        setRequests([]);
        setStagePermissions({});
        setIsAdmin(false);
        return;
      }

      const approvalTypes = ["NEW", "UPDATE"];

      const responses = await Promise.all(
        stageList.flatMap((stage) =>
          approvalTypes.map(async (type) => {
            try {
              const url =
                `${API_BASE_URL}/vendor-requests/stage/${stage}` +
                `?type=${type}`;

              const response = await fetch(url, {
                headers: getAuthHeaders(false),
              });

              const result = await response.json().catch(() => ({}));

              if (!response.ok) {
                console.error(`Gagal mengambil data stage ${stage}:`, result);

                return {
                  stage,
                  data: [],
                  permissions: null,
                };
              }

              return {
                stage,
                data: Array.isArray(result.data) ? result.data : [],
                permissions: result.permissions || null,
              };
            } catch (error) {
              console.error(`Error mengambil stage ${stage}:`, error);

              return {
                stage,
                data: [],
                permissions: null,
              };
            }
          }),
        ),
      );

      const permissionMap = {};

      responses.forEach((result) => {
        if (result.permissions) {
          permissionMap[result.stage] = result.permissions;
        }
      });

      setStagePermissions(permissionMap);

      const adminFromPermission = responses.some(
        (result) => result.permissions?.is_admin === true,
      );

      setIsAdmin(adminFromStorage || adminFromPermission);

      const combinedRequests = responses
        .flatMap((result) => result.data)
        .filter((request) => getApprovalType(request) !== null);

      const uniqueRequests = Array.from(
        new Map(
          combinedRequests.map((request) => [request.id, request]),
        ).values(),
      );

      const activeRequests = uniqueRequests.filter(
        (request) => !isCompletedRequest(request),
      );

      console.log("DATA APPROVAL AKTIF:", activeRequests);

      setRequests(activeRequests);
    } catch (error) {
      console.error("Error mengambil data approval:", error);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // FETCH HISTORY APPROVED
  // =========================================================

  const fetchHistory = async () => {
    setHistoryLoading(true);

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        setHistoryRequests([]);
        return;
      }

      const approvalTypes = ["NEW", "UPDATE"];

      const responses = await Promise.all(
        approvalTypes.map((type) =>
          fetch(`${API_BASE_URL}/vendor-requests/completed?type=${type}`, {
            headers: getAuthHeaders(false),
          }),
        ),
      );

      const results = await Promise.all(
        responses.map(async (response) => {
          const result = await response.json().catch(() => []);

          if (!response.ok) {
            throw new Error(
              result.message || "Gagal mengambil History Approved.",
            );
          }

          return Array.isArray(result)
            ? result
            : Array.isArray(result.data)
              ? result.data
              : [];
        }),
      );

      const completedRequests = results
        .flat()
        .filter((request) => getApprovalType(request) !== null);

      const uniqueRequests = Array.from(
        new Map(
          completedRequests.map((request) => [request.id, request]),
        ).values(),
      );

      // TAMBAHKAN DI SINI
      console.log(
        "DETAIL NEW DATA:",
        uniqueRequests.map((request) => ({
          request_id: request.id,
          vendor: request.vendor,
          details: request.details,
          new_data: request.details?.map((detail) => detail.new_data),
        })),
      );

      setHistoryRequests(uniqueRequests);
    } catch (error) {
      console.error("Error mengambil history:", error);
      setHistoryRequests([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  // =========================================================
  // FETCH HISTORY REJECTED
  // =========================================================

  const fetchRejected = async () => {
    setRejectedLoading(true);

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        setRejectedRequests([]);
        return;
      }

      const approvalTypes = ["NEW", "UPDATE"];

      const responses = await Promise.all(
        approvalTypes.map((type) =>
          fetch(`${API_BASE_URL}/vendor-requests/rejected?type=${type}`, {
            headers: getAuthHeaders(false),
          }),
        ),
      );

      const results = await Promise.all(
        responses.map(async (response) => {
          const result = await response.json().catch(() => []);

          if (!response.ok) {
            throw new Error(
              result.message || "Gagal mengambil History Rejected.",
            );
          }

          return Array.isArray(result)
            ? result
            : Array.isArray(result.data)
              ? result.data
              : [];
        }),
      );

      const data = results
        .flat()
        .filter((request) => getApprovalType(request) !== null);

      const uniqueRequests = Array.from(
        new Map(data.map((request) => [request.id, request])).values(),
      );

      setRejectedRequests(uniqueRequests);
    } catch (error) {
      console.error("Error mengambil history rejected:", error);
      setRejectedRequests([]);
    } finally {
      setRejectedLoading(false);
    }
  };

  // =========================================================
  // FILTER HISTORY SESUAI ROLE
  // =========================================================

  const visibleHistoryRequests = useMemo(() => {
    // KHUSUS SAP:
    // Hanya tampilkan vendor yang sudah COMPLETED
    // dan sudah memiliki Vendor Code.
    if (userRole === "SAP") {
      return historyRequests.filter((request) => {
        const status = normalize(request.status);
        const stage = normalize(request.current_stage);
        const vendor = getRequestVendorData(request);

        const vendorCode = vendor.vendor_code || request.vendor_code || "";

        return (
          getApprovalType(request) !== null &&
          stage === "COMPLETED" &&
          status === "COMPLETED" &&
          String(vendorCode).trim() !== ""
        );
      });
    }

    // KHUSUS REQUESTER:
    // Hanya tampilkan pengajuan yang sudah selesai sampai tahap SAP.
    if (isRequester) {
      return historyRequests.filter((request) => {
        const status = normalize(request.status);
        const stage = normalize(request.current_stage);

        return (
          getApprovalType(request) !== null &&
          stage === "COMPLETED" &&
          status === "COMPLETED"
        );
      });
    }

    // ROLE LAINNYA: PERTAHANKAN FILTER SEBELUMNYA.
    // ROLE SELAIN REQUESTER DAN SAP
    // Hanya tampilkan approval terakhir yang masih valid.
    return historyRequests.filter((request) => {
      return getLatestValidRoleApprovalHistory(request, userRole) !== null;
    });
  }, [historyRequests, userRole, isRequester]);

  const visibleRejectedRequests = useMemo(() => {
    return rejectedRequests.filter((request) =>
      getLatestRoleHistory(request, userRole, "REJECTED"),
    );
  }, [rejectedRequests, userRole]);

  // =========================================================
  // INITIAL LOAD
  // =========================================================

  useEffect(() => {
    fetchRequests();
    fetchHistory();
    fetchRejected();
  }, []);

  useEffect(() => {
    if (activeTab === "HISTORY" && visibleHistoryRequests.length === 0) {
      fetchHistory();
    }

    if (activeTab === "REJECTED" && visibleRejectedRequests.length === 0) {
      fetchRejected();
    }
  }, [activeTab]);

  // =========================================================
  // JUMLAH REQUEST SETIAP CARD
  // =========================================================

  const cardCounts = useMemo(() => {
    const counts = {};

    approvalCards.forEach((card) => {
      if (card.value === "ALL" || card.value === "REQUESTER") {
        counts[card.value] = requests.length;
        return;
      }

      counts[card.value] = requests.filter((request) => {
        const matchesStage =
          normalize(request.current_stage) === normalize(card.stage);

        const matchesStatus =
          !card.statuses ||
          card.statuses.some(
            (status) => normalize(status) === normalize(request.status),
          );

        return matchesStage && matchesStatus;
      }).length;
    });

    return counts;
  }, [requests, approvalCards]);

  // =========================================================
  // CARD YANG DIPILIH
  // =========================================================

  const selectedCard =
    approvalCards.find((card) => card.value === cardFilter) ||
    approvalCards[0] ||
    null;

  useEffect(() => {
    if (!approvalCards.some((card) => card.value === cardFilter)) {
      setCardFilter(approvalCards[0]?.value || "");
    }
  }, [approvalCards, cardFilter]);

  // =========================================================
  // FILTER REQUEST DAN SEARCH
  // =========================================================

  const filteredRequests = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    console.log("DEBUG FILTER SAP:", {
      userRole,
      cardFilter,
      selectedCard,
      requests: requests.map((request) => ({
        id: request.id,
        request_type: request.request_type,
        status: request.status,
        current_stage: request.current_stage,
      })),
    });

    return requests.filter((request) => {
      if (!selectedCard) return false;

      if (selectedCard.value !== "ALL" && selectedCard.value !== "REQUESTER") {
        const matchesStage =
          normalize(request.current_stage) === normalize(selectedCard.stage);

        if (!matchesStage) return false;

        if (
          selectedCard.statuses &&
          !selectedCard.statuses.some(
            (status) => normalize(status) === normalize(request.status),
          )
        ) {
          return false;
        }
      }

      return matchesSearch(request, keyword);
    });
  }, [requests, search, selectedCard]);

  // =========================================================
  // LABEL STAGE
  // =========================================================

  const getStageLabel = (stage) => {
    switch (normalize(stage)) {
      case "REQUESTER":
        return "Requester";
      case "ASISTEN_KADIV":
        return "Asisten Kadiv";
      case "KADIV":
        return "Kadiv SCM";
      case "ACCOUNTING":
        return "Accounting";
      case "TAX":
        return "Tax";
      case "SAP":
        return "SAP";
      case "COMPLETED":
        return "Completed";
      default:
        return stage || "-";
    }
  };

  // =========================================================
  // CLASS STAGE
  // =========================================================

  const getStageClass = (stage) => {
    switch (normalize(stage)) {
      case "REQUESTER":
        return "approval-stage requester";

      case "ASISTEN_KADIV":
        return "approval-stage asisten-kadiv";

      case "KADIV":
        return "approval-stage kadiv";

      case "ACCOUNTING":
        return "approval-stage accounting";

      case "TAX":
        return "approval-stage tax";

      case "SAP":
        return "approval-stage sap";

      case "COMPLETED":
        return "approval-stage completed";

      default:
        return "approval-stage";
    }
  };

  // =========================================================
  // CLASS STATUS
  // =========================================================

  const getStatusClass = (status) => {
    switch (normalize(status)) {
      case "PENDING":
      case "PENDING_L1":
      case "PENDING_L2":
      case "PENDING_L3":
      case "PENDING_L4":
      case "PENDING_L5":
        return "approval-status pending";

      case "UNDER REVIEW":
      case "FORM_APPROVED":
        return "approval-status review";

      case "APPROVED":
      case "COMPLETED":
        return "approval-status approved";

      case "REJECTED":
      case "REVISION REQUIRED":
      case "CANCEL_APPROVE":
        return "approval-status rejected";

      case "DRAFT":
        return "approval-status draft";

      default:
        return "approval-status";
    }
  };

  // =========================================================
  // DETAIL REQUEST
  // =========================================================

  const handleDetail = (request) => {
    const requestId = request.id;
    const approvalType = getApprovalType(request);

    if (!approvalType) return;

    if (isRequester) {
      navigate(`/vendor-requests/${requestId}?mode=view&type=${approvalType}`);
      return;
    }

    switch (normalize(request.current_stage)) {
      case "REQUESTER":
        navigate(`/procurement/${requestId}?type=${approvalType}`);
        break;

      case "ASISTEN_KADIV":
      case "KADIV":
        navigate(`/vendor-requests/${requestId}?type=${approvalType}`);
        break;

      case "ACCOUNTING":
        navigate(`/account/${requestId}?type=${approvalType}`);
        break;

      case "TAX":
        navigate(`/tax/${requestId}?type=${approvalType}`);
        break;

      case "SAP":
        navigate(`/sap/${requestId}?type=${approvalType}`);
        break;

      default:
        navigate(`/vendor-requests/${requestId}?type=${approvalType}`);
    }
  };

  // =========================================================
  // VIEW PDF
  // =========================================================

  const handleViewPdf = async (requestId) => {
    try {
      const token = localStorage.getItem("token");

      if (!token) {
        alert("Session login tidak ditemukan. Silakan login kembali.");
        return;
      }

      const pdfUrl = getPdfUrl(requestId);

      console.log("PDF URL:", pdfUrl);
      console.log("Request ID:", requestId);

      const response = await fetch(pdfUrl, {
        method: "GET",
        headers: getAuthHeaders(false, {
          Accept: "application/pdf",
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();

        console.error("PDF HTTP Status:", response.status);
        console.error("PDF Error Response:", errorText);

        alert(`PDF gagal dibuka. HTTP ${response.status}.`);
        return;
      }

      const blob = await response.blob();

      if (blob.type && !blob.type.includes("pdf")) {
        console.error("Response bukan PDF:", blob.type);
        alert("Server tidak mengembalikan file PDF.");
        return;
      }

      const objectUrl = window.URL.createObjectURL(blob);
      window.open(objectUrl, "_blank");

      setTimeout(() => {
        window.URL.revokeObjectURL(objectUrl);
      }, 60000);
    } catch (error) {
      console.error("Error membuka PDF:", error);
      alert("Terjadi kesalahan saat membuka PDF.");
    }
  };

  // =========================================================
  // SEARCH ENTER
  // =========================================================

  const handleSearchKeyDown = (event) => {
    if (event.key !== "Enter") return;

    const keyword = search.trim().toLowerCase();

    if (!keyword) return;

    const foundRequest = filteredRequests.find((request) => {
      const vendor = getRequestVendorData(request);

      return (
        String(vendor.vendor_code || "").toLowerCase() === keyword ||
        String(vendor.nama_perusahaan || "").toLowerCase() === keyword
      );
    });

    if (foundRequest) {
      handleDetail(foundRequest);
    } else {
      alert("Vendor tidak ditemukan pada card yang dipilih.");
    }
  };

  // =========================================================
  // LOADING
  // =========================================================

  if (loading) {
    return (
      <div className="approval-page">
        <div className="approval-loading">
          <div className="approval-loading-spinner"></div>
          <p>Memuat data approval...</p>
        </div>
      </div>
    );
  }

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="approval-page">
      {/* HEADER */}

      <div className="approval-header">
        <div className="approval-header-left">
          <div className="approval-header-icon">✓</div>

          <div>
            <h2>Approval Vendor</h2>

            <p>
              Kelola dan proses persetujuan pengajuan New Vendor dan Update
              Vendor berdasarkan tahapan workflow.
            </p>
          </div>
        </div>

        {/* SEARCH */}

        <div className="approval-search">
          <div className="approval-search-box">
            <span className="approval-search-icon">🔍</span>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={
                activeTab === "HISTORY"
                  ? "Cari vendor atau Vendor Code..."
                  : "Cari vendor..."
              }
            />

            {search && (
              <button
                type="button"
                className="approval-search-clear"
                onClick={() => setSearch("")}
              >
                ×
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TAB */}

      <div className="approval-tabs">
        <button
          type="button"
          className={`approval-tab ${activeTab === "PROCESS" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("PROCESS");
            setSearch("");
            setCardFilter(isUserAdmin ? "ALL" : approvalCards[0]?.value || "");

            setSearchParams({});
          }}
        >
          Dalam Proses
          <span>{requests.length}</span>
        </button>

        <button
          type="button"
          className={`approval-tab ${activeTab === "HISTORY" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("HISTORY");
            setSearch("");
            setCardFilter("");

            setSearchParams({ tab: "HISTORY" });
          }}
        >
          History Approved
          <span>{visibleHistoryRequests.length}</span>
        </button>

        <button
          type="button"
          className={`approval-tab ${activeTab === "REJECTED" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("REJECTED");
            setSearch("");
            setCardFilter("");

            setSearchParams({ tab: "REJECTED" });
          }}
        >
          History Rejected
          <span>{visibleRejectedRequests.length}</span>
        </button>
      </div>

      {/* =====================================================
          DALAM PROSES
      ===================================================== */}

      {activeTab === "PROCESS" && (
        <>
          {isUserAdmin && (
            <div className="approval-workflow">
              {approvalCards.map((card, index) => (
                <button
                  key={card.value}
                  type="button"
                  className={`approval-workflow-card ${
                    card.value === "ALL"
                      ? "stage-all"
                      : `stage-${card.value.toLowerCase()}`
                  } ${cardFilter === card.value ? "active" : ""}`}
                  onClick={() => setCardFilter(card.value)}
                >
                  <div className="workflow-card-number">
                    {cardCounts[card.value] ?? 0}
                  </div>

                  <div className="workflow-card-content">
                    <strong>{card.label}</strong>
                    <span>{card.description}</span>
                  </div>

                  {index < approvalCards.length - 1 && (
                    <span className="workflow-arrow" aria-hidden="true">
                      →
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          <div className="approval-list-card">
            <div className="approval-list-header">
              <div>
                <h4>{selectedCard?.label || "Daftar Pengajuan"}</h4>

                <p>{selectedCard?.description || "Daftar pengajuan vendor"}</p>
              </div>

              <div className="approval-list-total">
                <strong>{filteredRequests.length}</strong>
                <span>Pengajuan</span>
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="approval-empty">
                <div className="approval-empty-icon">✓</div>
                <h5>Tidak ada pengajuan</h5>
                <p>Belum ada vendor pada card yang dipilih.</p>
              </div>
            ) : (
              <div className="approval-table-wrapper">
                <table className="approval-table">
                  <thead>
                    <tr>
                      <th width="55">No</th>
                      <th>Vendor</th>
                      <th>Jenis Pengajuan</th>
                      <th>PIC Vendor</th>
                      <th>Email</th>
                      <th>Tahap</th>
                      <th>Status</th>
                      <th width="100">History</th>
                      <th width="100">PDF</th>
                      {!isRequester && <th width="120">Aksi</th>}
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRequests.map((request, index) => {
                      const vendor = getRequestVendorData(request);

                      const requestStage = normalize(request.current_stage);

                      return (
                        <tr key={request.id}>
                          <td>
                            <span className="approval-number">{index + 1}</span>
                          </td>

                          <td>
                            <div className="approval-vendor">
                              <strong>{vendor.nama_perusahaan || "-"}</strong>

                              <span>
                                {vendor.vendor_code ||
                                  request.form_number ||
                                  `Request #${request.id}`}
                              </span>
                            </div>
                          </td>

                          <td>{getApprovalTypeLabel(request)}</td>

                          <td>{vendor.pic_vendor || "-"}</td>

                          <td>{vendor.email || "-"}</td>

                          <td>
                            <span
                              className={getStageClass(request.current_stage)}
                            >
                              {getStageLabel(request.current_stage)}
                            </span>
                          </td>

                          <td>
                            <span className={getStatusClass(request.status)}>
                              {request.status === "FORM_APPROVED"
                                ? "Menunggu Kode SAP"
                                : request.status || "-"}
                            </span>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="approval-history-button"
                              onClick={() => setSelectedHistoryRequest(request)}
                              style={{
                                border: "1px solid #cbd5e1",
                                background: "#fff",
                                color: "#334155",
                                borderRadius: "7px",
                                padding: "6px 10px",
                                fontSize: "12px",
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Detail
                            </button>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="approval-pdf-button"
                              onClick={() => handleViewPdf(request.id)}
                            >
                              📄 PDF
                            </button>
                          </td>

                          {!isRequester && (
                            <td>
                              <button
                                type="button"
                                className="approval-process-button"
                                onClick={() => handleDetail(request)}
                              >
                                {requestStage === "REQUESTER"
                                  ? "Lanjutkan Draft"
                                  : request.status === "FORM_APPROVED"
                                    ? "Input Kode SAP"
                                    : "Proses"}{" "}
                                <span>→</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* =====================================================
          HISTORY APPROVED
      ===================================================== */}

      {activeTab === "HISTORY" && (
        <div className="approval-list-card">
          <div className="approval-list-header">
            <div>
              <h4>History Approved</h4>

              <p>
                Daftar pengajuan vendor yang telah selesai diproses sampai tahap
                SAP.
              </p>
            </div>

            <div className="approval-list-total">
              <strong>
                {
                  visibleHistoryRequests.filter((request) =>
                    matchesSearch(request, search.trim().toLowerCase()),
                  ).length
                }
              </strong>

              <span>Pengajuan</span>
            </div>
          </div>

          {historyLoading ? (
            <div className="approval-loading">
              <div className="approval-loading-spinner"></div>
              <p>Memuat History Approved...</p>
            </div>
          ) : (
            <div className="approval-table-wrapper">
              <table className="approval-table">
                <thead>
                  <tr>
                    <th width="55">No</th>
                    <th>Vendor</th>
                    <th>Jenis Pengajuan</th>
                    <th>PIC Vendor</th>
                    <th>Email</th>
                    <th>Tanggal Selesai</th>
                    <th width="100">History</th>
                    <th width="120">PDF</th>
                    {!isRequester && <th width="100">Aksi</th>}
                  </tr>
                </thead>

                <tbody>
                  {visibleHistoryRequests
                    .filter((request) =>
                      matchesSearch(request, search.trim().toLowerCase()),
                    )
                    .map((request, index) => {
                      const vendor = getRequestVendorData(request);

                      const approvedHistory = isRequester
                        ? null
                        : getLatestValidRoleApprovalHistory(request, userRole);

                      const latestCancelApprove = getSortedRequestHistories(
                        request,
                      )
                        .filter(
                          (history) =>
                            normalize(history.status) === "CANCEL_APPROVE",
                        )
                        .slice(-1)[0];

                      const approvedAt = formatHistoryDate(
                        approvedHistory ||
                          (isRequester ? latestCancelApprove : null),
                      );

                      return (
                        <tr key={request.id}>
                          <td>
                            <span className="approval-number">{index + 1}</span>
                          </td>

                          <td>
                            <div className="approval-vendor">
                              <strong>{vendor.nama_perusahaan || "-"}</strong>

                              <span>Request #{request.id}</span>
                            </div>
                          </td>

                          <td>{getApprovalTypeLabel(request)}</td>

                          <td>{vendor.pic_vendor || "-"}</td>

                          <td>{vendor.email || "-"}</td>

                          <td>{approvedAt}</td>

                          <td>
                            <button
                              type="button"
                              className="approval-history-button"
                              onClick={() => setSelectedHistoryRequest(request)}
                              style={{
                                border: "1px solid #cbd5e1",
                                background: "#fff",
                                color: "#334155",
                                borderRadius: "7px",
                                padding: "6px 10px",
                                fontSize: "12px",
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Detail
                            </button>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="approval-pdf-button"
                              onClick={() => handleViewPdf(request.id)}
                            >
                              📄 PDF
                            </button>
                          </td>

                          {!isRequester && (
                            <td>
                              <button
                                type="button"
                                className="approval-process-button"
                                onClick={() => handleDetail(request)}
                              >
                                Detail
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                  {visibleHistoryRequests.filter((request) =>
                    matchesSearch(request, search.trim().toLowerCase()),
                  ).length === 0 && (
                    <tr>
                      <td colSpan={isRequester ? 8 : 9}>
                        <div className="approval-empty">
                          <div className="approval-empty-icon">✓</div>

                          <h5>Belum ada History Approved</h5>

                          <p>
                            Data vendor yang sudah selesai diproses SAP akan
                            muncul di sini.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =====================================================
          HISTORY REJECTED
      ===================================================== */}

      {activeTab === "REJECTED" && (
        <div className="approval-list-card">
          <div className="approval-list-header">
            <div>
              <h4>History Rejected</h4>

              <p>
                Daftar pengajuan vendor yang ditolak atau memerlukan revisi oleh
                Requester.
              </p>
            </div>

            <div className="approval-list-total">
              <strong>
                {
                  visibleRejectedRequests.filter((request) =>
                    matchesSearch(request, search.trim().toLowerCase()),
                  ).length
                }
              </strong>

              <span>Pengajuan Ditolak</span>
            </div>
          </div>

          {rejectedLoading ? (
            <div className="approval-loading">
              <div className="approval-loading-spinner"></div>
              <p>Memuat History Rejected...</p>
            </div>
          ) : (
            <div className="approval-table-wrapper">
              <table className="approval-table">
                <thead>
                  <tr>
                    <th width="50">No</th>
                    <th>Vendor</th>
                    <th>Jenis Pengajuan</th>
                    <th>PIC Vendor</th>
                    <th>Email</th>
                    <th>Tahap Ditolak</th>
                    <th>Alasan Penolakan</th>
                    <th>Tanggal Ditolak</th>
                    <th width="100">History</th>
                    <th width="100">PDF</th>
                    {!isRequester && <th width="100">Aksi</th>}
                  </tr>
                </thead>

                <tbody>
                  {visibleRejectedRequests
                    .filter((request) =>
                      matchesSearch(request, search.trim().toLowerCase()),
                    )
                    .map((request, index) => {
                      const vendor = getRequestVendorData(request);

                      const rejectedAt = request.updated_at
                        ? new Date(request.updated_at).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-";

                      const latestRejectHistory = getRequestHistories(request)
                        .filter(
                          (history) => normalize(history.status) === "REJECTED",
                        )
                        .pop();

                      const rejectStage =
                        latestRejectHistory?.approval_stage ||
                        request.current_stage ||
                        "-";

                      const rejectReason =
                        request.rejection_reason ||
                        latestRejectHistory?.notes ||
                        "-";

                      return (
                        <tr key={request.id}>
                          <td>
                            <span className="approval-number">{index + 1}</span>
                          </td>

                          <td>
                            <div className="approval-vendor">
                              <strong>{vendor.nama_perusahaan || "-"}</strong>

                              <span>
                                {request.form_number ||
                                  `Request #${request.id}`}
                              </span>
                            </div>
                          </td>

                          <td>{getApprovalTypeLabel(request)}</td>

                          <td>{vendor.pic_vendor || "-"}</td>

                          <td>{vendor.email || "-"}</td>

                          <td>
                            <span className="badge bg-light text-dark border">
                              {getStageLabel(rejectStage)}
                            </span>
                          </td>

                          <td>
                            <div
                              style={{
                                maxWidth: "260px",
                                wordBreak: "break-word",
                                color: "#b91c1c",
                                fontSize: "12px",
                              }}
                              title={rejectReason}
                            >
                              {rejectReason}
                            </div>
                          </td>

                          <td>{rejectedAt}</td>

                          <td>
                            <button
                              type="button"
                              className="approval-history-button"
                              onClick={() => setSelectedHistoryRequest(request)}
                              style={{
                                border: "1px solid #cbd5e1",
                                background: "#fff",
                                color: "#334155",
                                borderRadius: "7px",
                                padding: "6px 10px",
                                fontSize: "12px",
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Detail
                            </button>
                          </td>

                          <td>
                            <button
                              type="button"
                              className="approval-pdf-button"
                              onClick={() => handleViewPdf(request.id)}
                            >
                              📄 PDF
                            </button>
                          </td>

                          {!isRequester && (
                            <td>
                              <button
                                type="button"
                                className="existing-detail-button"
                                onClick={() => handleDetail(request)}
                              >
                                Detail
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                  {visibleRejectedRequests.filter((request) =>
                    matchesSearch(request, search.trim().toLowerCase()),
                  ).length === 0 && (
                    <tr>
                      <td colSpan={isRequester ? 10 : 11}>
                        <div className="approval-empty">
                          <div className="approval-empty-icon">✓</div>

                          <h5>Belum ada History Rejected</h5>

                          <p>
                            Tidak ada pengajuan vendor yang berstatus ditolak.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =====================================================
          MODAL APPROVAL WORKFLOW HISTORY
      ===================================================== */}
      {selectedHistoryRequest &&
        (() => {
          const histories = getSortedRequestHistories(selectedHistoryRequest);
          const vendor = getRequestVendorData(selectedHistoryRequest);

          return (
            <div
              className="approval-history-modal-overlay"
              onClick={() => setSelectedHistoryRequest(null)}
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 9999,
                background: "rgba(15, 23, 42, 0.58)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "20px",
              }}
            >
              <div
                className="approval-history-modal"
                onClick={(event) => event.stopPropagation()}
                style={{
                  width: "min(760px, 100%)",
                  maxHeight: "85vh",
                  overflowY: "auto",
                  background: "#fff",
                  borderRadius: "14px",
                  padding: "24px",
                  boxShadow: "0 20px 60px rgba(0,0,0,.25)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "16px",
                    alignItems: "flex-start",
                    marginBottom: "6px",
                  }}
                >
                  <div>
                    <h3
                      style={{ margin: 0, color: "#1e293b", fontSize: "20px" }}
                    >
                      Approval Workflow History
                    </h3>
                    <p
                      style={{
                        margin: "6px 0 0",
                        color: "#64748b",
                        fontSize: "13px",
                      }}
                    >
                      {vendor.nama_perusahaan ||
                        `Request #${selectedHistoryRequest.id}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedHistoryRequest(null)}
                    aria-label="Tutup history"
                    style={{
                      border: 0,
                      background: "#f1f5f9",
                      color: "#475569",
                      borderRadius: "8px",
                      width: "34px",
                      height: "34px",
                      cursor: "pointer",
                      fontSize: "20px",
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </div>

                <div
                  style={{
                    color: "#64748b",
                    fontSize: "12px",
                    marginBottom: "20px",
                  }}
                >
                  {getApprovalTypeLabel(selectedHistoryRequest)} · Request #
                  {selectedHistoryRequest.id}
                </div>

                {histories.length === 0 ? (
                  <div
                    style={{
                      padding: "28px 16px",
                      textAlign: "center",
                      background: "#f8fafc",
                      borderRadius: "10px",
                      color: "#64748b",
                      fontSize: "13px",
                    }}
                  >
                    Belum ada riwayat aktivitas approval untuk pengajuan ini.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0",
                    }}
                  >
                    {histories.map((history, index) => {
                      const actorName =
                        history.acted_by_name ||
                        history.actor?.name ||
                        "Nama tidak tersedia";
                      const actorNik =
                        history.acted_by_nik || history.actor?.nik;
                      const actorEmail =
                        history.acted_by_email || history.actor?.email;
                      const statusClass = getHistoryStatusClass(history.status);
                      const statusColor =
                        statusClass === "approved"
                          ? { background: "#dcfce7", color: "#166534" }
                          : statusClass === "rejected"
                            ? { background: "#fee2e2", color: "#991b1b" }
                            : statusClass === "cancel"
                              ? { background: "#fef3c7", color: "#92400e" }
                              : { background: "#e2e8f0", color: "#334155" };

                      return (
                        <div
                          key={
                            history.id || `${history.approval_stage}-${index}`
                          }
                          style={{
                            display: "grid",
                            gridTemplateColumns: "22px 1fr",
                            columnGap: "12px",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                            }}
                          >
                            <span
                              style={{
                                width: "12px",
                                height: "12px",
                                borderRadius: "50%",
                                background:
                                  statusClass === "approved"
                                    ? "#16a34a"
                                    : statusClass === "rejected"
                                      ? "#dc2626"
                                      : statusClass === "cancel"
                                        ? "#d97706"
                                        : "#64748b",
                                marginTop: "5px",
                                flexShrink: 0,
                              }}
                            />
                            {index < histories.length - 1 && (
                              <span
                                style={{
                                  width: "2px",
                                  flex: 1,
                                  minHeight: "85px",
                                  background: "#e2e8f0",
                                }}
                              />
                            )}
                          </div>

                          <div style={{ paddingBottom: "22px" }}>
                            <div
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                gap: "8px",
                                marginBottom: "7px",
                              }}
                            >
                              <strong
                                style={{ color: "#1e293b", fontSize: "14px" }}
                              >
                                {getStageLabel(history.approval_stage || "-")}
                              </strong>
                              <span
                                style={{
                                  ...statusColor,
                                  borderRadius: "20px",
                                  padding: "3px 9px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                }}
                              >
                                {getHistoryStatusLabel(history.status)}
                              </span>
                            </div>

                            <div
                              style={{
                                color: "#334155",
                                fontSize: "13px",
                                fontWeight: 600,
                              }}
                            >
                              {actorName}
                            </div>
                            {(actorNik || actorEmail) && (
                              <div
                                style={{
                                  color: "#64748b",
                                  fontSize: "12px",
                                  marginTop: "2px",
                                }}
                              >
                                {[
                                  actorNik ? `NIK: ${actorNik}` : null,
                                  actorEmail,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                            <div
                              style={{
                                color: "#94a3b8",
                                fontSize: "12px",
                                marginTop: "5px",
                              }}
                            >
                              {formatHistoryDate(history)}
                            </div>
                            {history.notes && (
                              <div
                                style={{
                                  marginTop: "9px",
                                  padding: "10px 12px",
                                  background: "#f8fafc",
                                  border: "1px solid #e2e8f0",
                                  borderRadius: "8px",
                                  color: "#475569",
                                  fontSize: "12px",
                                  whiteSpace: "pre-wrap",
                                  overflowWrap: "anywhere",
                                }}
                              >
                                <strong
                                  style={{
                                    display: "block",
                                    marginBottom: "3px",
                                    color: "#334155",
                                  }}
                                >
                                  {statusClass === "cancel"
                                    ? "Alasan Cancel Approve"
                                    : statusClass === "rejected"
                                      ? "Alasan Penolakan"
                                      : "Catatan"}
                                </strong>
                                {history.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    marginTop: "8px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedHistoryRequest(null)}
                    style={{
                      border: 0,
                      borderRadius: "8px",
                      padding: "9px 18px",
                      background: "#1e40af",
                      color: "#fff",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}

export default Approval;
