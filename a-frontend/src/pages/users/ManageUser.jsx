import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./ManageUser.css";
import { API_BASE_URL, getAuthHeaders } from "../../api/config";
import { useAlertModal } from "../../components/common";

export function ManageUser() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeLoading, setEmployeeLoading] = useState(false);
  const [employeeError, setEmployeeError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modal Tambah
  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Modal Edit
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editFormError, setEditFormError] = useState("");

  // Modal Detail
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailUser, setDetailUser] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [successMessage, setSuccessMessage] = useState("");

  const navigate = useNavigate();
  const { AlertModalComponent } = useAlertModal();

  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const initialForm = {
    name: "",
    nik: "",
    email: "",
    role_id: "",
    start_date: todayString,
    end_date: "",
    categories: [],
  };

  const [form, setForm] = useState(initialForm);

  const [editForm, setEditForm] = useState({
    role_id: "",
    start_date: "",
    end_date: "",
    categories: [],
  });

  // Role Tambah
  const selectedRole = roles.find(
    (role) => String(role.id) === String(form.role_id),
  );

  const isRequester = selectedRole?.name?.trim().toUpperCase() === "REQUESTER";

  // Role Edit
  const selectedEditRole = roles.find(
    (role) => String(role.id) === String(editForm.role_id),
  );

  const isEditRequester =
    selectedEditRole?.name?.trim().toUpperCase() === "REQUESTER";

  // Mengunci scroll jika modal terbuka
  useEffect(() => {
    const modalOpen = showAddModal || showEditModal || showDetailModal;

    document.body.style.overflow = modalOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [showAddModal, showEditModal, showDetailModal]);

  // ==========================================
  // DATA KARYAWAN HRIS
  // ==========================================

  const fetchEmployees = async () => {
    console.log("FETCH EMPLOYEES DIPANGGIL");

    setEmployeeLoading(true);
    setEmployeeError("");

    try {
      const response = await fetch(`${API_BASE_URL}/hris/employees`, {
        headers: {
          ...getAuthHeaders(false),
          Accept: "application/json",
        },
      });

      console.log("HRIS STATUS:", response.status);

      const result = await response.json();

      console.log("HRIS RESPONSE:", result);

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Gagal mengambil data karyawan HRIS.",
        );
      }

      setEmployees(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      console.error("Gagal mengambil karyawan HRIS:", err);

      setEmployeeError(
        err.message || "Terjadi kesalahan saat mengambil data HRIS.",
      );
    } finally {
      setEmployeeLoading(false);
    }
  };

  // ==========================================
  // DATA PENGGUNA DAN ROLE
  // ==========================================

  const fetchData = async () => {
    setLoading(true);
    setError("");

    try {
      const [userResponse, roleResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/users`, {
          headers: getAuthHeaders(false),
        }),
        fetch(`${API_BASE_URL}/roles`, {
          headers: getAuthHeaders(false),
        }),
      ]);

      if (!userResponse.ok || !roleResponse.ok) {
        throw new Error("Gagal mengambil data pengguna.");
      }

      const userData = await userResponse.json();
      const roleData = await roleResponse.json();

      setUsers(Array.isArray(userData.data) ? userData.data : []);

      setRoles(
        Array.isArray(roleData)
          ? roleData
          : Array.isArray(roleData.data)
            ? roleData.data
            : [],
      );
    } catch (err) {
      console.error("Gagal mengambil data:", err);
      setError(err.message || "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const getRoleName = (user) => {
    if (user.role?.name) return user.role.name;

    const role = roles.find((item) => Number(item.id) === Number(user.role_id));

    return role?.name || "Belum memiliki role";
  };

  const getAccessStatus = (user) => {
    const currentDate = new Date();
    currentDate.setHours(0, 0, 0, 0);

    if (user.start_date) {
      const startDate = new Date(`${user.start_date.slice(0, 10)}T00:00:00`);

      if (startDate > currentDate) return "Belum Aktif";
    }

    if (user.end_date) {
      const endDate = new Date(`${user.end_date.slice(0, 10)}T00:00:00`);

      if (endDate < currentDate) return "Kedaluwarsa";
    }

    return "Aktif";
  };

  const formatDate = (date) => {
    if (!date) return "Tidak ditentukan";

    const parsedDate = new Date(`${date.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) return "-";

    return parsedDate.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const getErrorMessage = (data) => {
    if (data.errors) {
      return Object.values(data.errors).flat().join("\n");
    }

    return data.message || "Terjadi kesalahan.";
  };

  // ==========================================
  // FILTER DAN PENCARIAN
  // ==========================================

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const keyword = search.toLowerCase();

      const matchesSearch =
        (user.name || "").toLowerCase().includes(keyword) ||
        (user.nik || "").toLowerCase().includes(keyword) ||
        (user.email || "").toLowerCase().includes(keyword);

      const matchesRole =
        roleFilter === "all" || String(user.role_id) === String(roleFilter);

      const matchesStatus =
        statusFilter === "all" || getAccessStatus(user) === statusFilter;

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const filteredEmployees = useMemo(() => {
    const keyword = employeeSearch.trim().toLowerCase();

    return employees.filter((employee) => {
      const alreadyRegistered = users.some(
        (user) =>
          String(user.nik).trim().toLowerCase() ===
          String(employee.nik).trim().toLowerCase(),
      );

      const matchesSearch =
        (employee.name || "").toLowerCase().includes(keyword) ||
        (employee.nik || "").toLowerCase().includes(keyword) ||
        (employee.email || "").toLowerCase().includes(keyword);

      return !alreadyRegistered && matchesSearch;
    });
  }, [employees, users, employeeSearch]);

  const activeCount = users.filter(
    (user) => getAccessStatus(user) === "Aktif",
  ).length;

  const inactiveCount = users.length - activeCount;

  const handleSelectEmployee = (employee) => {
    setForm((prev) => ({
      ...prev,
      name: employee.name,
      nik: employee.nik,
      email: employee.email,
    }));

    setEmployeeSearch(employee.name);
    setEmployeeError("");
    setFormError("");
  };

  const handleClearEmployee = () => {
    setForm((prev) => ({
      ...prev,
      name: "",
      nik: "",
      email: "",
    }));

    setEmployeeSearch("");
    setEmployeeError("");
  };

  // ==========================================
  // TAMBAH PENGGUNA
  // ==========================================

  const openAddModal = () => {
    setForm({
      ...initialForm,
      start_date: todayString,
    });

    setEmployeeSearch("");
    setEmployeeError("");
    setFormError("");
    setSuccessMessage("");
    setShowAddModal(true);

    fetchEmployees();
  };

  const closeAddModal = () => {
    if (saving) return;

    setShowAddModal(false);
    setFormError("");
    setEmployeeSearch("");
    setEmployeeError("");
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => {
      const updated = { ...prev, [name]: value };

      if (
        name === "role_id" &&
        roles
          .find((role) => String(role.id) === String(value))
          ?.name?.trim()
          .toUpperCase() !== "REQUESTER"
      ) {
        updated.categories = [];
      }

      return updated;
    });

    setFormError("");
  };

  const handleCategoryChange = (category) => {
    setForm((prev) => {
      const exists = prev.categories.includes(category);

      return {
        ...prev,
        categories: exists
          ? prev.categories.filter((item) => item !== category)
          : [...prev.categories, category],
      };
    });

    setFormError("");
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.nik || !form.name || !form.email) {
      setFormError("Silakan pilih karyawan dari daftar HRIS terlebih dahulu.");
      return;
    }

    if (!form.role_id) {
      setFormError("Silakan pilih role pengguna.");
      return;
    }

    if (isRequester && form.categories.length === 0) {
      setFormError("Pilih minimal satu kategori SCM atau BR.");
      return;
    }

    if (form.end_date && form.end_date < form.start_date) {
      setFormError("Tanggal akhir akses tidak boleh sebelum tanggal mulai.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      nik: form.nik.trim(),
      email: form.email.trim(),
      role_id: Number(form.role_id),
      start_date: form.start_date,
      end_date: form.end_date || null,
    };

    if (isRequester) {
      payload.categories = form.categories;
    }

    setSaving(true);

    try {
      const response = await fetch(`${API_BASE_URL}/users`, {
        method: "POST",
        headers: {
          ...getAuthHeaders(false),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data));
      }

      setUsers((prev) => [data.data, ...prev]);
      setShowAddModal(false);
      setSuccessMessage("Pengguna berhasil ditambahkan.");

      setForm({
        ...initialForm,
        start_date: todayString,
      });
    } catch (err) {
      console.error("Gagal menambahkan pengguna:", err);
      setFormError(err.message || "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // EDIT PENGGUNA
  // ==========================================

  const openEditModal = async (userId) => {
    setEditFormError("");
    setEditingUser(null);
    setShowEditModal(true);

    try {
      const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
        headers: getAuthHeaders(false),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(result));
      }

      const user = result.data;

      setEditingUser(user);

      setEditForm({
        role_id: String(user.role_id),
        start_date: user.start_date?.slice(0, 10) || "",
        end_date: user.end_date?.slice(0, 10) || "",
        categories: (user.requester_category_access || []).map(
          (item) => item.category_type,
        ),
      });
    } catch (err) {
      console.error("Gagal mengambil detail pengguna:", err);
      setEditFormError(err.message || "Gagal mengambil detail pengguna.");
    }
  };

  const closeEditModal = () => {
    if (editSaving) return;

    setShowEditModal(false);
    setEditingUser(null);
    setEditFormError("");
  };

  const handleEditFormChange = (e) => {
    const { name, value } = e.target;

    setEditForm((prev) => {
      const updated = { ...prev, [name]: value };

      if (
        name === "role_id" &&
        roles
          .find((role) => String(role.id) === String(value))
          ?.name?.trim()
          .toUpperCase() !== "REQUESTER"
      ) {
        updated.categories = [];
      }

      return updated;
    });

    setEditFormError("");
  };

  const handleEditCategoryChange = (category) => {
    setEditForm((prev) => {
      const exists = prev.categories.includes(category);

      return {
        ...prev,
        categories: exists
          ? prev.categories.filter((item) => item !== category)
          : [...prev.categories, category],
      };
    });

    setEditFormError("");
  };

  const handleEditUser = async (e) => {
    e.preventDefault();
    setEditFormError("");

    if (!editingUser) return;

    if (!editForm.role_id) {
      setEditFormError("Silakan pilih role pengguna.");
      return;
    }

    if (isEditRequester && editForm.categories.length === 0) {
      setEditFormError("Pilih minimal satu kategori SCM atau BR.");
      return;
    }

    if (editForm.end_date && editForm.end_date < editForm.start_date) {
      setEditFormError(
        "Tanggal akhir akses tidak boleh sebelum tanggal mulai.",
      );
      return;
    }

    const payload = {
      role_id: Number(editForm.role_id),
      start_date: editForm.start_date,
      end_date: editForm.end_date || null,
    };

    if (isEditRequester) {
      payload.categories = editForm.categories;
    }

    setEditSaving(true);

    try {
      const response = await fetch(`${API_BASE_URL}/users/${editingUser.id}`, {
        method: "PUT",
        headers: {
          ...getAuthHeaders(false),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data));
      }

      setUsers((prev) =>
        prev.map((user) => (user.id === editingUser.id ? data.data : user)),
      );

      setShowEditModal(false);
      setEditingUser(null);
      setSuccessMessage("Data pengguna berhasil diperbarui.");
    } catch (err) {
      console.error("Gagal memperbarui pengguna:", err);
      setEditFormError(err.message || "Terjadi kesalahan.");
    } finally {
      setEditSaving(false);
    }
  };

  // ==========================================
  // DETAIL PENGGUNA
  // ==========================================

  const openDetailModal = async (userId) => {
    setShowDetailModal(true);
    setDetailUser(null);
    setDetailError("");
    setDetailLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
        headers: getAuthHeaders(false),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(result));
      }

      setDetailUser(result.data);
    } catch (err) {
      console.error("Gagal mengambil detail pengguna:", err);
      setDetailError(err.message || "Gagal mengambil detail pengguna.");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetailModal = () => {
    setShowDetailModal(false);
    setDetailUser(null);
    setDetailError("");
  };

  // ==========================================
  // TAMPILAN
  // ==========================================

  return (
    <div className="manage-user-page">
      <div className="manage-user-container">
        {/* HEADER */}
        <div className="manage-user-header">
          <div>
            <h2>Manajemen Pengguna</h2>
            <p>
              Kelola akun pengguna dan hak akses pada Vendor Management System.
            </p>
          </div>

          <div className="manage-user-header-actions">
            <button
              type="button"
              className="manage-user-add"
              onClick={openAddModal}
            >
              <span>+</span>
              Tambah Pengguna
            </button>

            <button
              type="button"
              className="manage-user-refresh"
              onClick={fetchData}
              disabled={loading}
            >
              <span className="refresh-icon">↻</span>
              Refresh
            </button>
          </div>
        </div>

        {/* NOTIFIKASI BERHASIL */}
        {successMessage && (
          <div className="user-success-message">
            <span>✓</span>
            {successMessage}

            <button type="button" onClick={() => setSuccessMessage("")}>
              ×
            </button>
          </div>
        )}

        {/* SUMMARY */}
        <div className="user-summary">
          <div className="summary-card">
            <div className="summary-icon total-icon">👥</div>
            <div>
              <span>Total Pengguna</span>
              <h3>{users.length}</h3>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-icon active-icon">✓</div>
            <div>
              <span>Akses Aktif</span>
              <h3>{activeCount}</h3>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-icon inactive-icon">⌛</div>
            <div>
              <span>Belum Aktif / Kedaluwarsa</span>
              <h3>{inactiveCount}</h3>
            </div>
          </div>
        </div>

        {/* TABEL PENGGUNA */}
        <div className="manage-user-card">
          <div className="manage-user-card-header">
            <div>
              <h4>Daftar Pengguna</h4>
              <p>Informasi akun dan periode akses pengguna VMS.</p>
            </div>

            <span className="user-total-label">
              {filteredUsers.length} pengguna ditemukan
            </span>
          </div>

          <div className="user-toolbar">
            <div className="user-search">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Cari nama, NIK, atau email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="user-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="all">Semua Role</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>

            <select
              className="user-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Semua Status</option>
              <option value="Aktif">Aktif</option>
              <option value="Belum Aktif">Belum Aktif</option>
              <option value="Kedaluwarsa">Kedaluwarsa</option>
            </select>
          </div>

          {loading ? (
            <div className="user-state">
              <div className="user-spinner"></div>
              <p>Memuat data pengguna...</p>
            </div>
          ) : error ? (
            <div className="user-state user-error">
              <p>{error}</p>
              <button onClick={fetchData}>Coba Lagi</button>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="user-state">
              <div className="empty-user-icon">👤</div>
              <h5>Pengguna tidak ditemukan</h5>
              <p>Coba ubah kata kunci atau filter pencarian.</p>
            </div>
          ) : (
            <div className="user-table-wrapper">
              <table className="manage-user-table">
                <thead>
                  <tr>
                    <th>Pengguna</th>
                    <th>NIK</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Periode Akses</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredUsers.map((user) => {
                    const status = getAccessStatus(user);

                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="user-name-cell">
                            <div className="user-avatar">
                              {(user.name || "U").charAt(0).toUpperCase()}
                            </div>
                            <strong>{user.name || "-"}</strong>
                          </div>
                        </td>

                        <td>{user.nik || "-"}</td>

                        <td className="user-email">{user.email || "-"}</td>

                        <td>
                          <span className="user-role-badge">
                            {getRoleName(user)}
                          </span>
                        </td>

                        <td>
                          <div className="user-access-period">
                            <span>{formatDate(user.start_date)}</span>
                            <small>s.d. {formatDate(user.end_date)}</small>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`user-status-badge ${
                              status === "Aktif"
                                ? "status-active"
                                : status === "Belum Aktif"
                                  ? "status-pending"
                                  : "status-expired"
                            }`}
                          >
                            <span className="status-dot"></span>
                            {status}
                          </span>
                        </td>

                        <td>
                          <div className="user-action-buttons">
                            <button
                              type="button"
                              className="user-edit-button"
                              onClick={() => openEditModal(user.id)}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className="user-detail-button"
                              onClick={() => openDetailModal(user.id)}
                            >
                              Detail
                              <span>→</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="manage-user-footer">
          Menampilkan {filteredUsers.length} dari {users.length} pengguna
        </div>
      </div>

      {/* ====================================== */}
      {/* MODAL TAMBAH PENGGUNA */}
      {/* ====================================== */}

      {showAddModal && (
        <div className="user-modal-overlay" onClick={closeAddModal}>
          <div className="user-modal" onClick={(e) => e.stopPropagation()}>
            <div className="user-modal-header">
              <div>
                <h3>Tambah Pengguna</h3>
                <p>Masukkan informasi pengguna dan tentukan hak aksesnya.</p>
              </div>

              <button
                type="button"
                className="user-modal-close"
                onClick={closeAddModal}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleAddUser}>
              <div className="user-modal-body">
                {formError && (
                  <div className="user-form-error">
                    {formError.split("\n").map((message, index) => (
                      <div key={index}>{message}</div>
                    ))}
                  </div>
                )}

                {/* PILIH KARYAWAN HRIS */}
                <div className="user-form-group">
                  <label>
                    Pilih Karyawan <span>*</span>
                  </label>

                  <input
                    type="text"
                    placeholder="Cari nama, NIK, atau email karyawan..."
                    value={employeeSearch}
                    onChange={(e) => {
                      setEmployeeSearch(e.target.value);

                      if (form.nik) {
                        setForm((prev) => ({
                          ...prev,
                          name: "",
                          nik: "",
                          email: "",
                        }));
                      }
                    }}
                    autoComplete="off"
                  />

                  {employeeLoading && (
                    <small>Memuat daftar karyawan HRIS...</small>
                  )}

                  {employeeError && (
                    <div className="user-form-error">
                      {employeeError}

                      <button
                        type="button"
                        onClick={fetchEmployees}
                        disabled={employeeLoading}
                      >
                        Coba Lagi
                      </button>
                    </div>
                  )}

                  {!employeeLoading &&
                    !employeeError &&
                    employeeSearch.trim() !== "" &&
                    !form.nik && (
                      <div className="hris-employee-results">
                        {filteredEmployees.length > 0 ? (
                          filteredEmployees.slice(0, 10).map((employee) => (
                            <button
                              type="button"
                              key={employee.nik}
                              className="hris-employee-option"
                              onClick={() => handleSelectEmployee(employee)}
                            >
                              <div className="hris-employee-option-info">
                                <strong>{employee.name}</strong>
                                <span>NIK: {employee.nik}</span>
                                <small>{employee.email}</small>
                              </div>
                            </button>
                          ))
                        ) : (
                          <div className="hris-employee-empty">
                            Karyawan tidak ditemukan atau sudah terdaftar.
                          </div>
                        )}
                      </div>
                    )}
                </div>

                {/* IDENTITAS KARYAWAN TERPILIH */}
                {form.nik && (
                  <div className="hris-selected-employee">
                    <div className="hris-selected-employee-header">
                      <strong>Data Karyawan Terpilih</strong>

                      <button type="button" onClick={handleClearEmployee}>
                        Ganti Karyawan
                      </button>
                    </div>

                    <div className="user-form-group">
                      <label>Nama Lengkap</label>
                      <input type="text" value={form.name} readOnly />
                    </div>

                    <div className="user-form-row">
                      <div className="user-form-group">
                        <label>NIK</label>
                        <input type="text" value={form.nik} readOnly />
                      </div>

                      <div className="user-form-group">
                        <label>Email</label>
                        <input type="email" value={form.email} readOnly />
                      </div>
                    </div>
                  </div>
                )}

                <div className="user-form-group">
                  <label>
                    Role Pengguna <span>*</span>
                  </label>
                  <select
                    name="role_id"
                    value={form.role_id}
                    onChange={handleFormChange}
                    required
                  >
                    <option value="">Pilih role pengguna</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>

                {isRequester && (
                  <div className="user-form-group">
                    <label>
                      Akses Kategori <span>*</span>
                    </label>
                    <p className="user-category-description">
                      Pilih kategori yang dapat dikelola oleh REQUESTER.
                    </p>

                    <div className="user-category-options">
                      {["SCM", "BR"].map((category) => (
                        <label className="user-category-option" key={category}>
                          <input
                            type="checkbox"
                            checked={form.categories.includes(category)}
                            onChange={() => handleCategoryChange(category)}
                          />
                          <span>
                            <strong>{category}</strong>
                            <small>
                              {category === "SCM"
                                ? "Supply Chain Management"
                                : "Business Retail"}
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="user-form-row">
                  <div className="user-form-group">
                    <label>
                      Tanggal Mulai Akses <span>*</span>
                    </label>
                    <input
                      type="date"
                      name="start_date"
                      value={form.start_date}
                      onChange={handleFormChange}
                      required
                    />
                  </div>

                  <div className="user-form-group">
                    <label>Tanggal Akhir Akses</label>
                    <input
                      type="date"
                      name="end_date"
                      value={form.end_date}
                      min={form.start_date}
                      onChange={handleFormChange}
                    />
                    <small>Kosongkan jika tidak ada batas waktu akses.</small>
                  </div>
                </div>

                <div className="user-form-info">
                  <span>ⓘ</span>
                  Password tidak perlu diisi. Autentikasi pengguna menggunakan
                  HRIS.
                </div>
              </div>

              <div className="user-modal-footer">
                <button
                  type="button"
                  className="user-modal-cancel"
                  onClick={closeAddModal}
                  disabled={saving}
                >
                  Batal
                </button>

                <button
                  type="submit"
                  className="user-modal-save"
                  disabled={saving}
                >
                  {saving ? "Menyimpan..." : "Simpan Pengguna"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================== */}
      {/* MODAL EDIT PENGGUNA */}
      {/* ====================================== */}

      {showEditModal && (
        <div className="user-modal-overlay" onClick={closeEditModal}>
          <div className="user-modal" onClick={(e) => e.stopPropagation()}>
            <div className="user-modal-header">
              <div>
                <h3>Edit Pengguna</h3>
                <p>Perbarui role dan periode akses pengguna.</p>
              </div>

              <button
                type="button"
                className="user-modal-close"
                onClick={closeEditModal}
                disabled={editSaving}
              >
                ×
              </button>
            </div>

            {editingUser ? (
              <form onSubmit={handleEditUser}>
                <div className="user-modal-body">
                  {editFormError && (
                    <div className="user-form-error">
                      {editFormError.split("\n").map((message, index) => (
                        <div key={index}>{message}</div>
                      ))}
                    </div>
                  )}

                  <div className="user-form-group">
                    <label>Nama Lengkap</label>
                    <input
                      type="text"
                      value={editingUser.name || ""}
                      disabled
                    />
                  </div>

                  <div className="user-form-row">
                    <div className="user-form-group">
                      <label>NIK</label>
                      <input
                        type="text"
                        value={editingUser.nik || ""}
                        disabled
                      />
                    </div>

                    <div className="user-form-group">
                      <label>Email</label>
                      <input
                        type="email"
                        value={editingUser.email || ""}
                        disabled
                      />
                    </div>
                  </div>

                  <div className="user-form-group">
                    <label>
                      Role Pengguna <span>*</span>
                    </label>
                    <select
                      name="role_id"
                      value={editForm.role_id}
                      onChange={handleEditFormChange}
                      required
                    >
                      <option value="">Pilih role pengguna</option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isEditRequester && (
                    <div className="user-form-group">
                      <label>
                        Akses Kategori <span>*</span>
                      </label>
                      <p className="user-category-description">
                        Pilih kategori yang dapat dikelola oleh REQUESTER.
                      </p>

                      <div className="user-category-options">
                        {["SCM", "BR"].map((category) => (
                          <label
                            className="user-category-option"
                            key={category}
                          >
                            <input
                              type="checkbox"
                              checked={editForm.categories.includes(category)}
                              onChange={() =>
                                handleEditCategoryChange(category)
                              }
                            />
                            <span>
                              <strong>{category}</strong>
                              <small>
                                {category === "SCM"
                                  ? "Supply Chain Management"
                                  : "Business Retail"}
                              </small>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="user-form-row">
                    <div className="user-form-group">
                      <label>
                        Tanggal Mulai Akses <span>*</span>
                      </label>
                      <input
                        type="date"
                        name="start_date"
                        value={editForm.start_date}
                        onChange={handleEditFormChange}
                        required
                      />
                    </div>

                    <div className="user-form-group">
                      <label>Tanggal Akhir Akses</label>
                      <input
                        type="date"
                        name="end_date"
                        value={editForm.end_date}
                        min={editForm.start_date}
                        onChange={handleEditFormChange}
                      />
                      <small>Kosongkan jika tidak ada batas waktu akses.</small>
                    </div>
                  </div>

                  <div className="user-form-info">
                    <span>ⓘ</span>
                    Nama, NIK, dan email tidak dapat diubah.
                  </div>
                </div>

                <div className="user-modal-footer">
                  <button
                    type="button"
                    className="user-modal-cancel"
                    onClick={closeEditModal}
                    disabled={editSaving}
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    className="user-modal-save"
                    disabled={editSaving}
                  >
                    {editSaving ? "Menyimpan..." : "Simpan Perubahan"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="user-modal-body">
                {editFormError ? (
                  <div className="user-form-error">{editFormError}</div>
                ) : (
                  <div className="user-state">Memuat data pengguna...</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================== */}
      {/* MODAL DETAIL PENGGUNA */}
      {/* ====================================== */}

      {showDetailModal && (
        <div className="user-modal-overlay" onClick={closeDetailModal}>
          <div className="user-modal" onClick={(e) => e.stopPropagation()}>
            <div className="user-modal-header">
              <div>
                <h3>Detail Pengguna</h3>
                <p>Informasi lengkap akun dan hak akses pengguna.</p>
              </div>

              <button
                type="button"
                className="user-modal-close"
                onClick={closeDetailModal}
              >
                ×
              </button>
            </div>

            <div className="user-modal-body">
              {detailLoading ? (
                <div className="user-state">Memuat detail pengguna...</div>
              ) : detailError ? (
                <div className="user-form-error">{detailError}</div>
              ) : detailUser ? (
                <>
                  <div className="user-detail-profile">
                    <div className="user-avatar">
                      {(detailUser.name || "U").charAt(0).toUpperCase()}
                    </div>

                    <div>
                      <h4>{detailUser.name || "-"}</h4>
                      <span>{getRoleName(detailUser)}</span>
                    </div>
                  </div>

                  <div className="user-detail-section">
                    <h4>Informasi Pengguna</h4>

                    <div className="user-detail-grid">
                      <div>
                        <label>Nama Lengkap</label>
                        <p>{detailUser.name || "-"}</p>
                      </div>

                      <div>
                        <label>NIK</label>
                        <p>{detailUser.nik || "-"}</p>
                      </div>

                      <div>
                        <label>Email</label>
                        <p>{detailUser.email || "-"}</p>
                      </div>

                      <div>
                        <label>Role</label>
                        <p>{getRoleName(detailUser)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="user-detail-section">
                    <h4>Hak Akses</h4>

                    <div className="user-detail-grid">
                      <div>
                        <label>Kategori Akses</label>
                        <p>
                          {getRoleName(detailUser).trim().toUpperCase() ===
                          "REQUESTER"
                            ? (detailUser.requester_category_access || [])
                                .map((item) => item.category_type)
                                .join(", ") || "-"
                            : "Tidak berlaku"}
                        </p>
                      </div>

                      <div>
                        <label>Status Akses</label>
                        <p>
                          <span
                            className={`user-status-badge ${
                              getAccessStatus(detailUser) === "Aktif"
                                ? "status-active"
                                : getAccessStatus(detailUser) === "Belum Aktif"
                                  ? "status-pending"
                                  : "status-expired"
                            }`}
                          >
                            <span className="status-dot"></span>
                            {getAccessStatus(detailUser)}
                          </span>
                        </p>
                      </div>

                      <div>
                        <label>Tanggal Mulai Akses</label>
                        <p>{formatDate(detailUser.start_date)}</p>
                      </div>

                      <div>
                        <label>Tanggal Akhir Akses</label>
                        <p>{formatDate(detailUser.end_date)}</p>
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="user-modal-footer">
              <button
                type="button"
                className="user-modal-cancel"
                onClick={closeDetailModal}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {AlertModalComponent}
    </div>
  );
}

export default ManageUser;
