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

const ROLE_APPROVAL_STAGES = {
  ASISTEN_KADIV: ["ASISTEN_KADIV"],
  KADIV: ["KADIV", "KADIV_REQUESTER"],
  ACCOUNTING: ["ACCOUNTING"],
  TAX: ["TAX"],
  SAP: ["SAP"],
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

  const typeParam = normalize(searchParams.get("type"));

  const requestType =
    typeParam === "UPDATE" || typeParam === "EXISTING" ? "UPDATE" : "NEW";

  const [requests, setRequests] = useState([]);
  const [historyRequests, setHistoryRequests] = useState([]);
  const [rejectedRequests, setRejectedRequests] = useState([]);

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

      const responses = await Promise.all(
        stageList.map(async (stage) => {
          try {
            const url =
              `${API_BASE_URL}/vendor-requests/stage/${stage}` +
              `?type=${requestType}`;

            const response = await fetch(url, {
              headers: getAuthHeaders(false),
            });

            const result = await response.json().catch(() => ({}));

            console.log("CEK APPROVAL:", {
              stage,
              status: response.status,
              result,
            });
            if (stage === "ACCOUNTING") {
              console.log("=== DEBUG ACCOUNTING EXISTING ===");
              console.log("HTTP STATUS:", response.status);
              console.log("RESPONSE DATA:", result.data);
              console.log(
                "JUMLAH PENGAJUAN:",
                Array.isArray(result.data) ? result.data.length : "BUKAN ARRAY",
              );

              console.table(
                (result.data || []).map((item) => ({
                  id: item.id,
                  form_number: item.form_number,
                  request_type: item.request_type,
                  status: item.status,
                  current_stage: item.current_stage,
                  vendor_id: item.vendor_id,
                })),
              );
            }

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

      const combinedRequests = responses.flatMap((result) => result.data);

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

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/completed?type=${requestType}`,
        {
          headers: getAuthHeaders(false),
        },
      );

      const result = await response.json().catch(() => []);

      if (!response.ok) {
        throw new Error(result.message || "Gagal mengambil History Approved.");
      }

      const data = Array.isArray(result)
        ? result
        : Array.isArray(result.data)
          ? result.data
          : [];

      const completedRequests = data.filter((request) =>
        isCompletedRequest(request),
      );

      setHistoryRequests(completedRequests);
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

      const response = await fetch(
        `${API_BASE_URL}/vendor-requests/rejected?type=${requestType}`,
        {
          headers: getAuthHeaders(false),
        },
      );

      const result = await response.json().catch(() => []);

      if (!response.ok) {
        throw new Error(result.message || "Gagal mengambil History Rejected.");
      }

      const data = Array.isArray(result)
        ? result
        : Array.isArray(result.data)
          ? result.data
          : [];

      console.log("=== DEBUG HISTORY REJECTED ===");
      console.log("FULL RESPONSE:", result);
      console.log("JUMLAH DATA:", data.length);
      console.log("DATA REJECTED PERTAMA:", data[0]);

      if (data.length > 0) {
        console.log("VENDOR:", data[0].vendor);
        console.log("DETAILS:", data[0].details);
        console.log(
          "VENDOR DATA HASIL PARSING:",
          getRequestVendorData(data[0]),
        );
      }

      setRejectedRequests(data);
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
    return historyRequests.filter((request) =>
      hasReachedRoleStage(request, userRole),
    );
  }, [historyRequests, userRole]);

  const visibleRejectedRequests = useMemo(() => {
    return rejectedRequests.filter((request) =>
      hasReachedRoleStage(request, userRole),
    );
  }, [rejectedRequests, userRole]);

  // =========================================================
  // INITIAL LOAD
  // =========================================================

  useEffect(() => {
    fetchRequests();
    fetchHistory();
    fetchRejected();
  }, [requestType]);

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
      case "ACCOUNTING":
        return "approval-stage accounting";
      case "TAX":
        return "approval-stage tax";
      case "SAP":
        return "approval-stage sap";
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
    const approvalType = requestType === "UPDATE" ? "UPDATE" : "NEW";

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
            <h2>
              {requestType === "UPDATE"
                ? "Approval Existing Vendor"
                : "Approval New Vendor"}
            </h2>

            <p>
              {requestType === "UPDATE"
                ? "Kelola dan proses persetujuan pembaruan data vendor yang sudah terdaftar berdasarkan tahapan workflow."
                : "Kelola dan proses persetujuan pengajuan vendor baru berdasarkan tahapan workflow."}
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

            setSearchParams(requestType === "UPDATE" ? { type: "UPDATE" } : {});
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

            setSearchParams({
              tab: "HISTORY",
              ...(requestType === "UPDATE" ? { type: "UPDATE" } : {}),
            });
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

            setSearchParams({
              tab: "REJECTED",
              ...(requestType === "UPDATE" ? { type: "UPDATE" } : {}),
            });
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
                      <th>PIC Vendor</th>
                      <th>Email</th>
                      <th>Tahap</th>
                      <th>Status</th>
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
                    <th>Vendor Code</th>
                    <th>PIC Vendor</th>
                    <th>Email</th>
                    <th>Tanggal Selesai</th>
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

                      const vendorCode =
                        request.vendor_code || vendor.vendor_code || "-";

                      const completedAt = request.completed_at
                        ? new Date(request.completed_at).toLocaleString(
                            "id-ID",
                            {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )
                        : "-";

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

                          <td>
                            <strong>{vendorCode}</strong>
                          </td>

                          <td>{vendor.pic_vendor || "-"}</td>

                          <td>{vendor.email || "-"}</td>

                          <td>{completedAt}</td>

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
                                {request.current_stage === "REQUESTER"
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

                  {visibleHistoryRequests.filter((request) =>
                    matchesSearch(request, search.trim().toLowerCase()),
                  ).length === 0 && (
                    <tr>
                      <td colSpan={isRequester ? 7 : 8}>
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
                    <th>PIC Vendor</th>
                    <th>Email</th>
                    <th>Tahap Ditolak</th>
                    <th>Alasan Penolakan</th>
                    <th>Tanggal Ditolak</th>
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
                      <td colSpan={isRequester ? 8 : 9}>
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
    </div>
  );
}

export default Approval;
