import { useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import "./AddVendor.css";
import { API_BASE_URL, getAuthHeaders } from "../../api/config";

function AddVendor() {
  const navigate = useNavigate();
  const location = useLocation();

  // Mencegah pengiriman form lebih dari satu kali
  const isSubmittingRef = useRef(false);

  const requestId = new URLSearchParams(location.search).get("request_id");
  const isEditDraft = Boolean(requestId);

  // ==========================================
  // DATA MASTER
  // ==========================================

  const [categoryList, setCategoryList] = useState([]);
  const [paymentTermList, setPaymentTermList] = useState([]);

  const [selectedVendorSubcategories, setSelectedVendorSubcategories] =
    useState([]);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedSubcategories, setSelectedSubcategories] = useState([]);
  const [categoryOther, setCategoryOther] = useState("");
  const [approvalLayers, setApprovalLayers] = useState([]);

  const subcategoryOptions = ["Material", "Jasa"];

  const [hiddenDocumentIds, setHiddenDocumentIds] = useState([]);
  const [existingDocuments, setExistingDocuments] = useState([]);
  const [existingBankDocuments, setExistingBankDocuments] = useState({});

  // ==========================================
  // FORM DATA
  // ==========================================

  const [formData, setFormData] = useState({
    namaPerusahaan: "",
    searchTerm: "",
    address: "",
    city: "",
    postalCode: "",
    country: "Indonesia",

    phone: "",
    mobilePhone: "",
    fax: "",
    picVendor: "",
    email: "",

    npwp: "",
    businessType: "",
    dueDatePayment: "",
    paymentTermOther: "",
    orderCurrency: "",
    orderCurrencyOther: "",

    bankAccounts: [
      {
        bank_name: "",
        account_number: "",
        account_name: "",
        swift_code: "",
        documents: [],
      },
    ],

    strukturOrganisasiFiles: [],
    aktaPendirianFiles: [],
    aktaPerubahanFiles: [],
    companyProfileFiles: [],
    npwpSppkpFiles: [],
    nibFiles: [],
    identitasPengurusFiles: [],
    laporanKeuanganFiles: [],
    dokumentasiLokasiFiles: [],
    bpjsKetenagakerjaanFiles: [],
    perizinanPekerjaanFiles: [],
    sertifikasiKompetensiFiles: [],
    dokumenPendukungFiles: [],
  });

  // State Error Validasi Frontend
  const [fieldErrors, setFieldErrors] = useState({});

  // ==========================================
  // MODAL ALERT
  // ==========================================

  const [modal, setModal] = useState({
    open: false,
    type: "info",
    title: "",
    message: "",
    confirmText: "OK",
    cancelText: "Kembali",
    onConfirm: null,
    showCancel: false,
    loading: false,
  });

  useEffect(() => {
    if (!requestId) return;

    const fetchDraft = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/vendor-requests/${requestId}`,
          {
            method: "GET",
            headers: getAuthHeaders(),
          },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Gagal mengambil data Draft.");
        }

        const requestData = result.data;

        setCancelApproveInfo(requestData.cancel_approve_info || null);
        setRejectionInfo(requestData.rejection_info || null);

        if (!requestData) {
          throw new Error("Data pengajuan tidak ditemukan.");
        }

        // Ambil detail terbaru dari backend.
        const latestDetail =
          requestData.details?.[requestData.details.length - 1];

        const vendorData = requestData.new_data || latestDetail?.new_data || {};

        if (!Object.keys(vendorData).length) {
          throw new Error("Data form Draft tidak ditemukan.");
        }

        // Ambil data rekening bank yang memiliki ID dan dokumen tersimpan.
        const savedBankAccounts =
          requestData.bankAccounts || requestData.bank_accounts || [];

        // Isi data perusahaan dan rekening bank.
        setFormData((prev) => ({
          ...prev,

          namaPerusahaan: vendorData.nama_perusahaan || "",
          searchTerm: vendorData.search_term || "",
          address: vendorData.address || "",
          city: vendorData.city || "",
          postalCode: vendorData.postal_code || "",
          country: vendorData.country || "Indonesia",

          phone: vendorData.phone || "",
          mobilePhone: vendorData.mobile_phone || "",
          fax: vendorData.fax || "",
          picVendor: vendorData.pic_vendor || "",
          email: vendorData.email || "",

          npwp: vendorData.npwp || "",
          businessType: vendorData.business_type || "",

          dueDatePayment: vendorData.payment_term_id
            ? String(vendorData.payment_term_id)
            : "",

          paymentTermOther: vendorData.payment_term_other || "",
          orderCurrency: vendorData.order_currency || "",
          orderCurrencyOther: vendorData.order_currency_other || "",

          bankAccounts:
            Array.isArray(vendorData.bank_accounts) &&
            vendorData.bank_accounts.length > 0
              ? vendorData.bank_accounts.map((bank) => {
                  // Cocokkan rekening berdasarkan informasi rekening.
                  const matchingBank = savedBankAccounts
                    .filter(
                      (savedBank) =>
                        String(savedBank.bank_name || "")
                          .trim()
                          .toLowerCase() ===
                          String(bank.bank_name || "")
                            .trim()
                            .toLowerCase() &&
                        String(savedBank.account_number || "").trim() ===
                          String(bank.account_number || "").trim() &&
                        String(savedBank.account_name || "")
                          .trim()
                          .toLowerCase() ===
                          String(bank.account_name || "")
                            .trim()
                            .toLowerCase(),
                    )
                    .sort((a, b) => {
                      // Utamakan rekening yang memiliki dokumen.
                      const documentsA = Array.isArray(a.documents)
                        ? a.documents.length
                        : 0;

                      const documentsB = Array.isArray(b.documents)
                        ? b.documents.length
                        : 0;

                      if (documentsB !== documentsA) {
                        return documentsB - documentsA;
                      }

                      return Number(b.id || 0) - Number(a.id || 0);
                    })[0];

                  return {
                    id: matchingBank?.id || bank.id || null,
                    bank_name: bank.bank_name || "",
                    account_number: bank.account_number || "",
                    account_name: bank.account_name || "",
                    swift_code: bank.swift_code || "",
                    documents: [],
                  };
                })
              : [
                  {
                    bank_name: "",
                    account_number: "",
                    account_name: "",
                    swift_code: "",
                    documents: [],
                  },
                ],
        }));

        // Kelompokkan subkategori berdasarkan kategori.
        const groupedSubcategories = {};

        (vendorData.vendor_subcategories || []).forEach((item) => {
          const categoryId = String(item.category_id || "");

          if (!categoryId) return;

          if (!groupedSubcategories[categoryId]) {
            groupedSubcategories[categoryId] = {
              category_id: Number(categoryId),
              category_other: item.category_other || "",
              subcategories: [],
            };
          }

          const subcategories = Array.isArray(item.subcategories)
            ? item.subcategories
            : item.subcategory
              ? [item.subcategory]
              : [];

          subcategories.forEach((subcategory) => {
            if (
              subcategory &&
              !groupedSubcategories[categoryId].subcategories.includes(
                subcategory,
              )
            ) {
              groupedSubcategories[categoryId].subcategories.push(subcategory);
            }
          });
        });

        setSelectedVendorSubcategories(Object.values(groupedSubcategories));

        // Dokumen umum yang sudah tersimpan.
        setExistingDocuments(
          Array.isArray(requestData.documents) ? requestData.documents : [],
        );

        // Dokumen rekening bank yang sudah tersimpan.
        const bankDocuments = {};

        savedBankAccounts.forEach((bank) => {
          bankDocuments[bank.id] = Array.isArray(bank.documents)
            ? bank.documents
            : [];
        });

        setExistingBankDocuments(bankDocuments);

        console.log("DRAFT BERHASIL DIMUAT:", requestData);
        console.log("DOKUMEN PERUSAHAAN:", requestData.documents);
        console.log(
          "DOKUMEN REKENING:",
          requestData.bankAccounts || requestData.bank_accounts,
        );
        console.log("DATA FORM DRAFT:", vendorData);
      } catch (error) {
        console.error("Gagal memuat Draft:", error);
        alert(error.message || "Gagal memuat data Draft.");
      }
    };

    fetchDraft();
  }, [requestId]);

  const [cancelApproveInfo, setCancelApproveInfo] = useState(null);
  const [rejectionInfo, setRejectionInfo] = useState(null);

  // ==========================================
  // AMBIL DATA KATEGORI
  // ==========================================

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/vendor-categories`, {
          headers: getAuthHeaders(false),
        });

        const data = await response.json();

        console.log("STATUS KATEGORI:", response.status);
        console.log("RESPONSE KATEGORI:", data);

        if (!response.ok) {
          throw new Error("Gagal mengambil kategori");
        }

        const list = Array.isArray(data)
          ? data
          : Array.isArray(data.data)
            ? data.data
            : [];

        console.log("CATEGORY LIST:", list);

        setCategoryList(list);
      } catch (error) {
        console.error("Gagal mengambil kategori:", error);
        setCategoryList([]);
      }
    };

    fetchCategories();
  }, []);

  // ==========================================
  // AMBIL DATA PAYMENT TERM
  // ==========================================

  useEffect(() => {
    const fetchPaymentTerms = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/payment-terms`, {
          headers: getAuthHeaders(false),
        });

        if (!response.ok) {
          throw new Error("Gagal mengambil payment terms");
        }

        const data = await response.json();
        setPaymentTermList(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Gagal mengambil payment terms:", error);
        setPaymentTermList([]);
      }
    };

    fetchPaymentTerms();
  }, []);

  // ==========================================
  // INPUT BIASA
  // ==========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  // ==========================================
  // KATEGORI DAN SUBKATEGORI
  // ==========================================

  const selectedCategory = categoryList.find(
    (item) => String(item.id) === String(selectedCategoryId),
  );

  const categoryDesc =
    selectedCategory?.category_desc || selectedCategory?.name || "";

  const isCategoryOther =
    categoryDesc.trim().toLowerCase().includes("other") ||
    selectedCategory?.cat_code === "VMS_012" ||
    selectedCategory?.cat_code === "VMS_015";

  const handleCategoryChange = (value) => {
    setSelectedCategoryId(value);
    setSelectedSubcategories([]);
    setCategoryOther("");
  };

  useEffect(() => {
    if (!selectedCategory) {
      setApprovalLayers([]);
      return;
    }

    const catCode =
      selectedCategory.cat_code ||
      selectedCategory.code ||
      selectedCategory.category_desc ||
      "";

    if (!catCode) return;

    fetch(`${API_BASE_URL}/vendor-categories/${catCode}/approval-layer`, {
      headers: getAuthHeaders(false),
    })
      .then((res) => res.json())
      .then((data) => {
        setApprovalLayers(data.approval_layers || []);
      })
      .catch((err) => {
        console.error("Gagal load approval layer:", err);
      });
  }, [selectedCategory]);

  const handleSubcategoryChange = (subcategory) => {
    setSelectedSubcategories((prev) =>
      prev.includes(subcategory)
        ? prev.filter((item) => item !== subcategory)
        : [...prev, subcategory],
    );
  };

  const addVendorSubcategory = () => {
    if (!selectedCategoryId) {
      alert("Pilih kategori utama terlebih dahulu.");
      return;
    }

    if (selectedSubcategories.length === 0) {
      alert("Pilih minimal satu subkategori.");
      return;
    }

    if (isCategoryOther && !categoryOther.trim()) {
      alert("Nama kategori Other wajib diisi.");
      return;
    }

    const alreadyExists = selectedVendorSubcategories.some(
      (item) => String(item.category_id) === String(selectedCategoryId),
    );

    if (alreadyExists) {
      alert(
        "Kategori tersebut sudah ditambahkan. Hapus kategori tersebut terlebih dahulu jika ingin mengubah subkategori.",
      );
      return;
    }

    setSelectedVendorSubcategories((prev) => [
      ...prev,
      {
        category_id: Number(selectedCategoryId),
        category_other: isCategoryOther ? categoryOther.trim() : null,
        subcategories: [...selectedSubcategories],
      },
    ]);

    if (fieldErrors.vendorSubcategories) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.vendorSubcategories;
        return next;
      });
    }

    closeCategoryModal();
  };

  const removeVendorSubcategory = (index) => {
    setSelectedVendorSubcategories((prev) =>
      prev.filter((_, i) => i !== index),
    );
  };

  const getCategoryName = (item) => {
    const category = categoryList.find(
      (cat) => String(cat.id) === String(item.category_id),
    );

    if (!category) return "-";

    const desc =
      category.category_desc || category.name || category.cat_code || "";

    if (desc.trim().toLowerCase().includes("other")) {
      return `Other - ${item.category_other || "-"}`;
    }

    return desc;
  };

  const closeCategoryModal = () => {
    setCategoryModalOpen(false);
    setSelectedCategoryId("");
    setSelectedSubcategories([]);
    setCategoryOther("");
  };

  // ==========================================
  // INPUT REKENING BANK
  // ==========================================

  const handleBankChange = (index, field, value) => {
    setFormData((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((bank, i) =>
        i === index ? { ...bank, [field]: value } : bank,
      ),
    }));

    const key = `bankAccounts.${index}.${field}`;
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const addBankAccount = () => {
    setFormData((prev) => ({
      ...prev,
      bankAccounts: [
        ...prev.bankAccounts,
        {
          bank_name: "",
          account_number: "",
          account_name: "",
          swift_code: "",
          documents: [],
        },
      ],
    }));
  };

  const removeBankAccount = (index) => {
    setFormData((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.filter((_, i) => i !== index),
    }));
  };

  // ==========================================
  // VALIDASI FILE
  // ==========================================

  const validateFiles = (files) => {
    const allowedExtensions = ["pdf", "jpg", "jpeg", "png"];
    const maxSize = 10 * 1024 * 1024;

    for (const file of files) {
      const extension = file.name.split(".").pop().toLowerCase();

      if (!allowedExtensions.includes(extension)) {
        alert(`Format file ${file.name} tidak didukung.`);
        return false;
      }

      if (file.size > maxSize) {
        alert(`Ukuran file ${file.name} melebihi 10 MB.`);
        return false;
      }
    }

    return true;
  };

  // ==========================================
  // INPUT DOKUMEN UMUM
  // ==========================================

  const handleGeneralFilesChange = (e, field) => {
    const files = Array.from(e.target.files || []);

    if (!files.length) return;

    if (!validateFiles(files)) {
      e.target.value = "";
      return;
    }

    // Simpan file ke formData
    setFormData((prev) => ({
      ...prev,
      [field]: [...(prev[field] || []), ...files],
    }));

    // Hapus error dokumen yang sudah diunggah
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });

    e.target.value = "";
  };

  // ==========================================
  // INPUT DOKUMEN REKENING
  // ==========================================

  const handleBankDocumentsChange = (e, bankIndex) => {
    const files = Array.from(e.target.files || []);

    if (!files.length) return;

    if (!validateFiles(files)) {
      e.target.value = "";
      return;
    }

    setFormData((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((bank, i) =>
        i === bankIndex
          ? {
              ...bank,
              documents: [...bank.documents, ...files],
            }
          : bank,
      ),
    }));

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[`bankAccounts.${bankIndex}.documents`];
      return next;
    });

    e.target.value = "";
  };

  // ==========================================
  // HAPUS DOKUMEN
  // ==========================================

  const removeGeneralFile = (field, fileIndex) => {
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== fileIndex),
    }));
  };

  const removeBankDocument = (bankIndex, fileIndex) => {
    setFormData((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((bank, i) =>
        i === bankIndex
          ? {
              ...bank,
              documents: bank.documents.filter((_, j) => j !== fileIndex),
            }
          : bank,
      ),
    }));
  };

  // ==========================================
  // CEK PAYMENT TERM OTHER
  // ==========================================

  const isPaymentTermOther = paymentTermList.some(
    (payment) =>
      String(payment.id) === String(formData.dueDatePayment) &&
      payment.name?.toLowerCase() === "other",
  );

  // ==========================================
  // MODAL ALERT
  // ==========================================

  const closeModal = () => {
    if (modal.loading) return;

    const wasSuccess = modal.type === "success";

    setModal((prev) => ({
      ...prev,
      open: false,
    }));

    if (wasSuccess) {
      navigate("/vendors/add");
    }
  };

  const openConfirmModal = ({
    type = "info",
    title,
    message,
    confirmText = "Ya, Lanjutkan",
    cancelText = "Kembali",
    onConfirm,
  }) => {
    setModal({
      open: true,
      type,
      title,
      message,
      confirmText,
      cancelText,
      onConfirm,
      showCancel: true,
      loading: false,
    });
  };

  const openAlertModal = ({
    type = "success",
    title,
    message,
    confirmText = "Mengerti",
    onConfirm = null,
  }) => {
    setModal({
      open: true,
      type,
      title,
      message,
      confirmText,
      cancelText: "",
      onConfirm,
      showCancel: false,
      loading: false,
    });
  };

  const handleModalConfirm = async () => {
    if (modal.loading) return;

    const callback = modal.onConfirm;

    if (callback) {
      await callback();
    } else {
      closeModal();
    }
  };

  // ==========================================
  // VALIDASI FORM DI FRONTEND
  // ==========================================

  const validateForm = (action = "submit") => {
    const errors = {};

    const isValidEmail = (email) => {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    };

    // Validasi untuk Draft
    if (action === "draft") {
      if (!formData.namaPerusahaan || !formData.namaPerusahaan.trim()) {
        errors.namaPerusahaan =
          "Nama Perusahaan wajib diisi untuk menyimpan draft.";
      }
      if (
        formData.email &&
        formData.email.trim() &&
        !isValidEmail(formData.email.trim())
      ) {
        errors.email = "Format email PIC Vendor tidak valid.";
      }
      return errors;
    }

    // Validasi untuk Submit (Simpan & Kirim)
    if (!formData.namaPerusahaan || !formData.namaPerusahaan.trim()) {
      errors.namaPerusahaan = "Nama Perusahaan wajib diisi.";
    }

    if (!formData.city || !formData.city.trim()) {
      errors.city = "Kota wajib diisi.";
    }

    if (!formData.postalCode || !formData.postalCode.trim()) {
      errors.postalCode = "Kode Pos wajib diisi.";
    }

    if (!formData.country || !formData.country.trim()) {
      errors.country = "Negara wajib diisi.";
    }

    if (!formData.phone || !formData.phone.trim()) {
      errors.phone = "Nomor Telepon wajib diisi.";
    }

    if (!formData.mobilePhone || !formData.mobilePhone.trim()) {
      errors.mobilePhone = "Nomor Handphone wajib diisi.";
    }

    if (!formData.picVendor || !formData.picVendor.trim()) {
      errors.picVendor = "Nama PIC Vendor / Contact Person wajib diisi.";
    }

    if (!formData.email || !formData.email.trim()) {
      errors.email = "Email PIC Vendor wajib diisi.";
    } else if (!isValidEmail(formData.email.trim())) {
      errors.email = "Format email PIC Vendor tidak valid.";
    }

    if (!formData.address || !formData.address.trim()) {
      errors.address = "Street Address (Alamat Perusahaan) wajib diisi.";
    }

    if (!formData.npwp || !formData.npwp.trim()) {
      errors.npwp = "Nomor NPWP wajib diisi.";
    }

    if (selectedVendorSubcategories.length === 0) {
      errors.vendorSubcategories =
        "Pilih minimal satu Kategori dan Subkategori Vendor.";
    }

    if (!formData.dueDatePayment) {
      errors.dueDatePayment = "Pilih Due Date Payment.";
    } else if (
      isPaymentTermOther &&
      (!formData.paymentTermOther || !formData.paymentTermOther.trim())
    ) {
      errors.paymentTermOther =
        "Keterangan Due Date Payment Other wajib diisi.";
    }

    if (!formData.orderCurrency) {
      errors.orderCurrency = "Pilih Order Currency.";
    } else if (
      formData.orderCurrency === "OTHER" &&
      (!formData.orderCurrencyOther || !formData.orderCurrencyOther.trim())
    ) {
      errors.orderCurrencyOther =
        "Keterangan Order Currency Other wajib diisi.";
    }

    if (!formData.bankAccounts || formData.bankAccounts.length === 0) {
      errors.bankAccounts = "Minimal satu data Rekening Bank wajib diisi.";
    } else {
      formData.bankAccounts.forEach((bank, index) => {
        if (!bank.bank_name || !bank.bank_name.trim()) {
          errors[`bankAccounts.${index}.bank_name`] =
            `Nama Bank ke-${index + 1} wajib diisi.`;
        }

        if (!bank.account_number || !bank.account_number.trim()) {
          errors[`bankAccounts.${index}.account_number`] =
            `Nomor Rekening ke-${index + 1} wajib diisi.`;
        }

        if (!bank.account_name || !bank.account_name.trim()) {
          errors[`bankAccounts.${index}.account_name`] =
            `Nama Pemilik Rekening ke-${index + 1} wajib diisi.`;
        }

        // Dokumen rekening baru yang diunggah
        const newDocuments = bank.documents || [];

        // Dokumen rekening lama yang masih tersimpan dan belum dihapus
        const savedDocuments = bank.id
          ? existingBankDocuments[bank.id] || []
          : [];

        const visibleSavedDocuments = savedDocuments.filter(
          (document) =>
            !hiddenDocumentIds.some((id) => String(id) === String(document.id)),
        );

        // Minimal harus ada satu dokumen baru atau dokumen lama yang masih tersedia
        if (newDocuments.length === 0 && visibleSavedDocuments.length === 0) {
          errors[`bankAccounts.${index}.documents`] =
            `Dokumen Rekening Bank ke-${index + 1} wajib diunggah.`;
        }
      });
    }

    // ==========================================
    // VALIDASI DOKUMEN WAJIB
    // ==========================================

    const documents = [
      {
        label: "Struktur Organisasi Perusahaan",
        field: "strukturOrganisasiFiles",
        required: true,
      },
      {
        label: "Akta Pendirian dan SK Kemenkumham",
        field: "aktaPendirianFiles",
        required: true,
      },
      {
        label: "Akta Perubahan Terakhir dan SK Kemenkumham",
        field: "aktaPerubahanFiles",
        required: false,
      },
      {
        label: "Company Profile",
        field: "companyProfileFiles",
        required: true,
      },
      {
        label: "NPWP & SPPKP / SPNon-PKP",
        field: "npwpSppkpFiles",
        required: true,
      },
      {
        label: "NIB",
        field: "nibFiles",
        required: true,
      },
      {
        label: "Identitas Pengurus",
        field: "identitasPengurusFiles",
        required: true,
      },
      {
        label: "Laporan Keuangan",
        field: "laporanKeuanganFiles",
        required: false,
      },
      {
        label: "Dokumentasi Lokasi Usaha",
        field: "dokumentasiLokasiFiles",
        required: false,
      },
      {
        label: "BPJS Ketenagakerjaan",
        field: "bpjsKetenagakerjaanFiles",
        required: false,
      },
      {
        label: "Dokumen Perizinan Lingkup Pekerjaan",
        field: "perizinanPekerjaanFiles",
        required: false,
      },
      {
        label: "Sertifikasi Kompetensi Keahlian",
        field: "sertifikasiKompetensiFiles",
        required: false,
      },
      {
        label: "Dokumen Pendukung Lainnya",
        field: "dokumenPendukungFiles",
        required: false,
      },
    ];

    documents
      .filter((document) => document.required)
      .forEach((document) => {
        const uploadedFiles = formData[document.field] || [];

        const documentType = documentTypeMapping[document.field];

        const savedFiles = existingDocuments.filter(
          (savedDocument) =>
            savedDocument.document_type === documentType &&
            savedDocument.bank_account_id == null &&
            !hiddenDocumentIds.some(
              (id) => String(id) === String(savedDocument.id),
            ),
        );

        if (uploadedFiles.length === 0 && savedFiles.length === 0) {
          errors[document.field] = `Dokumen ${document.label} wajib diunggah.`;
        }
      });

    return errors;
  };

  const focusFirstError = (errors) => {
    const firstKey = Object.keys(errors)[0];

    if (!firstKey) return;

    // Cari bagian khusus seperti kategori, rekening, dan dokumen.
    const errorElements = document.querySelectorAll("[data-error-field]");

    const targetContainer = Array.from(errorElements).find(
      (element) => element.dataset.errorField === firstKey,
    );

    if (targetContainer) {
      targetContainer.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      // Untuk dokumen umum, fokuskan tombol Upload,
      // bukan input file yang disembunyikan.
      const focusable =
        targetContainer.querySelector(".add-vendor-upload-button") ||
        targetContainer.querySelector(
          'input:not([type="hidden"]), textarea, select, button, [tabindex="0"]',
        );

      if (focusable) {
        focusable.focus({ preventScroll: true });
      }

      return;
    }

    // Untuk input biasa, cari berdasarkan atribut name.
    const targetInput = Array.from(document.querySelectorAll("[name]")).find(
      (element) => element.getAttribute("name") === firstKey,
    );

    if (targetInput) {
      targetInput.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      targetInput.focus({ preventScroll: true });
    }
  };

  const handleDraftClick = () => {
    const errors = validateForm("draft");
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      openAlertModal({
        type: "error",
        title: "Nama Perusahaan Diperlukan",
        message:
          errors.namaPerusahaan ||
          errors.email ||
          "Mohon isi Nama Perusahaan terlebih dahulu untuk menyimpan sebagai draft.",
        confirmText: "Lengkapi Draft",
      });

      const el = document.querySelector('[name="namaPerusahaan"]');
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus();
      }
      return;
    }

    openConfirmModal({
      type: "draft",
      title: "Simpan sebagai Draft?",
      message:
        "Data vendor akan disimpan sebagai draft agar bisa dilanjutkan nanti. Pastikan informasi yang diperlukan sudah diisi.",
      confirmText: "Ya, Simpan Draft",
      onConfirm: async () => {
        setModal((prev) => ({
          ...prev,
          loading: true,
        }));

        await handleSubmit("draft");
      },
    });
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();

    const errors = validateForm("submit");
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);

      const errorList = Object.values(errors);
      const previewErrors = errorList.slice(0, 5);
      const remaining = errorList.length - previewErrors.length;

      openAlertModal({
        type: "error",
        title: "Data Belum Lengkap",
        message: `Terdapat ${errorList.length} kolom yang wajib dilengkapi sebelum mengirim vendor:\n\n${previewErrors.map((err) => `• ${err}`).join("\n")}${remaining > 0 ? `\n• ...dan ${remaining} kolom lainnya.` : ""}`,
        confirmText: "Periksa Form",

        // Setelah tombol Periksa Form diklik
        onConfirm: () => {
          setModal((prev) => ({
            ...prev,
            open: false,
          }));

          requestAnimationFrame(() => {
            focusFirstError(errors);
          });
        },
      });

      return;
    }

    openConfirmModal({
      type: "send",
      title: "Kirim Data Vendor?",
      message:
        "Pastikan seluruh informasi dan dokumen vendor sudah benar. Setelah dikirim, data akan masuk ke proses approval Kadiv Requester.",
      confirmText: "Ya, Kirim Vendor",
      onConfirm: async () => {
        setModal((prev) => ({
          ...prev,
          loading: true,
        }));

        await handleSubmit("submit");
      },
    });
  };

  // ==========================================
  // MAPPING DOKUMEN UMUM
  // ==========================================

  const generalDocumentFields = [
    ["strukturOrganisasiFiles", "struktur_organisasi_files"],
    ["aktaPendirianFiles", "akta_pendirian_files"],
    ["aktaPerubahanFiles", "akta_perubahan_files"],
    ["companyProfileFiles", "company_profile_files"],
    ["npwpSppkpFiles", "npwp_sppkp_files"],
    ["nibFiles", "nib_files"],
    ["identitasPengurusFiles", "identitas_pengurus_files"],
    ["laporanKeuanganFiles", "laporan_keuangan_files"],
    ["dokumentasiLokasiFiles", "dokumentasi_lokasi_files"],
    ["bpjsKetenagakerjaanFiles", "bpjs_ketenagakerjaan_files"],
    ["perizinanPekerjaanFiles", "perizinan_pekerjaan_files"],
    ["sertifikasiKompetensiFiles", "sertifikasi_kompetensi_files"],
    ["dokumenPendukungFiles", "dokumen_pendukung_files"],
  ];

  // ==========================================
  // SUBMIT VENDOR
  // ==========================================

  const handleSubmit = async (action = "submit") => {
    // Cegah request terkirim lebih dari satu kali.
    if (isSubmittingRef.current) {
      console.warn("Submit sedang diproses. Request kedua dibatalkan.");
      return;
    }

    isSubmittingRef.current = true;

    const data = new FormData();

    // ACTION
    data.append("action", action);

    // DATA PERUSAHAAN
    data.append("nama_perusahaan", formData.namaPerusahaan || "");
    data.append("search_term", formData.searchTerm || "");
    data.append("address", formData.address || "");
    data.append("city", formData.city || "");
    data.append("postal_code", formData.postalCode || "");
    data.append("country", formData.country || "");

    // CONTACT
    data.append("phone", formData.phone || "");
    data.append("mobile_phone", formData.mobilePhone || "");
    data.append("fax", formData.fax || "");
    data.append("pic_vendor", formData.picVendor || "");
    data.append("email", formData.email || "");

    // PROCUREMENT
    data.append("npwp", formData.npwp || "");
    data.append("business_type", formData.businessType || "");

    let subcategoryIndex = 0;

    selectedVendorSubcategories.forEach((item) => {
      item.subcategories.forEach((subcategory) => {
        data.append(
          `vendor_subcategories[${subcategoryIndex}][category_id]`,
          item.category_id,
        );

        data.append(
          `vendor_subcategories[${subcategoryIndex}][category_other]`,
          item.category_other || "",
        );

        data.append(
          `vendor_subcategories[${subcategoryIndex}][subcategory]`,
          subcategory,
        );

        subcategoryIndex++;
      });
    });

    // PAYMENT TERM
    if (formData.dueDatePayment) {
      data.append("payment_term_id", formData.dueDatePayment);
    }

    if (isPaymentTermOther && formData.paymentTermOther) {
      data.append("payment_term_other", formData.paymentTermOther);
    }

    // ORDER CURRENCY
    if (formData.orderCurrency) {
      data.append("order_currency", formData.orderCurrency);
    }

    if (formData.orderCurrency === "OTHER" && formData.orderCurrencyOther) {
      data.append("order_currency_other", formData.orderCurrencyOther);
    }

    // BANK ACCOUNTS
    formData.bankAccounts.forEach((bank, index) => {
      if (isEditDraft && bank.id) {
        data.append(`bank_accounts[${index}][id]`, String(bank.id));
      }

      data.append(`bank_accounts[${index}][bank_name]`, bank.bank_name || "");
      data.append(
        `bank_accounts[${index}][account_number]`,
        bank.account_number || "",
      );
      data.append(
        `bank_accounts[${index}][account_name]`,
        bank.account_name || "",
      );
      data.append(`bank_accounts[${index}][swift_code]`, bank.swift_code || "");

      bank.documents.forEach((file, fileIndex) => {
        data.append(`bank_accounts[${index}][documents][${fileIndex}]`, file);
      });
    });

    generalDocumentFields.forEach(([stateField, backendField]) => {
      const files = formData[stateField] || [];

      files.forEach((file, fileIndex) => {
        data.append(`${backendField}[${fileIndex}]`, file);
      });
    });

    // ==========================================
    // ID SEMUA DOKUMEN TERSIMPAN YANG DIHAPUS
    // TERMASUK DOKUMEN PERUSAHAAN DAN REKENING BANK
    // ==========================================

    const allSavedDocuments = [
      ...existingDocuments,
      ...Object.values(existingBankDocuments).flat(),
    ];

    const deletedDocumentIds = allSavedDocuments
      .filter((document) =>
        hiddenDocumentIds.some((id) => String(id) === String(document.id)),
      )
      .map((document) => String(document.id));

    // Kirim ID dokumen yang akan dihapus ke Laravel.
    [...new Set(deletedDocumentIds)].forEach((id) => {
      data.append("delete_document_ids[]", id);
    });

    // KIRIM KE BACKEND
    try {
      let url = `${API_BASE_URL}/vendors`;

      if (isEditDraft) {
        url = `${API_BASE_URL}/vendor-requests/${requestId}/draft`;

        // Laravel method spoofing untuk update multipart/form-data.
        data.append("_method", "PUT");
      }

      const response = await fetch(url, {
        method: "POST",
        headers: getAuthHeaders(false),
        body: data,
      });

      const result = await response.json();

      if (!response.ok) {
        console.error("Error menyimpan vendor:", result);

        if (result.errors) {
          const mapped = {};
          Object.entries(result.errors).forEach(([key, val]) => {
            const msg = Array.isArray(val) ? val[0] : val;
            if (key === "nama_perusahaan") mapped.namaPerusahaan = msg;
            else if (key === "pic_vendor") mapped.picVendor = msg;
            else if (key === "mobile_phone") mapped.mobilePhone = msg;
            else if (key === "postal_code") mapped.postalCode = msg;
            else if (key === "vendor_subcategories")
              mapped.vendorSubcategories = msg;
            else if (key.startsWith("bank_accounts.")) {
              const parts = key.split(".");
              mapped[`bankAccounts.${parts[1]}.${parts[2]}`] = msg;
            } else {
              mapped[key] = msg;
            }
          });
          setFieldErrors((prev) => ({ ...prev, ...mapped }));
        }

        const validationMessages = result.errors
          ? Object.values(result.errors)
              .flat()
              .map((msg) => `• ${msg}`)
              .join("\n")
          : "";

        setModal((prev) => ({ ...prev, loading: false }));

        openAlertModal({
          type: "error",
          title: "Gagal Menyimpan Vendor",
          message:
            validationMessages ||
            result.message ||
            "Terjadi kesalahan saat menyimpan data vendor.",
          confirmText: "Periksa Kembali",
        });

        return;
      }

      console.log("Vendor berhasil disimpan:", result);

      setModal((prev) => ({ ...prev, loading: false }));

      openAlertModal({
        type: "success",
        title:
          action === "draft"
            ? "Draft Berhasil Disimpan!"
            : "Vendor Berhasil Dikirim!",
        message:
          action === "draft"
            ? "Data vendor telah disimpan sebagai draft. Kamu dapat melanjutkan prosesnya nanti."
            : "Data vendor berhasil disimpan dan dikirim ke proses approval Kadiv Requester.",
        confirmText: "Selesai",
        onConfirm: () => {
          setModal((prev) => ({ ...prev, open: false }));
          navigate("/vendors/add");
        },
      });
    } catch (error) {
      console.error("Error mengirim vendor:", error);

      setModal((prev) => ({ ...prev, loading: false }));

      openAlertModal({
        type: "error",
        title: "Koneksi Bermasalah",
        message:
          "Koneksi ke server terputus. Status penyimpanan perlu diperiksa sebelum mencoba mengirim ulang.",
        confirmText: "Mengerti",
      });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  // ==========================================
  // HELPER DOKUMEN YANG SUDAH TERSIMPAN
  // ==========================================

  const getDocumentName = (document) => {
    return (
      document.original_name ||
      document.file_name ||
      document.filename ||
      document.document_name ||
      document.name ||
      "Dokumen tersimpan"
    );
  };

  const getDocumentUrl = (document) => {
    const filePath =
      document.url ||
      document.file_url ||
      document.path ||
      document.file_path ||
      document.document_path;

    if (!filePath) return "";

    if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
      return filePath;
    }

    if (filePath.startsWith("/")) {
      return `${window.location.origin}${filePath}`;
    }

    return `${window.location.origin}/storage/${filePath.replace(/^storage\//, "")}`;
  };

  // ==========================================
  // DAFTAR DOKUMEN UMUM
  // ==========================================

  const documents = [
    {
      label: "Struktur Organisasi Perusahaan",
      field: "strukturOrganisasiFiles",
      required: true,
    },
    {
      label: "Akta Pendirian dan SK Kemenkumham",
      field: "aktaPendirianFiles",
      required: true,
    },
    {
      label: "Akta Perubahan Terakhir dan SK Kemenkumham",
      field: "aktaPerubahanFiles",
      required: false,
    },
    {
      label: "Company Profile",
      field: "companyProfileFiles",
      required: true,
    },
    {
      label: "NPWP & SPPKP / SPNon-PKP",
      field: "npwpSppkpFiles",
      required: true,
    },
    {
      label: "NIB",
      field: "nibFiles",
      required: true,
    },
    {
      label: "Identitas Pengurus",
      field: "identitasPengurusFiles",
      required: true,
    },
    {
      label: "Laporan Keuangan",
      field: "laporanKeuanganFiles",
      required: false,
    },
    {
      label: "Dokumentasi Lokasi Usaha",
      field: "dokumentasiLokasiFiles",
      required: false,
    },
    {
      label: "BPJS Ketenagakerjaan",
      field: "bpjsKetenagakerjaanFiles",
      required: false,
    },
    {
      label: "Dokumen Perizinan Lingkup Pekerjaan",
      field: "perizinanPekerjaanFiles",
      required: false,
    },
    {
      label: "Sertifikasi Kompetensi Keahlian",
      field: "sertifikasiKompetensiFiles",
      required: false,
    },
    {
      label: "Dokumen Pendukung Lainnya",
      field: "dokumenPendukungFiles",
      required: false,
    },
  ];

  const documentTypeMapping = {
    strukturOrganisasiFiles: "STRUKTUR_ORGANISASI",
    aktaPendirianFiles: "AKTA_PENDIRIAN",
    aktaPerubahanFiles: "AKTA_PERUBAHAN",
    companyProfileFiles: "COMPANY_PROFILE",
    npwpSppkpFiles: "NPWP_SPPKP",
    nibFiles: "NIB",
    identitasPengurusFiles: "IDENTITAS_PENGURUS",
    laporanKeuanganFiles: "LAPORAN_KEUANGAN",
    dokumentasiLokasiFiles: "DOKUMENTASI_LOKASI",
    bpjsKetenagakerjaanFiles: "BPJS_KETENAGAKERJAAN",
    perizinanPekerjaanFiles: "PERIZINAN_PEKERJAAN",
    sertifikasiKompetensiFiles: "SERTIFIKASI_KOMPETENSI",
    dokumenPendukungFiles: "DOKUMEN_PENDUKUNG",
  };

  const hideExistingDocument = (documentId) => {
    const id = String(documentId);

    setHiddenDocumentIds((prev) =>
      prev.some((existingId) => String(existingId) === id)
        ? prev
        : [...prev, id],
    );
  };

  console.log(
    "ID REKENING DI FORM DATA:",
    formData.bankAccounts.map((bank) => ({
      id: bank.id,
      bank_name: bank.bank_name,
      documents: bank.documents,
    })),
  );

  console.log("DOKUMEN BANK TERSIMPAN:", existingBankDocuments);

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="add-vendor-page">
      <div className="add-vendor-card">
        {/* HEADER */}

        <div className="add-vendor-header">
          <h4>
            {isEditDraft
              ? "Perbarui Draft Vendor"
              : "Form Pengajuan Vendor Baru"}
          </h4>
          <p>
            Lengkapi informasi perusahaan, rekening, dan dokumen pendukung
            vendor.
          </p>
        </div>

        {/* INFORMASI CANCEL APPROVE */}
        {cancelApproveInfo && (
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

        {/* FORM */}
        <form
          className="add-vendor-form"
          noValidate
          onSubmit={handleFormSubmit}
        >
          {/* DATA PERUSAHAAN */}

          <div className="add-vendor-section">
            <h5 className="add-vendor-section-title">Data Perusahaan</h5>

            <p className="add-vendor-section-description">
              Informasi utama perusahaan vendor
            </p>

            <div className="row add-vendor-row">
              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Nama Perusahaan <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="namaPerusahaan"
                  className={`add-vendor-input ${fieldErrors.namaPerusahaan ? "is-invalid" : ""}`}
                  value={formData.namaPerusahaan}
                  onChange={handleChange}
                  placeholder="Masukkan nama perusahaan"
                />
                {fieldErrors.namaPerusahaan && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.namaPerusahaan}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">Search Term</label>
                <input
                  type="text"
                  name="searchTerm"
                  className="add-vendor-input"
                  value={formData.searchTerm}
                  onChange={handleChange}
                  placeholder="Masukkan search term"
                />
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  City <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="city"
                  className={`add-vendor-input ${fieldErrors.city ? "is-invalid" : ""}`}
                  value={formData.city}
                  onChange={handleChange}
                  placeholder="Masukkan city"
                />
                {fieldErrors.city && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.city}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Postal Code <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="postalCode"
                  className={`add-vendor-input ${fieldErrors.postalCode ? "is-invalid" : ""}`}
                  value={formData.postalCode}
                  onChange={handleChange}
                  placeholder="Masukkan postal code"
                />
                {fieldErrors.postalCode && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.postalCode}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Country <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="country"
                  className={`add-vendor-input ${fieldErrors.country ? "is-invalid" : ""}`}
                  value={formData.country}
                  onChange={handleChange}
                  placeholder="Masukkan country"
                />
                {fieldErrors.country && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.country}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Telephone / Nomor Telepon{" "}
                  <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="phone"
                  className={`add-vendor-input ${fieldErrors.phone ? "is-invalid" : ""}`}
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="Masukkan nomor telepon"
                />
                {fieldErrors.phone && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.phone}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Mobile Phone <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="mobilePhone"
                  className={`add-vendor-input ${fieldErrors.mobilePhone ? "is-invalid" : ""}`}
                  value={formData.mobilePhone}
                  onChange={handleChange}
                  placeholder="Masukkan mobile phone"
                />
                {fieldErrors.mobilePhone && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.mobilePhone}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">Fax</label>
                <input
                  type="text"
                  name="fax"
                  className="add-vendor-input"
                  value={formData.fax}
                  onChange={handleChange}
                  placeholder="Masukkan nomor fax"
                />
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Contact Person <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="picVendor"
                  className={`add-vendor-input ${fieldErrors.picVendor ? "is-invalid" : ""}`}
                  value={formData.picVendor}
                  onChange={handleChange}
                  placeholder="Masukkan nama contact person"
                />
                {fieldErrors.picVendor && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.picVendor}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Email <span className="text-danger">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  className={`add-vendor-input ${fieldErrors.email ? "is-invalid" : ""}`}
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="vendor@email.com"
                />
                {fieldErrors.email && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.email}
                  </div>
                )}
              </div>
            </div>

            <div className="row add-vendor-row add-vendor-address-row">
              <div className="col-12 add-vendor-field">
                <label className="add-vendor-label">
                  Street Address <span className="text-danger">*</span>
                </label>
                <textarea
                  name="address"
                  className={`add-vendor-input add-vendor-textarea ${fieldErrors.address ? "is-invalid" : ""}`}
                  rows="3"
                  value={formData.address}
                  onChange={handleChange}
                  placeholder="Masukkan street address"
                />
                {fieldErrors.address && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.address}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* REQUESTER */}

          <div className="add-vendor-section">
            <h5 className="add-vendor-section-title">Requester</h5>

            <p className="add-vendor-section-description">
              Informasi requester dan klasifikasi vendor
            </p>

            <div className="row add-vendor-row">
              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  NPWP <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  name="npwp"
                  className={`add-vendor-input ${fieldErrors.npwp ? "is-invalid" : ""}`}
                  value={formData.npwp}
                  onChange={handleChange}
                  placeholder="Masukkan NPWP"
                />
                {fieldErrors.npwp && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.npwp}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">Business Type</label>
                <input
                  type="text"
                  name="businessType"
                  className="add-vendor-input"
                  value={formData.businessType}
                  onChange={handleChange}
                  placeholder="Masukkan business type"
                />
              </div>

              {/* KATEGORI DAN SUBKATEGORI */}

              <div
                className="col-12 add-vendor-field"
                data-error-field="vendorSubcategories"
              >
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <div>
                    <label className="add-vendor-label mb-1">
                      Kategori dan Subkategori{" "}
                      <span className="text-danger">*</span>
                    </label>

                    <small className="text-muted d-block">
                      Pilih kategori beserta jenis subkategorinya. Satu kategori
                      dapat memiliki Material dan Jasa.
                    </small>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setCategoryModalOpen(true)}
                  >
                    + Tambah Kategori
                  </button>
                </div>

                <div className="table-responsive">
                  <table className="table table-bordered table-hover align-middle">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: "70px" }}>No</th>
                        <th>Kategori</th>
                        <th>Subkategori</th>
                        <th style={{ width: "110px" }}>Aksi</th>
                      </tr>
                    </thead>

                    <tbody>
                      {selectedVendorSubcategories.length > 0 ? (
                        selectedVendorSubcategories.map((item, index) => (
                          <tr key={item.category_id}>
                            <td>{index + 1}</td>
                            <td>{getCategoryName(item)}</td>
                            <td>
                              {Array.isArray(item.subcategories)
                                ? item.subcategories.join(", ")
                                : item.subcategory || "-"}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() => removeVendorSubcategory(index)}
                              >
                                Hapus
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan="4"
                            className="text-center text-muted py-3"
                          >
                            Belum ada kategori yang dipilih.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {fieldErrors.vendorSubcategories && (
                  <div className="add-vendor-field-error mt-2">
                    {fieldErrors.vendorSubcategories}
                  </div>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Company Code / Purchasing Organization
                </label>
                <input
                  type="text"
                  className="add-vendor-input"
                  value="1200 / 1300 (All Comp. Code)"
                  readOnly
                />
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Due Date Payment <span className="text-danger">*</span>
                </label>

                <select
                  name="dueDatePayment"
                  className={`add-vendor-input add-vendor-select ${fieldErrors.dueDatePayment ? "is-invalid" : ""}`}
                  value={formData.dueDatePayment}
                  onChange={handleChange}
                >
                  <option value="">Pilih Due Date Payment</option>

                  {paymentTermList.map((payment) => (
                    <option key={payment.id} value={payment.id}>
                      {payment.code
                        ? `${payment.code} - ${payment.name}`
                        : payment.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.dueDatePayment && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.dueDatePayment}
                  </div>
                )}

                {isPaymentTermOther && (
                  <>
                    <input
                      type="text"
                      name="paymentTermOther"
                      className={`add-vendor-input add-vendor-other ${fieldErrors.paymentTermOther ? "is-invalid" : ""}`}
                      value={formData.paymentTermOther}
                      onChange={handleChange}
                      placeholder="Masukkan due date payment"
                    />
                    {fieldErrors.paymentTermOther && (
                      <div className="add-vendor-field-error">
                        {fieldErrors.paymentTermOther}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="col-md-6 add-vendor-field">
                <label className="add-vendor-label">
                  Order Currency <span className="text-danger">*</span>
                </label>

                <select
                  name="orderCurrency"
                  className={`add-vendor-input add-vendor-select ${fieldErrors.orderCurrency ? "is-invalid" : ""}`}
                  value={formData.orderCurrency}
                  onChange={handleChange}
                >
                  <option value="">Pilih Order Currency</option>
                  <option value="IDR">IDR</option>
                  <option value="USD">USD</option>
                  <option value="OTHER">Other</option>
                </select>
                {fieldErrors.orderCurrency && (
                  <div className="add-vendor-field-error">
                    {fieldErrors.orderCurrency}
                  </div>
                )}

                {formData.orderCurrency === "OTHER" && (
                  <>
                    <input
                      type="text"
                      name="orderCurrencyOther"
                      className={`add-vendor-input add-vendor-other ${fieldErrors.orderCurrencyOther ? "is-invalid" : ""}`}
                      value={formData.orderCurrencyOther}
                      onChange={handleChange}
                      placeholder="Masukkan order currency"
                    />
                    {fieldErrors.orderCurrencyOther && (
                      <div className="add-vendor-field-error">
                        {fieldErrors.orderCurrencyOther}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* DATA BANK */}

          <div className="add-vendor-section">
            <div className="bank-section-heading">
              <div>
                <h5 className="add-vendor-section-title">Data Bank</h5>
                <p className="add-vendor-section-description">
                  Informasi rekening bank vendor. Tambahkan rekening sebanyak
                  yang diperlukan.
                </p>
              </div>

              <button
                type="button"
                className="bank-add-button"
                onClick={addBankAccount}
              >
                <span className="bank-add-icon">+</span>
                Tambah Rekening
              </button>
            </div>

            <div className="bank-account-list">
              {formData.bankAccounts.map((bank, index) => (
                <div className="bank-account-card" key={`new-bank-${index}`}>
                  <div className="bank-card-heading">
                    <div className="bank-card-title-wrap">
                      <div className="bank-card-icon">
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
                        <h6 className="bank-card-title">
                          Rekening Bank {String(index + 1).padStart(2, "0")}
                        </h6>
                        <p className="bank-card-subtitle">
                          Informasi rekening vendor
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="bank-remove-button"
                      onClick={() => removeBankAccount(index)}
                      disabled={formData.bankAccounts.length <= 1}
                      title={
                        formData.bankAccounts.length <= 1
                          ? "Minimal satu rekening harus tersedia"
                          : "Hapus rekening ini"
                      }
                    >
                      Hapus
                    </button>
                  </div>

                  <div className="bank-card-divider" />

                  <div className="row bank-fields-row">
                    <div
                      className="col-md-3 add-vendor-field"
                      data-error-field={`bankAccounts.${index}.bank_name`}
                    >
                      <label className="add-vendor-label">
                        Nama Bank <span className="bank-required">*</span>
                      </label>
                      <input
                        type="text"
                        className={`add-vendor-input bank-input ${fieldErrors[`bankAccounts.${index}.bank_name`] ? "is-invalid" : ""}`}
                        placeholder="Contoh: Bank Mandiri"
                        value={bank.bank_name}
                        onChange={(event) =>
                          handleBankChange(
                            index,
                            "bank_name",
                            event.target.value,
                          )
                        }
                      />
                      {fieldErrors[`bankAccounts.${index}.bank_name`] && (
                        <div className="add-vendor-field-error">
                          {fieldErrors[`bankAccounts.${index}.bank_name`]}
                        </div>
                      )}
                    </div>

                    <div
                      className="col-md-3 add-vendor-field"
                      data-error-field={`bankAccounts.${index}.account_number`}
                    >
                      <label className="add-vendor-label">
                        Nomor Rekening <span className="bank-required">*</span>
                      </label>
                      <input
                        type="text"
                        className={`add-vendor-input bank-input ${fieldErrors[`bankAccounts.${index}.account_number`] ? "is-invalid" : ""}`}
                        placeholder="Masukkan nomor rekening"
                        value={bank.account_number}
                        onChange={(event) =>
                          handleBankChange(
                            index,
                            "account_number",
                            event.target.value,
                          )
                        }
                      />
                      {fieldErrors[`bankAccounts.${index}.account_number`] && (
                        <div className="add-vendor-field-error">
                          {fieldErrors[`bankAccounts.${index}.account_number`]}
                        </div>
                      )}
                    </div>

                    <div
                      className="col-md-3 add-vendor-field"
                      data-error-field={`bankAccounts.${index}.account_name`}
                    >
                      <label className="add-vendor-label">
                        Nama Pemilik Rekening{" "}
                        <span className="bank-required">*</span>
                      </label>
                      <input
                        type="text"
                        className={`add-vendor-input bank-input ${fieldErrors[`bankAccounts.${index}.account_name`] ? "is-invalid" : ""}`}
                        placeholder="Nama sesuai rekening"
                        value={bank.account_name}
                        onChange={(event) =>
                          handleBankChange(
                            index,
                            "account_name",
                            event.target.value,
                          )
                        }
                      />
                      {fieldErrors[`bankAccounts.${index}.account_name`] && (
                        <div className="add-vendor-field-error">
                          {fieldErrors[`bankAccounts.${index}.account_name`]}
                        </div>
                      )}
                    </div>

                    <div className="col-md-3 add-vendor-field">
                      <label className="add-vendor-label">Swift Code</label>
                      <input
                        type="text"
                        className="add-vendor-input bank-input"
                        placeholder="Masukkan Swift Code (opsional)"
                        value={bank.swift_code || ""}
                        onChange={(event) =>
                          handleBankChange(
                            index,
                            "swift_code",
                            event.target.value,
                          )
                        }
                      />
                    </div>
                  </div>

                  {/* DOKUMEN REKENING */}
                  <div
                    className="bank-document-upload mt-3"
                    data-error-field={`bankAccounts.${index}.documents`}
                  >
                    <label className="add-vendor-label">
                      Dokumen Rekening Bank
                      <span className="required-mark">*</span>
                    </label>

                    {/* DOKUMEN REKENING YANG SUDAH TERSIMPAN */}
                    {bank.id &&
                      existingBankDocuments[bank.id] &&
                      existingBankDocuments[bank.id].length > 0 && (
                        <div className="mt-3 mb-3">
                          <strong className="d-block mb-2">
                            Dokumen Rekening yang Sudah Tersimpan
                          </strong>

                          {existingBankDocuments[bank.id]
                            .filter(
                              (document) =>
                                !hiddenDocumentIds.some(
                                  (id) => String(id) === String(document.id),
                                ),
                            )
                            .map((document, fileIndex) => {
                              const fileUrl = getDocumentUrl(document);

                              return (
                                <div
                                  className="add-vendor-document-selected mb-2"
                                  key={
                                    document.id ||
                                    `existing-bank-document-${fileIndex}`
                                  }
                                >
                                  <div className="add-vendor-document-file-info">
                                    <span className="add-vendor-document-file-icon">
                                      📄
                                    </span>

                                    <div className="add-vendor-document-file-detail">
                                      <span className="add-vendor-document-file-name">
                                        {getDocumentName(document)}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="d-flex align-items-center gap-2">
                                    {fileUrl && (
                                      <a
                                        href={fileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn btn-sm btn-outline-primary"
                                      >
                                        Lihat Dokumen
                                      </a>
                                    )}

                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-danger"
                                      onClick={() =>
                                        hideExistingDocument(document.id)
                                      }
                                    >
                                      Hapus
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      )}

                    {/* PILIH FILE */}
                    <input
                      type="file"
                      className="add-vendor-file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      multiple
                      onChange={(e) => handleBankDocumentsChange(e, index)}
                    />

                    <small className="add-vendor-file-info">
                      Bisa memilih beberapa dokumen sekaligus. Maksimal 10 MB
                      per file.
                    </small>

                    {/* FILE YANG DIPILIH */}
                    {bank.documents.length > 0 && (
                      <div className="mt-3">
                        {bank.documents.map((file, fileIndex) => (
                          <div
                            className="add-vendor-document-selected mb-2"
                            key={`${file.name}-${fileIndex}`}
                          >
                            <div className="add-vendor-document-file-info">
                              <span className="add-vendor-document-file-icon">
                                📄
                              </span>

                              <div className="add-vendor-document-file-detail">
                                <span className="add-vendor-document-file-name">
                                  {file.name}
                                </span>
                                <small>
                                  {(file.size / 1024).toFixed(2)} KB
                                </small>
                              </div>
                            </div>

                            <button
                              type="button"
                              className="add-vendor-document-remove"
                              onClick={() =>
                                removeBankDocument(index, fileIndex)
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* UPLOAD DOKUMEN UMUM */}

          <div className="add-vendor-document-section">
            <h5 className="add-vendor-document-title">
              Upload Dokumen Perusahaan
            </h5>

            <p className="add-vendor-document-description">
              Upload dokumen pendukung perusahaan vendor. Format PDF, JPG, JPEG,
              atau PNG dengan ukuran maksimal 10 MB per file. Setiap kategori
              dapat memiliki beberapa file.
            </p>

            {/* DOKUMEN PERUSAHAAN YANG SUDAH TERSIMPAN */}

            <div className="add-vendor-document-list">
              {documents.map((document, index) => {
                const files = formData[document.field];
                const isUploaded = files.length > 0;

                return (
                  <div
                    className="add-vendor-document-item"
                    key={document.field}
                    data-error-field={document.field}
                  >
                    <div className="add-vendor-document-row">
                      <div className="add-vendor-document-name">
                        <span className="add-vendor-document-number">
                          {String(index + 1).padStart(2, "0")}
                        </span>

                        <div>
                          <p className="add-vendor-document-label">
                            {document.label}
                            {document.required && (
                              <span className="required-mark">*</span>
                            )}
                          </p>

                          <div
                            className={`add-vendor-document-status ${
                              isUploaded ? "completed" : ""
                            }`}
                          >
                            {isUploaded ? (
                              <>
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="3"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="m5 12 4 4L19 6" />
                                </svg>
                                {files.length} file berhasil dipilih
                              </>
                            ) : (
                              "Belum ada dokumen"
                            )}
                          </div>
                        </div>
                      </div>

                      <label
                        className="add-vendor-upload-button"
                        htmlFor={`upload-${document.field}`}
                        tabIndex={0}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M12 16V4" />
                          <path d="m7 9 5-5 5 5" />
                          <path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2" />
                        </svg>
                        Upload
                      </label>

                      <input
                        id={`upload-${document.field}`}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        multiple
                        hidden
                        onChange={(e) =>
                          handleGeneralFilesChange(e, document.field)
                        }
                      />
                    </div>

                    {fieldErrors[document.field] && (
                      <div className="add-vendor-field-error">
                        {fieldErrors[document.field]}
                      </div>
                    )}

                    {/* DOKUMEN PERUSAHAAN YANG SUDAH TERSIMPAN */}
                    {existingDocuments
                      .filter(
                        (savedDocument) =>
                          savedDocument.bank_account_id === null &&
                          savedDocument.document_type ===
                            documentTypeMapping[document.field] &&
                          !hiddenDocumentIds.some(
                            (id) => String(id) === String(savedDocument.id),
                          ),
                      )
                      .map((savedDocument) => {
                        const fileUrl = getDocumentUrl(savedDocument);

                        return (
                          <div
                            className="add-vendor-document-selected mb-2"
                            key={`saved-document-${savedDocument.id}`}
                          >
                            <div className="add-vendor-document-file-info">
                              <span className="add-vendor-document-file-icon">
                                📄
                              </span>

                              <div className="add-vendor-document-file-detail">
                                <span className="add-vendor-document-file-name">
                                  {getDocumentName(savedDocument)}
                                </span>
                              </div>
                            </div>

                            <div className="d-flex align-items-center gap-2">
                              {fileUrl && (
                                <a
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-sm btn-outline-primary"
                                >
                                  Lihat Dokumen
                                </a>
                              )}

                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  hideExistingDocument(savedDocument.id)
                                }
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        );
                      })}

                    {isUploaded && (
                      <div className="add-vendor-document-files">
                        {files.map((file, fileIndex) => (
                          <div
                            className="add-vendor-document-selected"
                            key={`${file.name}-${fileIndex}`}
                          >
                            <div className="add-vendor-document-file-info">
                              <span className="add-vendor-document-file-icon">
                                📄
                              </span>

                              <div className="add-vendor-document-file-detail">
                                <span className="add-vendor-document-file-name">
                                  {file.name}
                                </span>
                                <small>
                                  {(file.size / 1024).toFixed(2)} KB
                                </small>
                              </div>
                            </div>

                            <button
                              type="button"
                              className="add-vendor-document-remove"
                              onClick={() =>
                                removeGeneralFile(document.field, fileIndex)
                              }
                            >
                              Hapus
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ACTION */}

          <div className="add-vendor-actions">
            <button
              type="button"
              className="add-vendor-cancel"
              onClick={() => {
                openConfirmModal({
                  type: "warning",
                  title: "Batalkan Pengisian?",
                  message:
                    "Data yang sudah kamu isi dan dokumen yang dipilih akan ditinggalkan. Pastikan kamu memang ingin keluar dari halaman ini.",
                  confirmText: "Ya, Batalkan",
                  cancelText: "Lanjut Mengisi",
                  onConfirm: () => {
                    setModal((prev) => ({
                      ...prev,
                      open: false,
                    }));

                    navigate("/vendors/add");
                  },
                });
              }}
            >
              Batal
            </button>

            <button
              type="button"
              className="btn btn-secondary add-vendor-draft"
              onClick={handleDraftClick}
            >
              Simpan Draft
            </button>

            <button type="submit" className="btn btn-primary add-vendor-save">
              Simpan & Kirim
            </button>
          </div>
        </form>

        {/* MODAL PILIH KATEGORI DAN SUBKATEGORI */}

        {categoryModalOpen && (
          <div
            className="vendor-alert-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                closeCategoryModal();
              }
            }}
          >
            <div
              className="vendor-alert-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="category-modal-title"
            >
              <h4 id="category-modal-title">Tambah Kategori Vendor</h4>

              <p className="vendor-alert-message">
                Pilih kategori utama dan satu atau beberapa subkategori.
              </p>

              {/* KATEGORI UTAMA */}

              <div className="mb-3 text-start">
                <label className="add-vendor-label">
                  Kategori Utama <span className="text-danger">*</span>
                </label>

                <select
                  className="add-vendor-input add-vendor-select"
                  value={selectedCategoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                >
                  <option value="">Pilih Kategori</option>

                  {categoryList.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.category_desc ||
                        category.name ||
                        category.cat_code}
                    </option>
                  ))}
                </select>
              </div>

              {/* INPUT KATEGORI OTHER */}

              {isCategoryOther && (
                <div className="mb-3 text-start">
                  <label className="add-vendor-label">
                    Nama Kategori Other <span className="text-danger">*</span>
                  </label>

                  <input
                    type="text"
                    className="add-vendor-input"
                    value={categoryOther}
                    onChange={(e) => setCategoryOther(e.target.value)}
                    placeholder="Masukkan nama kategori"
                    maxLength={255}
                  />
                </div>
              )}

              {/* SUBKATEGORI CHECKBOX */}

              <div className="mb-4 text-start">
                <label className="add-vendor-label d-block mb-2">
                  Subkategori <span className="text-danger">*</span>
                </label>

                <div className="border rounded p-3">
                  {subcategoryOptions.map((subcategory) => (
                    <div className="form-check mb-2" key={subcategory}>
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id={`subcategory-${subcategory}`}
                        checked={selectedSubcategories.includes(subcategory)}
                        onChange={() => handleSubcategoryChange(subcategory)}
                        disabled={!selectedCategoryId}
                      />

                      <label
                        className="form-check-label"
                        htmlFor={`subcategory-${subcategory}`}
                      >
                        {subcategory}
                      </label>
                    </div>
                  ))}
                </div>

                <small className="text-muted">
                  Kamu bisa memilih Material dan Jasa sekaligus.
                </small>
              </div>

              {/* TOMBOL */}

              <div className="vendor-alert-actions">
                <button
                  type="button"
                  className="vendor-alert-secondary"
                  onClick={closeCategoryModal}
                >
                  Batal
                </button>

                <button
                  type="button"
                  className="vendor-alert-primary"
                  onClick={addVendorSubcategory}
                >
                  Tambahkan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL ALERT */}

        {modal.open && (
          <div
            className="vendor-alert-overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !modal.loading) {
                closeModal();
              }
            }}
          >
            <div
              className="vendor-alert-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="vendor-alert-title"
            >
              <div className={`vendor-alert-icon ${modal.type}`}>
                {modal.type === "success" && "✓"}
                {modal.type === "error" && "!"}
                {modal.type === "warning" && "!"}
                {modal.type === "draft" && "▤"}
                {modal.type === "send" && "➤"}
                {modal.type === "info" && "i"}
              </div>

              <h4 id="vendor-alert-title">{modal.title}</h4>

              {modal.type === "error" &&
              modal.message &&
              modal.message.includes("•") ? (
                <div className="vendor-alert-error-box">
                  <p className="vendor-alert-message has-bullets">
                    {modal.message}
                  </p>
                </div>
              ) : (
                <p className="vendor-alert-message">{modal.message}</p>
              )}

              <div className="vendor-alert-actions">
                {modal.showCancel && (
                  <button
                    type="button"
                    className="vendor-alert-secondary"
                    onClick={closeModal}
                    disabled={modal.loading}
                  >
                    {modal.cancelText}
                  </button>
                )}

                <button
                  type="button"
                  className={`vendor-alert-primary ${modal.type}`}
                  onClick={handleModalConfirm}
                  disabled={modal.loading}
                >
                  {modal.loading ? "Memproses..." : modal.confirmText}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AddVendor;
