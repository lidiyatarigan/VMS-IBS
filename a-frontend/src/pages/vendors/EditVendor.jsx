import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./EditVendor.css";
import {
  API_BASE_URL as API_URL,
  STORAGE_BASE_URL as STORAGE_URL,
  getAuthUser,
} from "../../api/config";

/* =========================================================
   CONSTANTS
========================================================= */

const EMPTY_FORM = {
  nama_perusahaan: "",
  vendor_code: "",
  company_code_purch_org: "1200 / 1300 (All Comp. Code)",
  search_term: "",
  address: "",
  city: "",
  postal_code: "",
  country: "Indonesia",
  phone: "",
  mobile_phone: "",
  fax: "",
  pic_vendor: "",
  email: "",
  npwp: "",
  business_type: "",
  kategori_id: "",
  kategori_other: "",
  payment_term_id: "",
  payment_term_other: "",
  order_currency: "IDR",
  order_currency_other: "",
  bank_name: "",
  rekening: "",
  benificiary: "",
  account_group_id: "",
  recon_account_id: "",
  account_group_other: "",
  recon_account_other: "",
  payment_method: "Transfer",
  withholding_tax_ids: [],
};

const DOCUMENT_TYPES = [
  { value: "STRUKTUR_ORGANISASI", label: "Struktur Organisasi" },
  { value: "AKTA_PENDIRIAN", label: "Akta Pendirian" },
  { value: "AKTA_PERUBAHAN", label: "Akta Perubahan" },
  { value: "COMPANY_PROFILE", label: "Company Profile" },
  { value: "NPWP_SPPKP", label: "NPWP / SPPKP" },
  { value: "NIB", label: "NIB" },
  { value: "IDENTITAS_PENGURUS", label: "Identitas Pengurus" },
  { value: "LAPORAN_KEUANGAN", label: "Laporan Keuangan" },
  { value: "DOKUMENTASI_LOKASI", label: "Dokumentasi Lokasi" },
  { value: "BPJS_KETENAGAKERJAAN", label: "BPJS Ketenagakerjaan" },
  { value: "PERIZINAN_PEKERJAAN", label: "Perizinan Pekerjaan" },
  { value: "SERTIFIKASI_KOMPETENSI", label: "Sertifikasi Kompetensi" },
  { value: "DOKUMEN_PENDUKUNG", label: "Dokumen Pendukung" },
];

const GENERAL_DOCUMENT_FIELDS = {
  STRUKTUR_ORGANISASI: "struktur_organisasi_files",
  AKTA_PENDIRIAN: "akta_pendirian_files",
  AKTA_PERUBAHAN: "akta_perubahan_files",
  COMPANY_PROFILE: "company_profile_files",
  NPWP_SPPKP: "npwp_sppkp_files",
  NIB: "nib_files",
  IDENTITAS_PENGURUS: "identitas_pengurus_files",
  LAPORAN_KEUANGAN: "laporan_keuangan_files",
  DOKUMENTASI_LOKASI: "dokumentasi_lokasi_files",
  BPJS_KETENAGAKERJAAN: "bpjs_ketenagakerjaan_files",
  PERIZINAN_PEKERJAAN: "perizinan_pekerjaan_files",
  SERTIFIKASI_KOMPETENSI: "sertifikasi_kompetensi_files",
  DOKUMEN_PENDUKUNG: "dokumen_pendukung_files",
};

const normalizeNpwp = (value) => String(value ?? "").replace(/\D/g, "");

const isOtherSelected = (items, selectedId) =>
  items.some(
    (item) =>
      String(item.id) === String(selectedId) &&
      (["VMS_012", "VMS_015"].includes(item.cat_code) ||
        String(
          item.name ??
            item.nama ??
            item.category_desc ??
            item.description ??
            "",
        )
          .toLowerCase()
          .includes("other")),
  );

const findOtherId = (items = []) => {
  const other = items.find(
    (item) =>
      String(
        item.name ?? item.nama ?? item.category_desc ?? item.description ?? "",
      )
        .trim()
        .toLowerCase() === "other",
  );

  return other ? String(other.id) : "";
};

/* =========================================================
   COMPONENT
========================================================= */

function EditVendor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const user = getAuthUser();

  const userRole = String(
    user?.role || user?.role_name || (user?.is_admin ? "ADMIN" : ""),
  )
    .toUpperCase()
    .trim();

  const isAdmin = userRole === "ADMIN" || user?.is_admin === true;
  const isRequester = userRole === "REQUESTER";
  const canEdit = isAdmin || isRequester;

  /* =========================================================
     STATE
  ========================================================= */

  const [vendor, setVendor] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [openSections, setOpenSections] = useState({});

  const [categories, setCategories] = useState([]);
  const [selectedVendorSubcategories, setSelectedVendorSubcategories] =
    useState([]);

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedSubcategories, setSelectedSubcategories] = useState([]);
  const [categoryOther, setCategoryOther] = useState("");
  const [approvalLayers, setApprovalLayers] = useState([]);
  const [categoryError, setCategoryError] = useState("");

  const [bankAccounts, setBankAccounts] = useState([]);
  const [paymentTerms, setPaymentTerms] = useState([]);
  const [accountGroups, setAccountGroups] = useState([]);
  const [reconAccounts, setReconAccounts] = useState([]);
  const [withholdingTaxes, setWithholdingTaxes] = useState([]);

  const [selectedBankDocuments, setSelectedBankDocuments] = useState({});
  const [selectedVendorDocuments, setSelectedVendorDocuments] = useState({});

  const [deletedDocumentIds, setDeletedDocumentIds] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [alertModal, setAlertModal] = useState({
    show: false,
    type: "success",
    title: "",
    message: "",
  });

  const headers = useMemo(
    () => ({
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token],
  );

  /* =========================================================
     ACCESS CHECK
  ========================================================= */

  useEffect(() => {
    if (!canEdit) {
      alert("Anda tidak memiliki hak akses untuk mengedit vendor.");
      navigate("/vendors/all", { replace: true });
    }
  }, [canEdit, navigate]);

  /* =========================================================
     GENERAL HELPERS
  ========================================================= */

  const getData = (result) => {
    let value = result?.data ?? result;

    if (value?.vendor && typeof value.vendor === "object") {
      value = value.vendor;
    }

    return value;
  };

  const getList = (body) => {
    let value = body;

    for (let i = 0; i < 5; i++) {
      if (Array.isArray(value)) return value;

      if (!value || typeof value !== "object") return [];

      if (Array.isArray(value.data)) return value.data;

      if (value.data && typeof value.data === "object") {
        value = value.data;
        continue;
      }

      if (value.vendor && typeof value.vendor === "object") {
        value = value.vendor;
        continue;
      }

      const possibleLists = [
        "payment_terms",
        "account_groups",
        "recon_accounts",
        "withholding_taxes",
        "vendor_categories",
      ];

      for (const key of possibleLists) {
        if (Array.isArray(value[key])) return value[key];
      }

      return [];
    }

    return Array.isArray(value) ? value : [];
  };

  const documentUrl = (path) => {
    if (!path) return "#";

    const cleanPath = String(path)
      .replace(/^public\//, "")
      .replace(/^storage\//, "");

    return `${STORAGE_URL}/${cleanPath}`;
  };

  const showAlert = (type, title, message) => {
    setAlertModal({
      show: true,
      type,
      title,
      message,
    });
  };

  const closeAlert = () => {
    const shouldRedirect = alertModal.type === "success";

    setAlertModal((previous) => ({
      ...previous,
      show: false,
    }));

    if (shouldRedirect) {
      navigate("/vendors/existing?tab=requests");
    }
  };

  const confirmSave = () => {
    showAlert(
      "confirm_save",
      "Konfirmasi Simpan",
      "Apakah Anda yakin ingin menyimpan perubahan data vendor ini?",
    );
  };

  const toggleSection = (section) => {
    setOpenSections((previous) => ({
      ...previous,
      [section]: !previous[section],
    }));
  };

  const updateField = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const renderSelectOptions = (items) =>
    items.map((item) => {
      const code = item.code || item.cat_code || "";
      const label =
        item.name ??
        item.nama ??
        item.category_desc ??
        item.description ??
        `ID ${item.id}`;

      return (
        <option key={item.id} value={String(item.id)}>
          {code ? `${code} - ` : ""}
          {label}
        </option>
      );
    });

  /* =========================================================
     CATEGORY HELPERS
  ========================================================= */

  const selectedCategory = categories.find(
    (item) => String(item.id) === String(selectedCategoryId),
  );

  const selectedCategoryName =
    selectedCategory?.category_desc ||
    selectedCategory?.name ||
    selectedCategory?.nama ||
    "";

  const isCategoryOther =
    String(selectedCategoryName).toLowerCase().includes("other") ||
    ["VMS_012", "VMS_015"].includes(selectedCategory?.cat_code);

  const handleCategoryChange = (value) => {
    setSelectedCategoryId(value);
    setSelectedSubcategories([]);
    setCategoryOther("");
    setCategoryError("");
  };

  const handleSubcategoryChange = (subcategory) => {
    setSelectedSubcategories((previous) =>
      previous.includes(subcategory)
        ? previous.filter((item) => item !== subcategory)
        : [...previous, subcategory],
    );
  };

  const closeCategoryModal = () => {
    setCategoryModalOpen(false);
    setSelectedCategoryId("");
    setSelectedSubcategories([]);
    setCategoryOther("");
    setCategoryError("");
    setApprovalLayers([]);
  };

  const addVendorSubcategory = () => {
    if (!selectedCategoryId) {
      setCategoryError("Silakan pilih kategori utama terlebih dahulu.");
      return;
    }

    if (selectedSubcategories.length === 0) {
      setCategoryError("Pilih minimal satu subkategori.");
      return;
    }

    if (isCategoryOther && !categoryOther.trim()) {
      setCategoryError("Keterangan kategori Other wajib diisi.");
      return;
    }

    const alreadyExists = selectedVendorSubcategories.some(
      (item) => String(item.category_id) === String(selectedCategoryId),
    );

    if (alreadyExists) {
      setCategoryError("Kategori tersebut sudah ditambahkan.");
      return;
    }

    setSelectedVendorSubcategories((previous) => [
      ...previous,
      {
        category_id: Number(selectedCategoryId),
        category_other: isCategoryOther ? categoryOther.trim() : null,
        subcategories: [...selectedSubcategories],
      },
    ]);

    setForm((previous) => ({
      ...previous,
      kategori_id: previous.kategori_id || String(selectedCategoryId),
      kategori_other:
        previous.kategori_other ||
        (isCategoryOther ? categoryOther.trim() : ""),
    }));

    closeCategoryModal();
  };

  const removeVendorSubcategory = (index) => {
    setSelectedVendorSubcategories((previous) =>
      previous.filter((_, i) => i !== index),
    );
  };

  const getCategoryName = (item) => {
    const category = categories.find(
      (cat) => String(cat.id) === String(item.category_id),
    );

    const name =
      category?.category_desc ||
      category?.name ||
      category?.nama ||
      `Kategori ID ${item.category_id}`;

    const isOther =
      ["VMS_012", "VMS_015"].includes(category?.cat_code) ||
      String(name).toLowerCase().includes("other");

    return isOther ? `Other - ${item.category_other || "-"}` : name;
  };

  const isAccountGroupOther = isOtherSelected(
    accountGroups,
    form.account_group_id,
  );

  const isReconAccountOther = isOtherSelected(
    reconAccounts,
    form.recon_account_id,
  );

  /* =========================================================
     APPROVAL LAYER
  ========================================================= */

  useEffect(() => {
    if (!selectedCategory) {
      setApprovalLayers([]);
      return;
    }

    const catCode = selectedCategory.cat_code || selectedCategory.code || "";

    if (!catCode) {
      setApprovalLayers([]);
      return;
    }

    let cancelled = false;

    fetch(
      `${API_URL}/vendor-categories/${encodeURIComponent(catCode)}/approval-layer`,
      { headers },
    )
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Gagal mengambil approval layer.");
        }

        return response.json();
      })
      .then((data) => {
        if (!cancelled) {
          setApprovalLayers(data.approval_layers || []);
        }
      })
      .catch((err) => {
        console.error("Gagal load approval layer:", err);
        if (!cancelled) setApprovalLayers([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCategory, headers]);

  /* =========================================================
     BANK HELPERS
  ========================================================= */

  const getBankDocuments = (bank, allDocuments = []) => {
    const bankId = bank?.id;

    const nestedDocuments = Array.isArray(bank?.documents)
      ? bank.documents
      : Array.isArray(bank?.vendor_documents)
        ? bank.vendor_documents
        : [];

    const relatedDocuments = allDocuments.filter(
      (document) =>
        bankId != null && String(document.bank_account_id) === String(bankId),
    );

    const combined = [...nestedDocuments, ...relatedDocuments];

    return combined.filter((document, index, array) => {
      if (document.id == null) return true;

      return (
        array.findIndex(
          (item) => item.id != null && String(item.id) === String(document.id),
        ) === index
      );
    });
  };

  const getBanks = (data) => {
    const banks = data?.bank_accounts ?? data?.bankAccounts ?? [];
    const allDocuments = data?.documents ?? [];

    if (Array.isArray(banks) && banks.length > 0) {
      return banks.map((bank) => ({
        id: bank.id ?? null,
        bank_name: bank.bank_name ?? "",
        rekening: bank.account_number ?? bank.rekening ?? "",
        benificiary: bank.account_name ?? bank.benificiary ?? "",
        swift_code: bank.swift_code ?? "",
        existing_documents: getBankDocuments(bank, allDocuments),
      }));
    }

    if (data?.bank_name || data?.rekening || data?.benificiary) {
      return [
        {
          id: null,
          bank_name: data.bank_name ?? "",
          rekening: data.rekening ?? "",
          benificiary: data.benificiary ?? "",
          swift_code: data.swift_code ?? "",
          existing_documents: [],
        },
      ];
    }

    return [
      {
        id: null,
        bank_name: "",
        rekening: "",
        benificiary: "",
        swift_code: "",
        existing_documents: [],
      },
    ];
  };

  const addBankAccount = () => {
    setBankAccounts((previous) => [
      ...previous,
      {
        id: null,
        bank_name: "",
        rekening: "",
        benificiary: "",
        swift_code: "",
        existing_documents: [],
      },
    ]);
  };

  const removeBankAccount = (index) => {
    setBankAccounts((previous) => {
      if (previous.length <= 1) return previous;

      return previous.filter((_, i) => i !== index);
    });

    setSelectedBankDocuments((previous) => {
      const next = {};

      Object.entries(previous).forEach(([key, files]) => {
        const oldIndex = Number(key);

        if (oldIndex < index) {
          next[oldIndex] = files;
        } else if (oldIndex > index) {
          next[oldIndex - 1] = files;
        }
      });

      return next;
    });
  };

  const updateBankAccount = (index, field, value) => {
    setBankAccounts((previous) =>
      previous.map((bank, i) =>
        i === index ? { ...bank, [field]: value } : bank,
      ),
    );
  };

  /* =========================================================
     DOCUMENT HELPERS
  ========================================================= */

  const validateFiles = (files) => {
    const allowedExtensions = ["pdf", "jpg", "jpeg", "png"];
    const maxSize = 10 * 1024 * 1024;

    for (const file of files) {
      const extension = file.name.split(".").pop().toLowerCase();

      if (!allowedExtensions.includes(extension)) {
        return `File "${file.name}" harus berformat PDF, JPG, JPEG, atau PNG.`;
      }

      if (file.size > maxSize) {
        return `File "${file.name}" melebihi batas maksimal 10 MB.`;
      }
    }

    return null;
  };

  const handleBankDocumentsChange = (event, bankIndex) => {
    const files = Array.from(event.target.files || []);

    if (!files.length) return;

    const validationError = validateFiles(files);

    if (validationError) {
      showAlert("warning", "File Tidak Valid", validationError);
      event.target.value = "";
      return;
    }

    setSelectedBankDocuments((previous) => ({
      ...previous,
      [bankIndex]: [...(previous[bankIndex] || []), ...files],
    }));

    event.target.value = "";
  };

  const removeSelectedBankDocument = (bankIndex, fileIndex) => {
    setSelectedBankDocuments((previous) => {
      const nextFiles = [...(previous[bankIndex] || [])];

      nextFiles.splice(fileIndex, 1);

      return {
        ...previous,
        [bankIndex]: nextFiles,
      };
    });
  };

  const handleVendorDocumentsChange = (event, documentType) => {
    const files = Array.from(event.target.files || []);

    if (!files.length) return;

    const validationError = validateFiles(files);

    if (validationError) {
      showAlert("warning", "File Tidak Valid", validationError);
      event.target.value = "";
      return;
    }

    setSelectedVendorDocuments((previous) => ({
      ...previous,
      [documentType]: [...(previous[documentType] || []), ...files],
    }));

    event.target.value = "";
  };

  const removeSelectedVendorDocument = (documentType, fileIndex) => {
    setSelectedVendorDocuments((previous) => {
      const nextFiles = [...(previous[documentType] || [])];

      nextFiles.splice(fileIndex, 1);

      return {
        ...previous,
        [documentType]: nextFiles,
      };
    });
  };

  const toggleDeleteDocument = (documentId) => {
    if (documentId == null) return;

    setDeletedDocumentIds((previous) => {
      const exists = previous.some((id) => String(id) === String(documentId));

      return exists
        ? previous.filter((id) => String(id) !== String(documentId))
        : [...previous, documentId];
    });
  };

  const isDocumentMarkedForDeletion = (documentId) =>
    deletedDocumentIds.some((id) => String(id) === String(documentId));

  /* =========================================================
     FILL FORM
  ========================================================= */

  const fillForm = (data) => {
    setBankAccounts(getBanks(data));

    const existingSubcategories =
      data?.vendor_subcategories ?? data?.vendorSubcategories ?? [];

    const grouped = {};

    existingSubcategories.forEach((item) => {
      const categoryId = String(item.category_id ?? item.category?.id ?? "");

      if (!categoryId) return;

      if (!grouped[categoryId]) {
        grouped[categoryId] = {
          category_id: Number(categoryId) || categoryId,
          category_other: item.category_other ?? null,
          subcategories: [],
        };
      }

      if (
        item.subcategory &&
        !grouped[categoryId].subcategories.includes(item.subcategory)
      ) {
        grouped[categoryId].subcategories.push(item.subcategory);
      }
    });

    let categoryRows = Object.values(grouped);

    if (
      categoryRows.length === 0 &&
      (data?.kategori_id || data?.kategori?.id)
    ) {
      categoryRows = [
        {
          category_id: Number(data.kategori_id || data.kategori?.id),
          category_other: data.kategori_other ?? null,
          subcategories: ["Material", "Jasa"],
        },
      ];
    }

    setSelectedVendorSubcategories(categoryRows);

    const taxes = data.withholding_taxes ?? data.withholdingTaxes ?? [];
    const taxIds = Array.isArray(taxes)
      ? taxes.map((tax) => String(tax.id))
      : [];

    setForm({
      ...EMPTY_FORM,
      nama_perusahaan: data.nama_perusahaan ?? "",
      vendor_code: data.vendor_code ?? "",
      company_code_purch_org:
        data.company_code_purch_org ?? "1200 / 1300 (All Comp. Code)",
      search_term: data.search_term ?? "",
      address: data.address ?? "",
      city: data.city ?? "",
      postal_code: data.postal_code ?? "",
      country: data.country ?? "Indonesia",
      phone: data.phone ?? "",
      mobile_phone: data.mobile_phone ?? "",
      fax: data.fax ?? "",
      pic_vendor: data.pic_vendor ?? "",
      email: data.email ?? "",
      npwp: data.npwp ?? "",
      business_type: data.business_type ?? "",
      kategori_id: String(
        data.kategori_id ||
          data.kategori?.id ||
          categoryRows[0]?.category_id ||
          "",
      ),
      kategori_other:
        data.kategori_other ?? categoryRows[0]?.category_other ?? "",
      payment_term_id: String(
        data.payment_term_id ||
          data.payment_term?.id ||
          data.paymentTerm?.id ||
          (data.payment_term_other ? findOtherId(paymentTerms) : ""),
      ),
      payment_term_other: data.payment_term_other ?? "",
      order_currency: String(data.order_currency || "IDR").toUpperCase(),
      order_currency_other: data.order_currency_other ?? "",
      account_group_id: String(
        data.account_group_id ||
          data.account_group?.id ||
          data.accountGroup?.id ||
          (data.account_group_other ? findOtherId(accountGroups) : ""),
      ),
      account_group_other: data.account_group_other ?? "",
      recon_account_other: data.recon_account_other ?? "",

      recon_account_id: String(
        data.recon_account_id ||
          data.recon_account?.id ||
          data.reconAccount?.id ||
          (data.recon_account_other ? findOtherId(reconAccounts) : ""),
      ),
      payment_method: data.payment_method ?? "Transfer",
      withholding_tax_ids: taxIds,
    });
  };

  /* =========================================================
     LOAD DATA
  ========================================================= */

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      setLoading(true);
      setError("");

      try {
        if (!token) {
          throw new Error(
            "Token login tidak ditemukan. Silakan login kembali.",
          );
        }

        const endpoints = [
          `${API_URL}/vendors/${id}`,
          `${API_URL}/vendor-categories?all=1`,
          `${API_URL}/payment-terms`,
          `${API_URL}/account-groups`,
          `${API_URL}/recon-accounts`,
          `${API_URL}/withholding-taxes`,
        ];

        const responses = await Promise.all(
          endpoints.map((url) => fetch(url, { headers })),
        );

        const results = await Promise.all(
          responses.map(async (response) => {
            let body = {};

            try {
              body = await response.json();
            } catch {
              body = {};
            }

            return {
              ok: response.ok,
              body,
            };
          }),
        );

        const endpointNames = [
          "detail vendor",
          "kategori vendor",
          "payment term",
          "account group",
          "recon account",
          "withholding tax",
        ];

        for (let index = 0; index < results.length; index++) {
          if (!results[index].ok) {
            throw new Error(
              `Gagal mengambil ${endpointNames[index]}: ${
                results[index].body.message || "Periksa route API Laravel."
              }`,
            );
          }
        }

        if (cancelled) return;

        const [
          vendorResult,
          categoryResult,
          paymentResult,
          accountGroupResult,
          reconAccountResult,
          taxResult,
        ] = results;

        const data = getData(vendorResult.body);

        console.log("=== DATA VENDOR EDIT ===", data);

        console.log(
          "=== PAYMENT TERMS MASTER ===",
          getList(paymentResult.body),
        );

        console.log(
          "=== ACCOUNT GROUP MASTER ===",
          getList(accountGroupResult.body),
        );

        console.log(
          "=== RECON ACCOUNT MASTER ===",
          getList(reconAccountResult.body),
        );

        console.log("=== NILAI OTHER VENDOR ===", {
          payment_term_id: data?.payment_term_id,
          payment_term: data?.payment_term,
          payment_term_other: data?.payment_term_other,

          account_group_id: data?.account_group_id,
          account_group: data?.account_group,
          account_group_other: data?.account_group_other,

          recon_account_id: data?.recon_account_id,
          recon_account: data?.recon_account,
          recon_account_other: data?.recon_account_other,

          order_currency: data?.order_currency,
          order_currency_other: data?.order_currency_other,
        });

        const existingCatId = String(
          data?.kategori_id ||
            data?.kategori?.id ||
            data?.vendor_subcategories?.[0]?.category_id ||
            data?.vendorSubcategories?.[0]?.category_id ||
            "",
        );

        let categoriesList = getList(categoryResult.body);

        if (
          existingCatId &&
          !categoriesList.some((item) => String(item.id) === existingCatId)
        ) {
          const fallbackCat = data?.kategori ||
            data?.vendor_subcategories?.[0]?.category ||
            data?.vendorSubcategories?.[0]?.category || {
              id: Number(existingCatId) || existingCatId,
              cat_code: "",
              name: `Kategori ID ${existingCatId}`,
            };

          categoriesList = [fallbackCat, ...categoriesList];
        }

        const existingPtId = String(
          data?.payment_term_id ||
            data?.payment_term?.id ||
            data?.paymentTerm?.id ||
            "",
        );

        let paymentTermsList = getList(paymentResult.body);

        if (
          existingPtId &&
          !paymentTermsList.some((item) => String(item.id) === existingPtId)
        ) {
          paymentTermsList = [
            data?.payment_term ||
              data?.paymentTerm || {
                id: Number(existingPtId) || existingPtId,
                name: `Payment Term ID ${existingPtId}`,
              },
            ...paymentTermsList,
          ];
        }

        const existingAgId = String(
          data?.account_group_id ||
            data?.account_group?.id ||
            data?.accountGroup?.id ||
            "",
        );

        let accountGroupsList = getList(accountGroupResult.body);

        if (
          existingAgId &&
          !accountGroupsList.some((item) => String(item.id) === existingAgId)
        ) {
          accountGroupsList = [
            data?.account_group ||
              data?.accountGroup || {
                id: Number(existingAgId) || existingAgId,
                name: `Account Group ID ${existingAgId}`,
              },
            ...accountGroupsList,
          ];
        }

        const existingRaId = String(
          data?.recon_account_id ||
            data?.recon_account?.id ||
            data?.reconAccount?.id ||
            "",
        );

        let reconAccountsList = getList(reconAccountResult.body);

        if (
          existingRaId &&
          !reconAccountsList.some((item) => String(item.id) === existingRaId)
        ) {
          reconAccountsList = [
            data?.recon_account ||
              data?.reconAccount || {
                id: Number(existingRaId) || existingRaId,
                name: `Recon Account ID ${existingRaId}`,
              },
            ...reconAccountsList,
          ];
        }

        setCategories(categoriesList);
        setPaymentTerms(paymentTermsList);
        setAccountGroups(accountGroupsList);
        setReconAccounts(reconAccountsList);
        setWithholdingTaxes(getList(taxResult.body));

        setVendor(data);
        fillForm(data);

        setSelectedBankDocuments({});
        setSelectedVendorDocuments({});
        setDeletedDocumentIds([]);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Gagal mengambil data vendor.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, [id, headers, token]);

  /* =========================================================
     SUBMIT
  ========================================================= */

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!vendor) return;

    if (
      isRequester &&
      normalizeNpwp(form.npwp) !== normalizeNpwp(vendor?.npwp)
    ) {
      setAlertModal({
        show: true,
        type: "confirm_npwp",
        title: "Perubahan Nomor NPWP",
        message:
          "Nomor NPWP yang Anda masukkan berbeda dari data vendor sebelumnya. Perubahan nomor NPWP harus diajukan melalui proses New Vendor. Apakah Anda ingin melanjutkan ke pengajuan New Vendor?",
      });

      return;
    }

    if (!token) {
      showAlert(
        "error",
        "Gagal Menyimpan",
        "Token login tidak ditemukan. Silakan login kembali.",
      );
      return;
    }

    if (selectedVendorSubcategories.length === 0) {
      showAlert(
        "warning",
        "Kategori Belum Dipilih",
        "Tambahkan minimal satu kategori dan subkategori vendor.",
      );
      return;
    }

    if (bankAccounts.length === 0) {
      showAlert(
        "warning",
        "Rekening Bank Belum Diisi",
        "Vendor harus memiliki minimal satu rekening bank.",
      );
      return;
    }

    for (let index = 0; index < bankAccounts.length; index++) {
      const bank = bankAccounts[index];

      if (
        !String(bank.bank_name || "").trim() ||
        !String(bank.rekening || "").trim() ||
        !String(bank.benificiary || "").trim()
      ) {
        showAlert(
          "warning",
          "Data Rekening Belum Lengkap",
          `Lengkapi nama bank, nomor rekening, dan nama pemilik rekening pada Rekening Bank ${index + 1}.`,
        );
        return;
      }
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = new FormData();

      /* DOKUMEN YANG DITANDAI UNTUK DIHAPUS */
      deletedDocumentIds.forEach((documentId) => {
        payload.append("delete_document_ids[]", String(documentId));
      });

      /* DATA VENDOR */
      Object.entries(form).forEach(([key, value]) => {
        if (["bank_name", "rekening", "benificiary"].includes(key)) {
          return;
        }

        if (key === "withholding_tax_ids") {
          (value || []).forEach((taxId) => {
            payload.append("withholding_tax_ids[]", taxId);
          });
        } else {
          payload.append(key, value ?? "");
        }
      });

      /* KATEGORI DAN SUBKATEGORI */
      let subcategoryIndex = 0;

      selectedVendorSubcategories.forEach((item) => {
        (item.subcategories || []).forEach((subcategory) => {
          payload.append(
            `vendor_subcategories[${subcategoryIndex}][category_id]`,
            item.category_id,
          );

          payload.append(
            `vendor_subcategories[${subcategoryIndex}][category_other]`,
            item.category_other || "",
          );

          payload.append(
            `vendor_subcategories[${subcategoryIndex}][subcategory]`,
            subcategory,
          );

          subcategoryIndex++;
        });
      });

      /* BANK ACCOUNTS */
      bankAccounts.forEach((bank, index) => {
        if (bank.id != null) {
          payload.append(`bank_accounts[${index}][id]`, String(bank.id));
        }

        payload.append(
          `bank_accounts[${index}][bank_name]`,
          bank.bank_name ?? "",
        );

        payload.append(
          `bank_accounts[${index}][account_number]`,
          bank.rekening ?? "",
        );

        payload.append(
          `bank_accounts[${index}][account_name]`,
          bank.benificiary ?? "",
        );

        payload.append(
          `bank_accounts[${index}][swift_code]`,
          bank.swift_code ?? "",
        );

        (selectedBankDocuments[index] || []).forEach((file, fileIndex) => {
          payload.append(
            `bank_accounts[${index}][documents][${fileIndex}]`,
            file,
          );
        });
      });

      /* DOKUMEN VENDOR
         Diletakkan DI LUAR bankAccounts.forEach().
      */
      Object.entries(selectedVendorDocuments).forEach(
        ([documentType, files]) => {
          const fieldName = GENERAL_DOCUMENT_FIELDS[documentType];

          if (!fieldName || !Array.isArray(files)) return;

          files.forEach((file) => {
            payload.append(`${fieldName}[]`, file);
          });
        },
      );

      /* METHOD SPOOFING */
      payload.append("_method", "PUT");

      const response = await fetch(`${API_URL}/vendors/${id}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: payload,
      });

      let result = {};

      try {
        result = await response.json();
      } catch {
        result = {};
      }

      if (!response.ok) {
        if (result.errors) {
          const validationMessages = Object.entries(result.errors)
            .map(([field, messages]) => {
              const messageList = Array.isArray(messages)
                ? messages
                : [messages];

              return `• ${field}: ${messageList.join(", ")}`;
            })
            .join("\n");

          throw new Error(validationMessages);
        }

        throw new Error(
          result.message || result.error || "Gagal memperbarui vendor.",
        );
      }

      /* REFRESH DATA VENDOR */
      const refreshedResponse = await fetch(`${API_URL}/vendors/${id}`, {
        headers,
      });

      let refreshedResult = {};

      try {
        refreshedResult = await refreshedResponse.json();
      } catch {
        refreshedResult = {};
      }

      if (!refreshedResponse.ok) {
        throw new Error(
          refreshedResult.message ||
            "Data tersimpan, tetapi gagal memuat ulang detail vendor.",
        );
      }

      const refreshed = getData(refreshedResult);

      setVendor(refreshed);
      fillForm(refreshed);

      setSelectedBankDocuments({});
      setSelectedVendorDocuments({});
      setDeletedDocumentIds([]);

      const successMessage =
        result.message || "Data vendor berhasil diperbarui.";

      setSuccess(successMessage);

      showAlert("success", "Berhasil!", successMessage);
    } catch (err) {
      const message =
        err.message || "Terjadi kesalahan saat memperbarui vendor.";

      setError(message);

      showAlert("error", "Gagal Menyimpan", message);
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     LOADING VIEW
  ========================================================= */

  if (loading) {
    return (
      <div className="account-detail-page">
        <div className="account-detail-card">
          <div className="account-detail-loading">Memuat data vendor...</div>
        </div>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="account-detail-page">
        <div className="account-detail-card">
          <div
            className="alert alert-danger"
            style={{ whiteSpace: "pre-line" }}
          >
            {error || "Data vendor tidak ditemukan."}
          </div>

          <button
            type="button"
            className="account-detail-cancel"
            onClick={() => navigate(-1)}
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  /* =========================================================
     ACCORDION HEADER
  ========================================================= */

  const accordionHeader = (key, number, title, description) => (
    <button
      type="button"
      className="accordion-header"
      onClick={() => toggleSection(key)}
      aria-expanded={Boolean(openSections[key])}
    >
      <div className="accordion-heading">
        <span className="accordion-number">{number}</span>

        <div className="accordion-heading-text">
          <h5 className="account-section-title">{title}</h5>
          <p className="account-section-description">{description}</p>
        </div>
      </div>

      <span className="accordion-chevron">{openSections[key] ? "−" : "+"}</span>
    </button>
  );

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="account-detail-page">
      <div className="account-detail-card">
        <div className="account-detail-header">
          <div>
            <h4>
              {isRequester
                ? "Pengajuan Perubahan Data Vendor"
                : "Edit Data Vendor"}
            </h4>
            <p>{vendor.nama_perusahaan || "Edit data vendor"}</p>
          </div>
        </div>

        {error && (
          <div
            className="alert alert-danger"
            style={{ whiteSpace: "pre-line" }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* =================================================
              01. COMPANY PROFILE
          ================================================= */}

          <div
            className={`account-section accordion-section ${
              openSections.requester ? "is-open" : ""
            }`}
          >
            {accordionHeader(
              "requester",
              "01",
              "Company Profile",
              "Informasi perusahaan, kontak, dan data vendor.",
            )}

            {openSections.requester && (
              <div className="accordion-content">
                <div className="requester-subsection">
                  <h6 className="account-subsection-title">
                    1. Data Perusahaan
                  </h6>

                  <div className="row account-detail-row">
                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        Nama Perusahaan <span className="text-danger">*</span>
                      </label>
                      <input
                        className="account-detail-input"
                        name="nama_perusahaan"
                        value={form.nama_perusahaan}
                        onChange={updateField}
                        required
                        disabled={saving}
                      />
                    </div>

                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        Search Term
                      </label>
                      <input
                        className="account-detail-input"
                        name="search_term"
                        value={form.search_term}
                        onChange={updateField}
                        disabled={saving}
                      />
                    </div>

                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        Business Type
                      </label>
                      <input
                        className="account-detail-input"
                        name="business_type"
                        value={form.business_type}
                        onChange={updateField}
                        placeholder="Contoh: PT, CV, Perorangan"
                        disabled={saving}
                      />
                    </div>

                    <div className="col-12 account-detail-field">
                      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                        <div>
                          <label className="account-detail-label mb-1">
                            Kategori dan Subkategori Vendor{" "}
                            <span className="text-danger">*</span>
                          </label>
                          <small className="text-muted d-block">
                            Satu kategori dapat memiliki Material dan Jasa.
                          </small>
                        </div>

                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => setCategoryModalOpen(true)}
                          disabled={saving}
                        >
                          + Tambah Kategori
                        </button>
                      </div>

                      <div className="table-responsive">
                        <table className="table table-bordered table-hover align-middle">
                          <thead className="table-light">
                            <tr>
                              <th style={{ width: "65px" }}>No</th>
                              <th>Kategori</th>
                              <th>Subkategori</th>
                              <th style={{ width: "110px" }}>Aksi</th>
                            </tr>
                          </thead>

                          <tbody>
                            {selectedVendorSubcategories.length > 0 ? (
                              selectedVendorSubcategories.map((item, index) => (
                                <tr key={`${item.category_id}-${index}`}>
                                  <td>{index + 1}</td>
                                  <td>{getCategoryName(item)}</td>
                                  <td>
                                    {(item.subcategories || []).join(", ")}
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-danger"
                                      onClick={() =>
                                        removeVendorSubcategory(index)
                                      }
                                      disabled={saving}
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
                    </div>

                    <div className="col-12 account-detail-field">
                      <label className="account-detail-label">
                        Street Address <span className="text-danger">*</span>
                      </label>
                      <textarea
                        className="account-detail-input account-detail-textarea"
                        name="address"
                        value={form.address}
                        onChange={updateField}
                        required
                        disabled={saving}
                      />
                    </div>

                    {[
                      {
                        label: "City",
                        name: "city",
                        required: true,
                      },
                      {
                        label: "Postal Code",
                        name: "postal_code",
                        required: true,
                      },
                      {
                        label: "Country",
                        name: "country",
                        required: true,
                      },
                    ].map((field) => (
                      <div
                        className="col-md-6 account-detail-field"
                        key={field.name}
                      >
                        <label className="account-detail-label">
                          {field.label}{" "}
                          {field.required && (
                            <span className="text-danger">*</span>
                          )}
                        </label>
                        <input
                          className="account-detail-input"
                          name={field.name}
                          value={form[field.name]}
                          onChange={updateField}
                          required={field.required}
                          disabled={saving}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="requester-subsection-divider" />

                <div className="requester-subsection">
                  <h6 className="account-subsection-title">
                    2. Contact Information
                  </h6>

                  <div className="row account-detail-row">
                    {[
                      {
                        label: "Contact Person",
                        name: "pic_vendor",
                        required: true,
                      },
                      {
                        label: "Email",
                        name: "email",
                        type: "email",
                        required: true,
                      },
                      {
                        label: "Telephone / Nomor Telepon",
                        name: "phone",
                        required: true,
                      },
                      {
                        label: "Mobile Phone",
                        name: "mobile_phone",
                        required: true,
                      },
                      {
                        label: "Fax",
                        name: "fax",
                        required: false,
                      },
                    ].map((field) => (
                      <div
                        className="col-md-6 account-detail-field"
                        key={field.name}
                      >
                        <label className="account-detail-label">
                          {field.label}{" "}
                          {field.required && (
                            <span className="text-danger">*</span>
                          )}
                        </label>
                        <input
                          type={field.type || "text"}
                          className="account-detail-input"
                          name={field.name}
                          value={form[field.name]}
                          onChange={updateField}
                          required={field.required}
                          disabled={saving}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="requester-subsection-divider" />

                <div className="requester-subsection">
                  <h6 className="account-subsection-title">
                    3. Informasi Pajak dan Pembayaran
                  </h6>

                  <div className="row account-detail-row">
                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        NPWP <span className="text-danger">*</span>
                      </label>
                      <input
                        className="account-detail-input"
                        name="npwp"
                        value={form.npwp}
                        onChange={updateField}
                        required
                        disabled={saving}
                      />
                    </div>

                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        Due Date Payment <span className="text-danger">*</span>
                      </label>
                      <select
                        className="account-detail-input account-detail-select"
                        name="payment_term_id"
                        value={String(form.payment_term_id || "")}
                        onChange={updateField}
                        required
                        disabled={saving}
                      >
                        <option value="">Pilih due date payment</option>
                        {renderSelectOptions(paymentTerms)}
                      </select>
                    </div>

                    {isOtherSelected(paymentTerms, form.payment_term_id) && (
                      <div className="col-md-6 account-detail-field">
                        <label className="account-detail-label">
                          Payment Term Other{" "}
                          <span className="text-danger">*</span>
                        </label>
                        <input
                          className="account-detail-input"
                          name="payment_term_other"
                          value={form.payment_term_other}
                          onChange={updateField}
                          required
                          disabled={saving}
                        />
                      </div>
                    )}

                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        Order Currency <span className="text-danger">*</span>
                      </label>
                      <select
                        className="account-detail-input account-detail-select"
                        name="order_currency"
                        value={String(form.order_currency || "IDR")}
                        onChange={updateField}
                        required
                        disabled={saving}
                      >
                        <option value="IDR">IDR - Indonesian Rupiah</option>
                        <option value="USD">USD - US Dollar</option>
                        <option value="OTHER">OTHER - Currency Lainnya</option>
                      </select>
                    </div>

                    {form.order_currency === "OTHER" && (
                      <div className="col-md-6 account-detail-field">
                        <label className="account-detail-label">
                          Keterangan Currency Other{" "}
                          <span className="text-danger">*</span>
                        </label>
                        <input
                          className="account-detail-input"
                          name="order_currency_other"
                          value={form.order_currency_other}
                          onChange={updateField}
                          required
                          disabled={saving}
                        />
                      </div>
                    )}

                    <div className="col-md-6 account-detail-field">
                      <label className="account-detail-label">
                        Company Code / Purchasing Organization
                      </label>
                      <input
                        className="account-detail-input bg-light"
                        name="company_code_purch_org"
                        value={form.company_code_purch_org}
                        readOnly
                        disabled
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* =================================================
              02. DATA BANK
          ================================================= */}

          <div
            className={`account-section accordion-section ${
              openSections.bank ? "is-open" : ""
            }`}
          >
            {accordionHeader(
              "bank",
              "02",
              "Data Bank",
              "Informasi rekening bank vendor. Tambahkan rekening sesuai kebutuhan.",
            )}

            {openSections.bank && (
              <div className="accordion-content">
                <div className="bank-section-heading">
                  <div>
                    <p className="account-section-description">
                      Daftar rekening bank vendor.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="bank-add-button"
                    onClick={addBankAccount}
                    disabled={saving}
                  >
                    <span className="bank-add-icon">+</span>
                    Tambah Rekening
                  </button>
                </div>

                <div className="bank-account-list">
                  {bankAccounts.map((bank, index) => (
                    <div
                      className="bank-account-card"
                      key={bank.id ?? `new-bank-${index}`}
                    >
                      <div className="bank-card-heading">
                        <div className="bank-card-title-wrap">
                          <div className="bank-card-icon">
                            <span>▤</span>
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
                          disabled={saving || bankAccounts.length <= 1}
                        >
                          Hapus
                        </button>
                      </div>

                      <div className="bank-card-divider" />

                      <div className="row bank-fields-row">
                        {[
                          {
                            label: "Nama Bank",
                            field: "bank_name",
                            required: true,
                          },
                          {
                            label: "Nomor Rekening",
                            field: "rekening",
                            required: true,
                          },
                          {
                            label: "Nama Pemilik Rekening",
                            field: "benificiary",
                            required: true,
                          },
                          {
                            label: "SWIFT / BIC Code (Opsional)",
                            field: "swift_code",
                            required: false,
                          },
                        ].map((item) => (
                          <div
                            className="col-md-3 account-detail-field"
                            key={item.field}
                          >
                            <label className="account-detail-label">
                              {item.label}{" "}
                              {item.required && (
                                <span className="text-danger">*</span>
                              )}
                            </label>
                            <input
                              className="account-detail-input bank-input"
                              value={bank[item.field] || ""}
                              onChange={(event) =>
                                updateBankAccount(
                                  index,
                                  item.field,
                                  event.target.value,
                                )
                              }
                              required={item.required}
                              disabled={saving}
                            />
                          </div>
                        ))}
                      </div>

                      <div className="bank-card-divider" />

                      <div className="bank-document-section">
                        <label className="account-detail-label">
                          Dokumen Rekening Bank
                        </label>
                        <small className="text-muted d-block mb-2">
                          Format PDF, JPG, JPEG, atau PNG. Maksimal 10 MB per
                          file.
                        </small>

                        {bank.existing_documents?.filter(
                          (document) =>
                            !isDocumentMarkedForDeletion(document.id),
                        ).length > 0 && (
                          <div className="bank-existing-documents mb-3">
                            {bank.existing_documents.map(
                              (document, docIndex) => (
                                <div
                                  className="edit-vendor-existing-file"
                                  key={
                                    document.id ??
                                    document.file_path ??
                                    docIndex
                                  }
                                >
                                  <div className="edit-vendor-document-info">
                                    <div className="edit-vendor-document-icon">
                                      <span>▧</span>
                                    </div>

                                    <div className="edit-vendor-document-text">
                                      <span className="edit-vendor-document-name">
                                        {document.file_name ||
                                          document.file_path ||
                                          "Dokumen rekening"}
                                      </span>
                                      <span className="edit-vendor-document-status">
                                        Dokumen tersimpan
                                      </span>
                                    </div>
                                  </div>

                                  <div className="edit-vendor-document-actions">
                                    {document.file_path && (
                                      <a
                                        className="edit-vendor-view-document"
                                        href={documentUrl(document.file_path)}
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        Lihat
                                      </a>
                                    )}

                                    {isRequester && document.id != null && (
                                      <button
                                        type="button"
                                        className="edit-vendor-cancel-selected"
                                        onClick={() =>
                                          toggleDeleteDocument(document.id)
                                        }
                                        disabled={saving}
                                      >
                                        {isDocumentMarkedForDeletion(
                                          document.id,
                                        )
                                          ? "Batal Hapus"
                                          : "Hapus"}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ),
                            )}
                          </div>
                        )}

                        <input
                          type="file"
                          className="account-detail-input"
                          accept=".pdf,.jpg,.jpeg,.png"
                          multiple
                          disabled={saving}
                          onChange={(event) =>
                            handleBankDocumentsChange(event, index)
                          }
                        />

                        {(selectedBankDocuments[index] || []).length > 0 && (
                          <div className="edit-vendor-selected-file-list mt-2">
                            {selectedBankDocuments[index].map(
                              (file, fileIndex) => (
                                <div
                                  className="edit-vendor-selected-file"
                                  key={`${file.name}-${fileIndex}`}
                                >
                                  <div className="edit-vendor-selected-file-info">
                                    <span className="edit-vendor-selected-file-name">
                                      {file.name}
                                    </span>
                                    <span className="edit-vendor-selected-file-size">
                                      {(file.size / 1024).toFixed(1)} KB
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    className="edit-vendor-cancel-selected"
                                    onClick={() =>
                                      removeSelectedBankDocument(
                                        index,
                                        fileIndex,
                                      )
                                    }
                                    disabled={saving}
                                  >
                                    Hapus
                                  </button>
                                </div>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* =================================================
              03. ACCOUNTING
          ================================================= */}

          <div
            className={`account-section accordion-section ${
              openSections.accounting ? "is-open" : ""
            }`}
          >
            {accordionHeader(
              "accounting",
              "03",
              "Data Accounting",
              "Informasi accounting vendor. Perubahan akan ditinjau oleh Tim Accounting sesuai data yang diubah.",
            )}

            {openSections.accounting && (
              <div className="accordion-content">
                <div className="row account-detail-row">
                  <div className="col-md-6 account-detail-field">
                    <label className="account-detail-label">
                      Account Group
                    </label>

                    <select
                      className="account-detail-input account-detail-select"
                      name="account_group_id"
                      value={String(form.account_group_id || "")}
                      onChange={updateField}
                      disabled={saving}
                    >
                      <option value="">Pilih Account Group</option>
                      {renderSelectOptions(accountGroups)}
                    </select>

                    {isAccountGroupOther && (
                      <div className="mt-2">
                        <label className="account-detail-label">
                          Keterangan Account Group Other
                          <span className="text-danger"> *</span>
                        </label>

                        <input
                          type="text"
                          className="account-detail-input"
                          name="account_group_other"
                          value={form.account_group_other}
                          onChange={updateField}
                          placeholder="Masukkan keterangan Account Group"
                          required
                          disabled={saving}
                        />
                      </div>
                    )}
                  </div>

                  <div className="col-md-6 account-detail-field">
                    <label className="account-detail-label">
                      Recon Account
                    </label>

                    <select
                      className="account-detail-input account-detail-select"
                      name="recon_account_id"
                      value={String(form.recon_account_id || "")}
                      onChange={updateField}
                      disabled={saving}
                    >
                      <option value="">Pilih Recon Account</option>
                      {renderSelectOptions(reconAccounts)}
                    </select>

                    {isReconAccountOther && (
                      <div className="mt-2">
                        <label className="account-detail-label">
                          Keterangan Recon Account Other
                          <span className="text-danger"> *</span>
                        </label>

                        <input
                          type="text"
                          className="account-detail-input"
                          name="recon_account_other"
                          value={form.recon_account_other}
                          onChange={updateField}
                          placeholder="Masukkan keterangan Recon Account"
                          required
                          disabled={saving}
                        />
                      </div>
                    )}
                  </div>
                  <div className="col-md-6 account-detail-field">
                    <label className="account-detail-label">
                      Payment Method
                    </label>
                    <input
                      className="account-detail-input"
                      name="payment_method"
                      value={form.payment_method}
                      onChange={updateField}
                      placeholder="Contoh: Transfer"
                      disabled={saving}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* =================================================
              04. TAX
          ================================================= */}

          <div
            className={`account-section accordion-section ${
              openSections.tax ? "is-open" : ""
            }`}
          >
            {accordionHeader(
              "tax",
              "04",
              "Data Tax",
              "Perubahan data pajak akan ditinjau oleh Tim Tax sesuai data yang diubah.",
            )}

            {openSections.tax && (
              <div className="accordion-content">
                <div className="row account-detail-row">
                  <div className="col-12 account-detail-field">
                    <label className="account-detail-label">
                      Withholding Tax
                    </label>

                    {withholdingTaxes.length > 0 ? (
                      <div className="withholding-tax-grid">
                        {withholdingTaxes.map((tax) => {
                          const taxId = String(tax.id);
                          const selectedIds = (
                            form.withholding_tax_ids || []
                          ).map(String);

                          const checked = selectedIds.includes(taxId);

                          return (
                            <label
                              key={tax.id}
                              className={`withholding-tax-option ${
                                checked ? "selected" : ""
                              }`}
                              style={{ cursor: "pointer" }}
                            >
                              <input
                                type="checkbox"
                                className="withholding-tax-checkbox"
                                checked={checked}
                                disabled={saving}
                                onChange={() => {
                                  setForm((previous) => {
                                    const currentIds = (
                                      previous.withholding_tax_ids || []
                                    ).map(String);

                                    const nextIds = currentIds.includes(taxId)
                                      ? currentIds.filter(
                                          (value) => value !== taxId,
                                        )
                                      : [...currentIds, taxId];

                                    return {
                                      ...previous,
                                      withholding_tax_ids: nextIds,
                                    };
                                  });
                                }}
                              />

                              <span className="withholding-tax-name">
                                {tax.code ? `${tax.code} - ` : ""}
                                {tax.name ?? tax.description ?? `Tax ${tax.id}`}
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
                        Data master Withholding Tax belum tersedia atau gagal
                        dimuat.
                      </div>
                    )}

                    <small className="withholding-tax-count">
                      {(form.withholding_tax_ids || []).length} jenis pajak
                      dipilih
                    </small>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* =================================================
              05. DOKUMEN VENDOR
          ================================================= */}

          <div
            className={`account-document-section accordion-section ${
              openSections.documents ? "is-open" : ""
            }`}
          >
            {accordionHeader(
              "documents",
              "05",
              "Dokumen Vendor",
              "Lihat dokumen yang tersimpan atau upload beberapa file sekaligus.",
            )}

            {openSections.documents && (
              <div className="accordion-content">
                <div className="vendor-document-display-section">
                  {DOCUMENT_TYPES.map((type) => {
                    const existingDocuments = (vendor?.documents || []).filter(
                      (document) =>
                        String(document.document_type || "").toUpperCase() ===
                        type.value,
                    );

                    const selectedFiles =
                      selectedVendorDocuments[type.value] || [];

                    return (
                      <div
                        className="vendor-document-upload-item"
                        key={type.value}
                      >
                        <div className="vendor-document-upload-heading">
                          <div>
                            <strong>{type.label}</strong>
                            <small>
                              {existingDocuments.length > 0
                                ? `${existingDocuments.length} dokumen tersimpan`
                                : "Belum ada dokumen tersimpan"}
                            </small>
                          </div>

                          <label className="vendor-document-upload-button">
                            + Upload
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png"
                              multiple
                              hidden
                              disabled={saving}
                              onChange={(event) =>
                                handleVendorDocumentsChange(event, type.value)
                              }
                            />
                          </label>
                        </div>

                        {existingDocuments
                          .filter(
                            (document) =>
                              !isDocumentMarkedForDeletion(document.id),
                          )
                          .map((document, index) => {
                            const path =
                              document.file_path ||
                              document.path ||
                              document.file_url;

                            return (
                              <div
                                className="vendor-document-file-row"
                                key={document.id ?? `${type.value}-${index}`}
                              >
                                <span>
                                  {document.original_name ||
                                    document.file_name ||
                                    document.document_name ||
                                    path ||
                                    "Dokumen tersimpan"}
                                </span>

                                <div className="edit-vendor-document-actions">
                                  {path && (
                                    <a
                                      className="edit-vendor-view-document"
                                      href={documentUrl(path)}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      Lihat
                                    </a>
                                  )}

                                  {isRequester && document.id != null && (
                                    <button
                                      type="button"
                                      className="edit-vendor-cancel-selected"
                                      onClick={() =>
                                        toggleDeleteDocument(document.id)
                                      }
                                      disabled={saving}
                                    >
                                      {isDocumentMarkedForDeletion(document.id)
                                        ? "Batal Hapus"
                                        : "Hapus"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                        {selectedFiles.map((file, fileIndex) => (
                          <div
                            className="vendor-document-file-row vendor-document-new-file"
                            key={`${file.name}-${file.size}-${file.lastModified}-${fileIndex}`}
                          >
                            <div className="edit-vendor-selected-file-info">
                              <span className="edit-vendor-selected-file-name">
                                {file.name}
                              </span>

                              <span className="edit-vendor-selected-file-size">
                                {(file.size / 1024).toFixed(1)} KB
                              </span>
                            </div>

                            <button
                              type="button"
                              className="edit-vendor-cancel-selected"
                              onClick={() =>
                                removeSelectedVendorDocument(
                                  type.value,
                                  fileIndex,
                                )
                              }
                              disabled={saving}
                              title="Batalkan upload file"
                              aria-label={`Batalkan upload ${file.name}`}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>

                <small className="text-muted d-block mt-2">
                  Format PDF, JPG, JPEG, atau PNG. Maksimal 10 MB per file. Kamu
                  dapat memilih beberapa file sekaligus.
                </small>
              </div>
            )}
          </div>

          {/* =================================================
              ACTION BUTTONS
          ================================================= */}

          <div className="d-flex justify-content-end gap-2 mt-4 mb-3">
            <button
              type="button"
              className="btn btn-light border"
              onClick={() => navigate(-1)}
              disabled={saving}
            >
              Batal
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={confirmSave}
              disabled={saving}
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>

        {/* =================================================
            MODAL TAMBAH KATEGORI
        ================================================= */}

        {categoryModalOpen && (
          <div
            className="vendor-alert-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeCategoryModal();
              }
            }}
          >
            <div
              className="vendor-alert-modal"
              role="dialog"
              aria-modal="true"
              style={{
                width: "min(560px, calc(100% - 32px))",
                maxWidth: "560px",
                textAlign: "left",
                padding: "28px",
              }}
            >
              <h5 className="mb-2">Tambah Kategori Vendor</h5>
              <p className="text-muted mb-4">
                Pilih kategori utama dan satu atau beberapa subkategori.
              </p>

              <div className="mb-3">
                <label className="account-detail-label">
                  Kategori Utama <span className="text-danger">*</span>
                </label>

                <select
                  className="account-detail-input account-detail-select"
                  value={selectedCategoryId}
                  onChange={(event) => handleCategoryChange(event.target.value)}
                  disabled={saving}
                >
                  <option value="">Pilih Kategori</option>
                  {renderSelectOptions(categories)}
                </select>
              </div>

              {selectedCategory && approvalLayers.length > 0 && (
                <div className="mb-3">
                  <label className="account-detail-label">Approval Layer</label>

                  <div className="border rounded p-3 bg-light">
                    {approvalLayers.map((layer, index) => (
                      <div
                        key={layer.id ?? index}
                        className="d-flex align-items-center gap-2 mb-1"
                      >
                        <span className="badge bg-secondary">
                          Level {layer.level ?? index + 1}
                        </span>

                        <span>
                          {layer.name ||
                            layer.approval_name ||
                            layer.role ||
                            layer.position ||
                            `Approval ${index + 1}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isCategoryOther && (
                <div className="mb-3">
                  <label className="account-detail-label">
                    Keterangan Kategori Other{" "}
                    <span className="text-danger">*</span>
                  </label>

                  <input
                    className="account-detail-input"
                    value={categoryOther}
                    onChange={(event) => setCategoryOther(event.target.value)}
                    placeholder="Tuliskan nama kategori lainnya"
                    disabled={saving}
                  />
                </div>
              )}

              <div className="mb-3">
                <label className="account-detail-label d-block mb-2">
                  Subkategori <span className="text-danger">*</span>
                </label>

                <div className="d-flex gap-4 flex-wrap">
                  {["Material", "Jasa"].map((subcategory) => (
                    <label
                      key={subcategory}
                      className="form-check-label d-flex align-items-center gap-2"
                      style={{
                        cursor: "pointer",
                        fontSize: "13px",
                      }}
                    >
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={selectedSubcategories.includes(subcategory)}
                        onChange={() => handleSubcategoryChange(subcategory)}
                        disabled={saving}
                      />
                      <span>{subcategory}</span>
                    </label>
                  ))}
                </div>
              </div>

              {categoryError && (
                <div className="alert alert-danger py-2">{categoryError}</div>
              )}

              <div className="d-flex justify-content-end gap-2 mt-4">
                <button
                  type="button"
                  className="btn btn-light border"
                  onClick={closeCategoryModal}
                  disabled={saving}
                >
                  Batal
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={addVendorSubcategory}
                  disabled={saving}
                >
                  Tambahkan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =================================================
            ALERT MODAL
        ================================================= */}

        {alertModal.show && (
          <div
            className="vendor-alert-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeAlert();
              }
            }}
          >
            <div
              className={`vendor-alert-modal ${alertModal.type}`}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="vendor-alert-title"
            >
              <div className={`vendor-alert-icon ${alertModal.type}`}>
                {alertModal.type === "success" && <span>✓</span>}
                {alertModal.type === "error" && <span>!</span>}
                {alertModal.type === "warning" && <span>!</span>}
                {(alertModal.type === "confirm_npwp" ||
                  alertModal.type === "confirm_save") && <span>!</span>}
              </div>

              <h5 id="vendor-alert-title">{alertModal.title}</h5>

              <p style={{ whiteSpace: "pre-line" }}>{alertModal.message}</p>

              {alertModal.type === "confirm_npwp" ? (
                <div className="vendor-alert-actions">
                  <button
                    type="button"
                    className="vendor-alert-cancel"
                    onClick={() =>
                      setAlertModal((previous) => ({
                        ...previous,
                        show: false,
                      }))
                    }
                  >
                    Tidak
                  </button>

                  <button
                    type="button"
                    className="vendor-alert-confirm"
                    onClick={() => {
                      setAlertModal((previous) => ({
                        ...previous,
                        show: false,
                      }));
                      navigate("/vendors/add/new");
                    }}
                  >
                    Ya, Lanjutkan
                  </button>
                </div>
              ) : alertModal.type === "confirm_save" ? (
                <div className="vendor-alert-actions">
                  <button
                    type="button"
                    className="vendor-alert-cancel"
                    onClick={closeAlert}
                    disabled={saving}
                  >
                    Batal
                  </button>

                  <button
                    type="button"
                    className="vendor-alert-confirm"
                    disabled={saving}
                    onClick={() => {
                      setAlertModal((previous) => ({
                        ...previous,
                        show: false,
                      }));

                      handleSubmit({
                        preventDefault: () => {},
                      });
                    }}
                  >
                    Ya, Simpan
                  </button>
                </div>
              ) : (
                <button type="button" onClick={closeAlert}>
                  Mengerti
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default EditVendor;
