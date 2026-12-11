import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Dashboard.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { API_BASE_URL, getAuthHeaders } from "../../api/config";

function Dashboard() {
  const navigate = useNavigate();

  const [vendors, setVendors] = useState([]);
  const [vendorRequests, setVendorRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);

      const token = localStorage.getItem("token");

      const headers = {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      try {
        const headers = getAuthHeaders(false);

        // Ambil data vendor
        const vendorResponse = await fetch(`${API_BASE_URL}/vendors`, {
          method: "GET",
          headers,
        });

        const vendorData = await vendorResponse.json();

        if (!vendorResponse.ok) {
          throw new Error(vendorData.message || "Gagal mengambil data vendor.");
        }

        const vendorList = Array.isArray(vendorData)
          ? vendorData
          : Array.isArray(vendorData.data)
            ? vendorData.data
            : Array.isArray(vendorData.vendors)
              ? vendorData.vendors
              : [];

        setVendors(vendorList);

        // Ambil seluruh pengajuan vendor
        const requestResponse = await fetch(`${API_BASE_URL}/vendor-requests`, {
          method: "GET",
          headers,
        });

        const requestData = await requestResponse.json();

        if (!requestResponse.ok) {
          throw new Error(
            requestData.message || "Gagal mengambil data pengajuan.",
          );
        }

        const requestList = Array.isArray(requestData)
          ? requestData
          : Array.isArray(requestData.data)
            ? requestData.data
            : [];

        console.log("USER LOGIN:", user);
        console.log("DATA VENDOR REQUEST:", requestList);
        console.log(
          "REQUESTER FIELD:",
          requestList.map((item) => ({
            id: item.id,
            request_type: item.request_type,
            status: item.status,
            current_stage: item.current_stage,
            requested_by: item.requested_by,
            requested_by_nik: item.requested_by_nik,
            requested_by_email: item.requested_by_email,
          })),
        );

        setVendorRequests(requestList);

        console.log("Data vendor:", vendorList);
        console.log("Data vendor requests:", requestList);
      } catch (error) {
        console.error("Error dashboard:", error);

        setVendors([]);
        setVendorRequests([]);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  /*
  |--------------------------------------------------------------------------
  | USER LOGIN
  |--------------------------------------------------------------------------
  */

  const user = JSON.parse(localStorage.getItem("user")) || {};

  const userName = user?.name || user?.nama || user?.nama_lengkap || "User";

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

  const isApprover =
    ["ASISTEN_KADIV", "KADIV", "ACCOUNTING", "TAX", "SAP"].includes(userRole) ||
    user?.has_approval_access === true;

  const isAccounting = userRole === "ACCOUNTING";
  const isTax = userRole === "TAX";
  const isSap = userRole === "SAP";

  /*
  |--------------------------------------------------------------------------
  | WARNA DONUT CHART
  |--------------------------------------------------------------------------
  */

  const chartColors = [
    "#6750A4",
    "#4776E6",
    "#19A7A0",
    "#F0A23B",
    "#E66B83",
    "#6482AD",
    "#8B79C6",
    "#8A969F",
  ];

  /*
|--------------------------------------------------------------------------
| DONUT CHART KATEGORI VENDOR
|--------------------------------------------------------------------------
*/
  const categoryVendorMap = new Map();

  // 1. Ambil seluruh vendor yang sudah terdaftar
  vendors.forEach((vendor) => {
    if (!vendor.id) return;

    const categoryName =
      vendor.kategori?.name ||
      vendor.kategori?.nama ||
      vendor.kategori_other ||
      "Belum Dikategorikan";

    categoryVendorMap.set(String(vendor.id), categoryName);
  });

  // 2. Ambil pengajuan New yang belum tercatat di vendors
  vendorRequests.forEach((request) => {
    if (request.request_type !== "CREATE") return;

    const vendor = request.vendor;

    if (!vendor?.id) return;

    const vendorId = String(vendor.id);

    // Jangan menimpa data yang sudah diambil dari vendors
    if (categoryVendorMap.has(vendorId)) return;

    const categoryName =
      vendor.kategori?.name ||
      vendor.kategori?.nama ||
      vendor.kategori_other ||
      "Belum Dikategorikan";

    categoryVendorMap.set(vendorId, categoryName);
  });

  // 3. Hitung jumlah berdasarkan kategori
  const categoryCount = {};

  categoryVendorMap.forEach((categoryName) => {
    categoryCount[categoryName] = (categoryCount[categoryName] || 0) + 1;
  });

  // 4. Format data untuk Recharts
  const vendorCategoryData = Object.entries(categoryCount)
    .map(([name, value]) => ({
      name,
      value,
    }))
    .sort((a, b) => b.value - a.value);

  // 5. Total seluruh vendor pada Pie Chart
  const totalCategoryVendors = vendorCategoryData.reduce(
    (total, item) => total + item.value,
    0,
  );

  /*
  |--------------------------------------------------------------------------
  | PISAHKAN EXISTING DAN NEW
  |--------------------------------------------------------------------------
  */

  const existingVendors = vendors.filter(
    (vendor) => vendor.source_type === "EXISTING",
  );

  const newVendors = vendors.filter((vendor) => vendor.source_type === "NEW");

  /*
  |--------------------------------------------------------------------------
  | AMBIL STATUS VENDOR
  |--------------------------------------------------------------------------
  |
  | Existing:
  | Tidak menggunakan workflow status.
  |
  | New:
  | Status berasal dari vendor request terbaru.
  |
  */

  const getVendorStatus = (vendor) => {
    if (vendor.source_type === "EXISTING") {
      return null;
    }

    return (
      vendor.latest_request?.status || vendor.latestRequest?.status || null
    );
  };

  /*
  |--------------------------------------------------------------------------
  | CLASS STATUS
  |--------------------------------------------------------------------------
  */

  const getStatusClass = (status) => {
    if (!status) {
      return "";
    }

    return status.toLowerCase().replace(/\s+/g, "-");
  };

  /*
  |--------------------------------------------------------------------------
  | JENIS VENDOR
  |--------------------------------------------------------------------------
  */

  const getVendorType = (vendor) => {
    if (vendor.source_type === "EXISTING") {
      return "Existing";
    }

    return "New";
  };

  /*
  |--------------------------------------------------------------------------
  | CARD STATISTIK BERDASARKAN ROLE
  |--------------------------------------------------------------------------
  */

  const normalize = (value) =>
    String(value ?? "")
      .trim()
      .toUpperCase();

  // New Vendor dan Update Vendor digabung.
  const isRelevantRequest = (request) => {
    const type = normalize(request.request_type);
    return ["CREATE", "NEW", "UPDATE"].includes(type);
  };

  // Ambil riwayat approval.
  const getRequestHistories = (request) =>
    request?.approval_histories || request?.approvalHistories || [];

  // Tahap approval sesuai role.
  const roleStages = {
    ASISTEN_KADIV: ["ASISTEN_KADIV"],
    KADIV: ["KADIV", "KADIV_REQUESTER"],
    ACCOUNTING: ["ACCOUNTING", "KADIV_ACCOUNTING"],
    TAX: ["TAX", "KADIV_TAX"],
    SAP: ["SAP"],
  };

  // Ambil riwayat terakhir dari tahap tertentu.
  const getLatestStageHistory = (request, stages) => {
    const histories = getRequestHistories(request)
      .filter((history) => stages.includes(normalize(history.approval_stage)))
      .sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

    return histories[0] || null;
  };

  const isApprovedStatus = (status) =>
    ["APPROVED", "COMPLETED", "APPROVED (COMPLETED)"].includes(
      normalize(status),
    );

  const isRejectedStatus = (status) =>
    ["REJECTED", "REJECT"].includes(normalize(status));

  const isFinalRequest = (request) => {
    const stage = normalize(request.current_stage);
    const status = normalize(request.status);

    return (
      stage === "COMPLETED" ||
      stage === "REJECTED" ||
      ["COMPLETED", "APPROVED", "DONE", "REJECTED"].includes(status)
    );
  };

  const isDraftRequest = (request) =>
    normalize(request.current_stage) === "DRAFT" ||
    normalize(request.status) === "DRAFT";

  // Identifikasi pengajuan milik Requester yang login.
  const isMyRequest = (request) => {
    const userNik = normalize(user?.nik);
    const userEmail = normalize(user?.email);

    return (
      (userNik && normalize(request.requested_by_nik) === userNik) ||
      (userEmail && normalize(request.requested_by_email) === userEmail)
    );
  };

  // Cek apakah pengajuan sedang menunggu role yang login.
  const isPendingForCurrentRole = (request) => {
    const currentStage = normalize(request.current_stage);
    const status = normalize(request.status);

    if (isDraftRequest(request) || isFinalRequest(request)) {
      return false;
    }

    if (isAdmin) {
      return true;
    }

    if (isRequester) {
      return isMyRequest(request);
    }

    const stages = roleStages[userRole] || [];

    return (
      stages.includes(currentStage) &&
      !["REJECTED", "COMPLETED", "APPROVED", "DONE"].includes(status)
    );
  };

  // Cek apakah tahap role login sudah disetujui.
  const isApprovedByCurrentRole = (request) => {
    if (isAdmin) {
      return (
        normalize(request.current_stage) === "COMPLETED" ||
        ["COMPLETED", "APPROVED", "DONE"].includes(normalize(request.status))
      );
    }

    if (isRequester) {
      return (
        isMyRequest(request) &&
        (normalize(request.current_stage) === "COMPLETED" ||
          ["COMPLETED", "APPROVED", "DONE"].includes(normalize(request.status)))
      );
    }

    const stages = roleStages[userRole] || [];
    if (stages.length === 0) return false;

    const latestHistory = getLatestStageHistory(request, stages);

    return latestHistory ? isApprovedStatus(latestHistory.status) : false;
  };

  // Cek apakah tahap role login menolak pengajuan.
  const isRejectedByCurrentRole = (request) => {
    if (isAdmin) {
      return (
        normalize(request.current_stage) === "REJECTED" ||
        normalize(request.status) === "REJECTED"
      );
    }

    if (isRequester) {
      return (
        isMyRequest(request) &&
        (normalize(request.current_stage) === "REJECTED" ||
          normalize(request.status) === "REJECTED")
      );
    }

    const stages = roleStages[userRole] || [];
    if (stages.length === 0) return false;

    const latestHistory = getLatestStageHistory(request, stages);

    return latestHistory ? isRejectedStatus(latestHistory.status) : false;
  };

  // Filter New dan Update, lalu hitung sesuai role.
  const relevantRequests = vendorRequests.filter(isRelevantRequest);

  const allPendingRequests = relevantRequests.filter(isPendingForCurrentRole);

  const allApprovedRequests = relevantRequests.filter(isApprovedByCurrentRole);

  const allRejectedRequests = relevantRequests.filter(isRejectedByCurrentRole);

  // Total Vendor tidak dibatasi role.
  const totalVendor = vendors.length;

  const pendingVendor = allPendingRequests.length;
  const approvedVendor = allApprovedRequests.length;
  const rejectedVendor = allRejectedRequests.length;

  const pendingSubtitle = isAdmin
    ? "Seluruh pengajuan yang masih diproses"
    : isRequester
      ? "Pengajuan Anda yang masih diproses"
      : "Menunggu persetujuan pada tahap Anda";

  const approvedSubtitle = isAdmin
    ? "Seluruh pengajuan yang selesai disetujui"
    : isRequester
      ? "Pengajuan Anda yang selesai disetujui"
      : "Pengajuan yang telah Anda setujui";

  const rejectedSubtitle = isAdmin
    ? "Seluruh pengajuan yang ditolak"
    : isRequester
      ? "Pengajuan Anda yang ditolak"
      : "Pengajuan yang ditolak pada tahap Anda";

  /*
  |--------------------------------------------------------------------------
  | DATA PERTUMBUHAN VENDOR
  |--------------------------------------------------------------------------
  */

  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];

  const monthlyCount = {};

  vendors.forEach((vendor) => {
    if (!vendor.created_at) {
      return;
    }

    const date = new Date(vendor.created_at);

    const month = monthNames[date.getMonth()];

    monthlyCount[month] = (monthlyCount[month] || 0) + 1;
  });

  const vendorGrowthData = monthNames.map((month) => ({
    month,
    vendor: monthlyCount[month] || 0,
  }));

  /*
  |--------------------------------------------------------------------------
  | VENDOR TERBARU
  |--------------------------------------------------------------------------
  */

  const latestVendors = [...vendors]
    .sort((a, b) => {
      const dateA = new Date(a.created_at || 0);

      const dateB = new Date(b.created_at || 0);

      return dateB - dateA;
    })
    .slice(0, 5);

  /*
  |--------------------------------------------------------------------------
  | FORMAT TANGGAL
  |--------------------------------------------------------------------------
  */

  const formatDate = (date) => {
    if (!date) {
      return "-";
    }

    return new Date(date).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  /*
  |--------------------------------------------------------------------------
  | LOADING
  |--------------------------------------------------------------------------
  */

  if (loading) {
    return (
      <div className="page-content">
        <div className="content-card">
          <div className="card-header-custom">
            <h5>Memuat dashboard...</h5>
          </div>
        </div>
      </div>
    );
  }

  /*
  |--------------------------------------------------------------------------
  | DASHBOARD
  |--------------------------------------------------------------------------
  */

  return (
    <div className="page-content">
      {/* =====================================================
          WELCOME
      ===================================================== */}

      <div className="welcome-section">
        <div className="welcome-content">
          <p className="welcome-small">
            {isAdmin
              ? "PORTAL ADMINISTRATOR"
              : isApprover
                ? "PORTAL APPROVAL WORKFLOW"
                : "PORTAL PENGADAAN & VENDOR"}
          </p>

          <h2>Selamat datang kembali, {userName}</h2>

          <p className="welcome-description">
            {isAdmin
              ? "Kelola dan pantau seluruh data vendor, pengguna, dan alur persetujuan sistem."
              : isApprover
                ? "Pantau dan proses antrean verifikasi serta persetujuan vendor pada tahapan Anda."
                : "Kelola pengajuan vendor baru dan pantau status persetujuan vendor."}
          </p>
        </div>

        <div className="welcome-actions">
          {isAdmin ? (
            <button
              type="button"
              className="dashboard-action-btn user-management-button"
              onClick={() => navigate("/user")}
            >
              <span className="dashboard-btn-icon">
                <i className="bi bi-people-fill"></i>
              </span>
              <span className="dashboard-btn-label">
                <strong>User Management</strong>
                <small>Kelola pengguna sistem</small>
              </span>
              <i className="bi bi-arrow-up-right dashboard-btn-arrow"></i>
            </button>
          ) : (
            <>
              {isRequester && (
                <>
                  <button
                    type="button"
                    className="dashboard-action-btn existing-vendor-button"
                    onClick={() => navigate("/vendors/existing")}
                  >
                    <span className="dashboard-btn-icon">
                      <i className="bi bi-database-fill"></i>
                    </span>
                    <span className="dashboard-btn-label">
                      <strong>Existing Vendor</strong>
                      <small>Lihat data vendor</small>
                    </span>
                    <i className="bi bi-arrow-up-right dashboard-btn-arrow"></i>
                  </button>

                  <button
                    type="button"
                    className="dashboard-action-btn add-vendor-button"
                    onClick={() => navigate("/vendors/add")}
                  >
                    <span className="dashboard-btn-icon">
                      <i className="bi bi-plus-lg"></i>
                    </span>
                    <span className="dashboard-btn-label">
                      <strong>Tambah Vendor</strong>
                      <small>Daftarkan vendor baru</small>
                    </span>
                    <i className="bi bi-arrow-up-right dashboard-btn-arrow"></i>
                  </button>
                </>
              )}

              {isApprover && (
                <button
                  type="button"
                  className="dashboard-action-btn approval-vendor-button"
                  onClick={() => navigate("/approval")}
                >
                  <span className="dashboard-btn-icon">
                    <i className="bi bi-check2-circle"></i>
                  </span>
                  <span className="dashboard-btn-label">
                    <strong>Proses Approval</strong>
                    <small>Periksa antrean pengajuan</small>
                  </span>
                  <i className="bi bi-arrow-up-right dashboard-btn-arrow"></i>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* =====================================================
          STATISTICS
      ===================================================== */}

      <div className="row g-3 mb-4">
        {/* TOTAL VENDOR */}

        <div className="col-xl-3 col-md-6">
          <div
            className="stat-box"
            onClick={() => navigate("/vendors")}
            title="Klik untuk melihat daftar vendor"
          >
            <div className="stat-top">
              <span className="stat-title">Total Vendor</span>

              <div className="stat-symbol total-symbol">V</div>
            </div>

            <div className="stat-value">{totalVendor}</div>

            <div className="stat-bottom">Seluruh vendor</div>
          </div>
        </div>

        {/* REJECTED VENDOR */}

        <div className="col-xl-3 col-md-6">
          <div
            className="stat-box"
            onClick={() => navigate("/approval?tab=REJECTED")}
            title="Klik untuk melihat riwayat vendor ditolak"
          >
            <div className="stat-top">
              <span className="stat-title">Rejected Vendor</span>

              <div className="stat-symbol pending-symbol">R</div>
            </div>

            <div className="stat-value">{rejectedVendor}</div>

            <div className="stat-bottom">{rejectedSubtitle}</div>
          </div>
        </div>

        {/* PENDING APPROVAL */}

        <div className="col-xl-3 col-md-6">
          <div
            className="stat-box"
            onClick={() => navigate("/approval")}
            title="Klik untuk melihat antrean approval"
          >
            <div className="stat-top">
              <span className="stat-title">Pending Approval</span>

              <div className="stat-symbol pending-symbol">P</div>
            </div>

            <div className="stat-value">{pendingVendor}</div>

            <div className="stat-bottom">{pendingSubtitle}</div>
          </div>
        </div>

        {/* APPROVED */}

        <div className="col-xl-3 col-md-6">
          <div
            className="stat-box"
            onClick={() => navigate("/approval?tab=HISTORY")}
            title="Klik untuk melihat riwayat vendor disetujui"
          >
            <div className="stat-top">
              <span className="stat-title">Approved Vendor</span>

              <div className="stat-symbol active-symbol">A</div>
            </div>

            <div className="stat-value">{approvedVendor}</div>

            <div className="stat-bottom">{approvedSubtitle}</div>
          </div>
        </div>
      </div>

      {/* =====================================================
          CHARTS
      ===================================================== */}

      <div className="row g-3 mb-4">
        {/* DONUT CHART KATEGORI VENDOR */}
        <div className="col-xl-6 col-lg-6 col-12">
          <div className="content-card chart-card category-donut-card">
            <div className="card-header-custom">
              <div>
                <h5>Vendor berdasarkan Kategori</h5>
                <p>Distribusi vendor menurut kategori perusahaan</p>
              </div>
            </div>

            <div className="category-donut-content">
              {vendorCategoryData.length > 0 ? (
                <>
                  <div className="category-donut-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={vendorCategoryData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius="64%"
                          outerRadius="88%"
                          paddingAngle={3}
                          cornerRadius={5}
                          stroke="none"
                          isAnimationActive={true}
                          animationDuration={700}
                        >
                          {vendorCategoryData.map((entry, index) => (
                            <Cell
                              key={`category-${entry.name}`}
                              fill={chartColors[index % chartColors.length]}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          formatter={(value, name) => {
                            const percentage = totalCategoryVendors
                              ? (
                                  (Number(value) / totalCategoryVendors) *
                                  100
                                ).toFixed(1)
                              : "0.0";

                            return [`${value} vendor (${percentage}%)`, name];
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="category-donut-center">
                      <span className="category-donut-center-label">
                        Total Vendor
                      </span>
                      <strong>{totalCategoryVendors}</strong>
                      <span className="category-donut-center-caption">
                        Terdaftar
                      </span>
                    </div>
                  </div>

                  <div className="category-donut-legend">
                    {vendorCategoryData.map((item, index) => {
                      const percentage = totalCategoryVendors
                        ? ((item.value / totalCategoryVendors) * 100).toFixed(1)
                        : "0.0";

                      return (
                        <div className="category-legend-item" key={item.name}>
                          <span
                            className="category-legend-dot"
                            style={{
                              backgroundColor:
                                chartColors[index % chartColors.length],
                            }}
                          />
                          <div className="category-legend-info">
                            <span
                              className="category-legend-name"
                              title={item.name}
                            >
                              {item.name}
                            </span>
                            <span className="category-legend-percentage">
                              {percentage}%
                            </span>
                          </div>
                          <strong className="category-legend-count">
                            {item.value}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="category-donut-empty">
                  <div className="category-donut-empty-icon">◔</div>
                  <strong>Belum ada data kategori</strong>
                  <span>Data kategori vendor akan ditampilkan di sini.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* LINE CHART PERTUMBUHAN VENDOR */}
        <div className="col-xl-6 col-lg-6 col-12">
          <div className="content-card chart-card">
            <div className="card-header-custom">
              <div>
                <h5>Pertumbuhan Vendor</h5>
                <p>Jumlah vendor berdasarkan bulan</p>
              </div>
            </div>

            <div className="category-chart">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={vendorGrowthData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="vendor"
                    stroke="#764ba2"
                    strokeWidth={2}
                    dot
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================
          VENDOR TERBARU
      ===================================================== */}

      <div className="content-card">
        <div className="card-header-custom">
          <div>
            <h5>Vendor Terbaru</h5>

            <p>Vendor yang terakhir terdaftar dalam sistem</p>
          </div>

          <button
            type="button"
            className="view-all-button"
            onClick={() => navigate("/vendors/existing")}
          >
            Lihat Semua
          </button>
        </div>

        <div className="table-responsive">
          <table className="vendor-table">
            <thead>
              <tr>
                <th>VENDOR</th>

                <th>VENDOR CODE</th>

                <th>JENIS</th>

                <th>EMAIL</th>

                <th>TERDAFTAR</th>
              </tr>
            </thead>

            <tbody>
              {latestVendors.length > 0 ? (
                latestVendors.map((vendor) => {
                  const vendorType = getVendorType(vendor);

                  return (
                    <tr key={vendor.id}>
                      {/* VENDOR */}

                      <td>
                        <div className="vendor-name">
                          <strong>{vendor.nama_perusahaan}</strong>
                        </div>
                      </td>

                      {/* VENDOR CODE */}

                      <td>{vendor.vendor_code || "-"}</td>

                      {/* JENIS */}

                      <td>
                        <span
                          className={`status ${
                            vendor.source_type === "EXISTING"
                              ? "existing"
                              : "new"
                          }`}
                        >
                          {vendorType}
                        </span>
                      </td>

                      {/* EMAIL */}

                      <td>{vendor.email || "-"}</td>

                      {/* TANGGAL */}

                      <td>{formatDate(vendor.created_at)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" className="text-center py-4">
                    Belum ada vendor
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
