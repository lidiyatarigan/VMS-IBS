import { useState, useEffect } from "react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import "./DashboardLayout.css";
import ibsLogo from "../../assets/ibsw.png";
import { getAuthUser } from "../../api/config";
import { AlertModal } from "../common/AlertModal";

const navIconPaths = {
  dashboard: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </>
  ),
  new: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  existing: (
    <>
      <path d="M3 7.5h7l2 2H21v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M3 7.5v-2a2 2 0 0 1 2-2h4l2 2h6" />
    </>
  ),
  approval: (
    <>
      <path d="m9 12 2 2 4-4" />
      <circle cx="12" cy="12" r="9" />
    </>
  ),
  accounting: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 7h8M8 11h2M14 11h2M8 15h2M14 15h2" />
    </>
  ),
  tax: (
    <>
      <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6z" />
      <path d="M9 9h.01M15 15h.01M15 9l-6 6" />
    </>
  ),
  sap: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M8 9h8M8 12h5M8 15h8" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" />
    </>
  ),
};

function NavIcon({ name }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {navIconPaths[name]}
    </svg>
  );
}

export function DashboardLayout() {
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth > 767,
  );
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const isMobile = typeof window !== "undefined" && window.innerWidth <= 767;

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 767) setSidebarOpen(false);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile, location.pathname]);

  useEffect(() => {
    if (!sidebarOpen || !isMobile) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [sidebarOpen, isMobile]);

  /* =========================================================
     AUTH CHECK
  ========================================================= */
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login", { replace: true });
    }
  }, [navigate, location.pathname]);

  /* =========================================================
     USER
  ========================================================= */
  const user = getAuthUser();

  /* =========================================================
     LOGOUT
  ========================================================= */
  const handleLogout = () => {
    setShowLogoutConfirm(false);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login", { replace: true });
  };

  /* =========================================================
     ACTIVE MENU
  ========================================================= */
  const isActive = (menu) => {
    const path = location.pathname;

    if (menu === "dashboard") {
      return path === "/dashboard";
    }
    if (menu === "all-vendor") {
      return path === "/vendors/all" || path.startsWith("/vendors/all/");
    }
    if (menu === "new-vendor") {
      return (
        path === "/vendors/add" ||
        path.startsWith("/vendors/add/") ||
        path.startsWith("/procurement/")
      );
    }
    if (menu === "existing-vendor") {
      return (
        path === "/vendors/existing" ||
        path.startsWith("/vendors/existing/") ||
        path.startsWith("/vendors/detail/") ||
        path.startsWith("/vendors/edit/")
      );
    }

    if (menu === "approval-new" || menu === "approval-existing") {
      const type = String(
        new URLSearchParams(location.search).get("type") || "",
      )
        .trim()
        .toUpperCase();

      const isUpdate = type === "UPDATE" || type === "EXISTING";

      const isApprovalPage =
        path === "/approval" || path.startsWith("/approval/");

      const isDetailPage =
        path.startsWith("/vendor-requests/") ||
        path.startsWith("/kadiv-requester/") ||
        path.startsWith("/account/") ||
        path.startsWith("/tax/") ||
        path.startsWith("/tax-detail/") ||
        path.startsWith("/sap/") ||
        path.startsWith("/procurement/");

      if (menu === "approval-existing") {
        return isUpdate && (isApprovalPage || isDetailPage);
      }

      return !isUpdate && (isApprovalPage || isDetailPage);
    }
    if (menu === "approval") {
      return path === "/approval" || path.startsWith("/approval/");
    }
    if (menu === "account") {
      return path === "/account" || path.startsWith("/account/");
    }
    if (menu === "tax") {
      return path === "/tax" || path.startsWith("/tax/");
    }
    if (menu === "sap") {
      return path === "/sap" || path.startsWith("/sap/");
    }
    if (menu === "sap-history") {
      return path === "/sap-history" || path.startsWith("/sap-history/");
    }
    if (menu === "master-approval") {
      return (
        path === "/master-approvals" || path.startsWith("/master-approvals/")
      );
    }
    if (menu === "user-management") {
      return path === "/user" || path.startsWith("/user/");
    }

    return false;
  };

  /* =========================================================
     PAGE TITLE
  ========================================================= */
  const getPageTitle = () => {
    const path = location.pathname;

    if (path === "/dashboard") {
      return {
        title: "Dashboard",
        description: "Overview sistem vendor",
      };
    }
    if (path === "/vendors/all" || path.startsWith("/vendors/all/")) {
      return {
        title: "All Vendor",
        description: "Kelola seluruh vendor",
      };
    }
    if (path === "/vendors/add" || path.startsWith("/vendors/add/")) {
      return {
        title: "New Vendor",
        description: "Kelola pengajuan vendor baru",
      };
    }
    if (path === "/vendors/existing" || path.startsWith("/vendors/existing/")) {
      return {
        title: "Existing Vendor",
        description: "Kelola perubahan data vendor yang sudah terdaftar",
      };
    }
    if (path === "/approval" || path.startsWith("/approval/")) {
      const type = new URLSearchParams(location.search).get("type");
      if (type === "UPDATE" || type === "EXISTING") {
        return {
          title: "Approval Existing Vendor",
          description:
            "Kelola proses approval pembaruan data vendor yang sudah terdaftar",
        };
      }

      return {
        title: "Approval New Vendor",
        description: "Kelola proses approval registrasi vendor baru",
      };
    }
    if (path === "/account" || path.startsWith("/account/")) {
      return {
        title: "Accounting",
        description: "Kelola data akun dan proses accounting vendor",
      };
    }
    if (path === "/tax" || path.startsWith("/tax/")) {
      return {
        title: "Tax",
        description: "Kelola data perpajakan dan PPh vendor",
      };
    }
    if (path === "/sap" || path.startsWith("/sap/")) {
      return {
        title: "SAP Team",
        description: "Kelola pengisian Vendor Code SAP dan approval form",
      };
    }
    if (path === "/sap-history" || path.startsWith("/sap-history/")) {
      return {
        title: "History SAP",
        description: "Riwayat vendor yang telah selesai diproses SAP",
      };
    }
    if (path === "/master-approvals" || path.startsWith("/master-approvals/")) {
      return {
        title: "Master Approval",
        description: "Kelola hak akses dan approval pengguna",
      };
    }
    if (path === "/user" || path.startsWith("/user/")) {
      return {
        title: "User Management",
        description:
          "Kelola akun pengguna, status active/inactive, dan pengganti cuti",
      };
    }

    return {
      title: "Vendor System",
      description: "Vendor Management System",
    };
  };

  const page = getPageTitle();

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
    !isRequester &&
    (["ASISTEN_KADIV", "KADIV", "ACCOUNTING", "TAX", "SAP"].includes(
      userRole,
    ) ||
      user?.has_approval_access === true);

  const isAccounting = userRole === "ACCOUNTING";
  const isTax = userRole === "TAX";
  const isSap = userRole === "SAP";

  // Pembatasan menu sesuai role:
  // - Dashboard: Seluruh pengguna
  // - All Vendor: Digabungkan dengan menu Existing Vendor
  // - New Vendor: Admin dan Requester/Procurement
  // - Existing Vendor: Seluruh pengguna (Admin: import/edit/delete, Requester: edit, Approver: read-only)
  // - Approval: Admin dan Approver (Asisten Kadiv, Kadiv, Accounting, Tax, SAP)
  // - Accounting: Admin dan Accounting Lead (L3)
  // - Tax: Admin dan Tax Specialist (L4)
  // - SAP Team: Admin dan SAP Team (L5)
  // - History SAP: Admin dan SAP Team (L5)
  // - User Management: Khusus Administrator
  const canSeeAllVendor = false;
  const canSeeNewVendor = isAdmin || isRequester;
  const canSeeExistingVendor = true;
  const canSeeApproval = isAdmin || isApprover || isRequester;

  // Menu khusus tim, tidak ditampilkan untuk Admin
  const canSeeAccounting = false;
  const canSeeTax = false;
  const canSeeSap = false;

  // History SAP hanya untuk SAP Team
  const canSeeSapHistory = false;

  // User Management khusus Admin
  const canSeeUserManagement = isAdmin;

  const getRoleDisplayName = (role, admin) => {
    if (admin) return "Administrator";
    switch (role) {
      case "REQUESTER":
        return "Staff Requester SCM";
      case "PROCUREMENT":
        return "Staff Procurement";
      case "ASISTEN_KADIV":
        return "Asisten Kadiv SCM (L1)";
      case "KADIV":
        return "Kadiv SCM (L2)";
      case "ACCOUNTING":
        return "Accounting Lead (L3)";
      case "TAX":
        return "Tax Specialist (L4)";
      case "SAP":
        return "SAP Team (L5)";
      default:
        return role || "User";
    }
  };

  const toggleSidebar = () => setSidebarOpen((open) => !open);
  const navigateFromSidebar = (path) => {
    navigate(path);
    if (isMobile) setSidebarOpen(false);
  };

  return (
    <div className="dashboard">
      {isMobile && sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Tutup menu navigasi"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        id="app-sidebar"
        aria-label="Navigasi utama"
        className={`sidebar ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}
      >
        {/* BRAND */}
        <div className="brand">
          <div className="brand-logo" aria-hidden="true">
            <img src={ibsLogo} alt="IBS Logo" />
          </div>

          {sidebarOpen && (
            <div className="brand-text">
              <div className="brand-wordmark">
                <span className="brand-main">Vendor</span>
                <span className="brand-sub">System</span>
              </div>
              <span className="brand-caption">IBS Management Portal</span>
            </div>
          )}
        </div>

        {/* SIDEBAR CONTENT */}
        <div className="sidebar-content">
          {sidebarOpen && <p className="menu-label">MENU UTAMA</p>}

          {/* DASHBOARD */}
          <button
            type="button"
            className={`nav-item ${isActive("dashboard") ? "active" : ""}`}
            title={!sidebarOpen ? "Dashboard" : undefined}
            onClick={() => navigateFromSidebar("/dashboard")}
          >
            <NavIcon name="dashboard" />
            {sidebarOpen && <span>Dashboard</span>}
          </button>

          {/* ALL VENDOR */}
          {canSeeAllVendor && (
            <button
              type="button"
              className={`nav-item ${isActive("all-vendor") ? "active" : ""}`}
              onClick={() => navigate("/vendors/all")}
            >
              <NavIcon name="existing" />
              {sidebarOpen && <span>All Vendor</span>}
            </button>
          )}

          {sidebarOpen && canSeeNewVendor && (
            <p className="menu-label menu-label-group">DATA VENDOR</p>
          )}

          {/* NEW VENDOR */}
          {canSeeNewVendor && (
            <button
              type="button"
              className={`nav-item ${isActive("new-vendor") ? "active" : ""}`}
              title={!sidebarOpen ? "New Vendor" : undefined}
              onClick={() => navigateFromSidebar("/vendors/add")}
            >
              <NavIcon name="new" />
              {sidebarOpen && <span>New Vendor</span>}
            </button>
          )}

          {/* EXISTING VENDOR */}
          {canSeeExistingVendor && (
            <button
              type="button"
              className={`nav-item ${
                isActive("existing-vendor") ? "active" : ""
              }`}
              title={!sidebarOpen ? "Existing Vendor" : undefined}
              onClick={() => navigateFromSidebar("/vendors/existing")}
            >
              <NavIcon name="existing" />
              {sidebarOpen && <span>Existing Vendor</span>}
            </button>
          )}

          {sidebarOpen && canSeeApproval && (
            <p className="menu-label menu-label-group">ALUR PERSETUJUAN</p>
          )}

          {/* APPROVAL NEW VENDOR */}
          {canSeeApproval && (
            <button
              type="button"
              className={`nav-item ${isActive("approval-new") ? "active" : ""}`}
              title={
                !sidebarOpen
                  ? isRequester
                    ? "Proses Approval"
                    : "Approval New Vendor"
                  : undefined
              }
              onClick={() => navigateFromSidebar("/approval?type=NEW")}
            >
              <NavIcon name="approval" />
              {sidebarOpen && (
                <span>
                  {isRequester ? "Proses Approval" : "Approval New Vendor"}
                </span>
              )}
            </button>
          )}

          {/* APPROVAL EXISTING VENDOR */}
          {canSeeApproval && (
            <button
              type="button"
              className={`nav-item ${isActive("approval-existing") ? "active" : ""}`}
              title={!sidebarOpen ? "Approval Existing Vendor" : undefined}
              onClick={() => navigateFromSidebar("/approval?type=UPDATE")}
            >
              <NavIcon name="approval" />
              {sidebarOpen && <span>Approval Existing Vendor</span>}
            </button>
          )}

          {sidebarOpen &&
            (canSeeAccounting ||
              canSeeTax ||
              canSeeSap ||
              canSeeUserManagement) && (
              <p className="menu-label menu-label-group">PENGELOLAAN</p>
            )}

          {/* ACCOUNTING (Role Accounting & Admin) */}
          {canSeeAccounting && (
            <button
              type="button"
              className={`nav-item ${isActive("account") ? "active" : ""}`}
              title={!sidebarOpen ? "Accounting" : undefined}
              onClick={() => navigateFromSidebar("/account")}
            >
              <NavIcon name="accounting" />
              {sidebarOpen && <span>Accounting</span>}
            </button>
          )}

          {/* TAX (Role Tax & Admin) */}
          {canSeeTax && (
            <button
              type="button"
              className={`nav-item ${isActive("tax") ? "active" : ""}`}
              title={!sidebarOpen ? "Tax" : undefined}
              onClick={() => navigateFromSidebar("/tax")}
            >
              <NavIcon name="tax" />
              {sidebarOpen && <span>Tax</span>}
            </button>
          )}

          {/* SAP TEAM (Role SAP & Admin) */}
          {canSeeSap && (
            <button
              type="button"
              className={`nav-item ${isActive("sap") ? "active" : ""}`}
              title={!sidebarOpen ? "SAP Team" : undefined}
              onClick={() => navigateFromSidebar("/sap")}
            >
              <NavIcon name="sap" />
              {sidebarOpen && <span>SAP Team</span>}
            </button>
          )}

          {/* HISTORY SAP (Role SAP & Admin) */}
          {canSeeSapHistory && (
            <button
              type="button"
              className={`nav-item ${isActive("sap-history") ? "active" : ""}`}
              title={!sidebarOpen ? "History SAP" : undefined}
              onClick={() => navigateFromSidebar("/sap-history")}
            >
              <NavIcon name="history" />
              {sidebarOpen && <span>History SAP</span>}
            </button>
          )}

          {/* USER MANAGEMENT (ADMIN ONLY) */}
          {canSeeUserManagement && (
            <button
              type="button"
              className={`nav-item ${
                isActive("user-management") ? "active" : ""
              }`}
              title={!sidebarOpen ? "User Management" : undefined}
              onClick={() => navigateFromSidebar("/user")}
            >
              <NavIcon name="users" />
              {sidebarOpen && <span>User Management</span>}
            </button>
          )}
        </div>

        {/* SIDEBAR FOOTER */}
        <div className="sidebar-footer">
          <button
            type="button"
            className="logout-button"
            title={!sidebarOpen ? "Logout" : undefined}
            aria-label="Logout"
            onClick={() => setShowLogoutConfirm(true)}
          >
            <svg
              className="logout-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 17l5-5-5-5" />
              <path d="M15 12H3" />
              <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
            </svg>
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-content">
        <header className="top-header">
          <div className="header-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={toggleSidebar}
              aria-label={sidebarOpen ? "Tutup sidebar" : "Buka sidebar"}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              title={sidebarOpen ? "Tutup menu" : "Buka menu"}
            >
              {isMobile ? (
                sidebarOpen ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <path d="M9 4v16M14 9l3 3-3 3" />
                </svg>
              )}
            </button>

            <div>
              <h5>{page.title}</h5>
              <p>{page.description}</p>
            </div>
          </div>

          <div className="header-right">
            <div className="header-profile">
              <div className="header-avatar">
                {user?.name ? user.name.charAt(0).toUpperCase() : "A"}
              </div>

              <div className="header-profile-text">
                <strong>{user?.name || "Administrator"}</strong>
                <span>{getRoleDisplayName(userRole, isAdmin)}</span>
              </div>
            </div>
          </div>
        </header>

        <Outlet />
      </main>

      {/* LOGOUT CONFIRMATION MODAL */}
      <AlertModal
        isOpen={showLogoutConfirm}
        type="warning"
        title="Konfirmasi Logout"
        message="Apakah Anda yakin ingin keluar dari Vendor Management System?"
        confirmText="Ya, Logout"
        cancelText="Batal"
        showCancel={true}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </div>
  );
}

export default DashboardLayout;
