import React, { useState, useRef, useEffect, useMemo } from 'react';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiRequest } from '../../utils/api';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';

//Dropdown
function CustomDropdown({
  value,
  onChange,
  options = [],
  style = {},
  selectStyle = {},
  arrowColor = '#1a3e2b',
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (val) => {
    onChange(val);
    setIsOpen(false);
  };

  const matchedOpt = options.find((opt) =>
    typeof opt === 'object' ? opt.value === value : opt === value
  );
  const displayLabel = matchedOpt
    ? typeof matchedOpt === 'object'
      ? matchedOpt.label
      : matchedOpt
    : typeof value === 'object'
      ? value?.label
      : value || 'Pilih opsi';

  return (
    <div
      ref={containerRef}
      className={`custom-dropdown-container ${className}`}
      style={{ position: 'relative', userSelect: 'none', ...style }}
    >
      <div
        // Tombol untuk membuka dan menutup dropdown
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          boxSizing: 'border-box',
          ...selectStyle,
          borderColor: isOpen ? '#23573c' : (selectStyle.borderColor || '#23573c'),
          boxShadow: isOpen ? '0 0 0 3px rgba(35, 87, 60, 0.15)' : 'none'
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {displayLabel}
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke={arrowColor}
          strokeWidth="2.5"
          style={{
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
            flexShrink: 0,
            marginLeft: '8px'
          }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>

      {isOpen && (
        <div
          className="custom-dropdown-menu"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            backgroundColor: '#ffffff',
            border: '1px solid #23573c',
            borderRadius: '10px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15)',
            zIndex: 9999,
            maxHeight: '220px',
            overflowY: 'auto',
            padding: 0
          }}
        >
          {options.map((opt, idx) => {
            const optVal = typeof opt === 'object' ? opt.value : opt;
            const optLabel = typeof opt === 'object' ? opt.label : opt;
            const isSelected = optVal === value;
            const isFirst = idx === 0;
            const isLast = idx === options.length - 1;

            return (
              <div
                key={idx}
                onClick={() => handleSelect(optVal)}
                className="custom-dropdown-item"
                style={{
                  padding: '10px 14px',
                  fontSize: '13px',
                  fontWeight: isSelected ? '700' : '500',
                  color: isSelected ? '#ffffff' : '#1e293b',
                  backgroundColor: isSelected ? '#23573c' : 'transparent',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease, color 0.15s ease',
                  borderTopLeftRadius: isFirst ? '9px' : '0', borderTopRightRadius: isFirst ? '9px' : '0', borderBottomLeftRadius: isLast ? '9px' : '0',      borderBottomRightRadius: isLast ? '9px' : '0'
                }}
              >
                {optLabel}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const STATUS_OPTIONS = [
  'Semua Status',
  'Tersedia',
  'Stok Menipis',
  'Habis',
  'Nonaktif'
];

// Nilai awal form data
const INITIAL_FORM_DATA = {
  nama: '',
  jenisId: '',
  hpp: '',
  hargaJual: '',
  stok: '',
  cover: null,
  coverFile: null,
};

const INITIAL_FORM_ERRORS = {
  nama: '',
  kategori: '',
  hpp: '',
  hargaJual: '',
  stok: '',
  cover: ''
};

const getStokTersedia = (item) => {
  if (item.stokTersedia !== undefined && item.stokTersedia !== null) {
    return Number(item.stokTersedia);
  }
  const fisik = Number(item.stokFisik !== undefined ? item.stokFisik : item.stok || 0);
  const reserved = Number(item.stokReserved || 0);
  return Math.max(0, fisik - reserved);
};

export default function DataModul() {
  const fileInputRef = useRef(null);

  // Data Modul & Jenis Modul dari API
  const [modulList, setModulList] = useState([]);
  const [jenisList, setJenisList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Search dan Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKategori, setSelectedKategori] = useState('Semua Jenis');
  const [selectedStatus, setSelectedStatus] = useState('Semua Status');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Modal Tambah dan Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingModul, setEditingModul] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [formErrors, setFormErrors] = useState(INITIAL_FORM_ERRORS);

  // Konfirmasi Hapus & Nonaktif
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [statusConfirmModul, setStatusConfirmModul] = useState(null);

  // Sidebar Responsif
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Notifikasi
  const [notification, setNotification] = useState(null);
  const notifTimerRef = useRef(null);

  const showNotification = (message, type = 'success') => {
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    setNotification({ message, type });
    notifTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      setIsLoading(true);
      try {
        const [modulRes, jenisRes] = await Promise.all([
          apiRequest('/api/modul'),
          apiRequest('/api/jenis-modul'),
        ]);
        if (!isMounted) return;
        setModulList(Array.isArray(modulRes?.data) ? modulRes.data : []);
        setJenisList(Array.isArray(jenisRes?.data) ? jenisRes.data : []);
      } catch (err) {
        if (!isMounted) return;
        showNotification(err.message || 'Gagal memuat data modul.', 'error');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    };
  }, []);

  const jenisFilterOptions = useMemo(() => {
    return [
      { value: 'Semua Jenis', label: 'Semua Jenis' },
      ...jenisList.map((j) => ({ value: j.id, label: j.nama })),
    ];
  }, [jenisList]);

  const jenisFormOptions = useMemo(() => {
    return jenisList.map((j) => ({ value: j.id, label: j.nama }));
  }, [jenisList]);

  // Validasi rupiah pada HPP dan harga jual
  const formatNumberDots = (val) => {
    if (!val && val !== 0) return '';
    const raw = String(val).replace(/\D/g, '');
    if (!raw) return '';
    return new Intl.NumberFormat('id-ID').format(raw);
  };

  const parseNumberOnly = (val) => {
    return Number(String(val).replace(/\D/g, '')) || 0;
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  // Unggah file foto modul
  const handleFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      // Validasi format file
      const validTypes = ['image/jpeg', 'image/png', 'image/jpg'];
      if (!validTypes.includes(file.type)) {
        setFormErrors(prev => ({
          ...prev,
          cover: 'Format file harus JPG, JPEG, atau PNG'
        }));
        showNotification('Format file harus JPG, JPEG, atau PNG', 'error');
        e.target.value = '';
        return;
      }

      // Validasi ukuran foto maksimal 2MB
      if (file.size > 2 * 1024 * 1024) {
        setFormErrors(prev => ({
          ...prev,
          cover: 'Ukuran foto maksimal 2MB'
        }));
        showNotification('Ukuran foto maksimal 2MB', 'error');
        e.target.value = '';
        return;
      }

      if (formData.cover && formData.cover.startsWith('blob:')) {
        URL.revokeObjectURL(formData.cover);
      }
      const imageUrl = URL.createObjectURL(file);
      setFormData(prev => ({
        ...prev,
        cover: imageUrl,
        coverFile: file
      }));
      setFormErrors(prev => ({ ...prev, cover: '' }));
      e.target.value = '';
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors(prev => ({ ...prev, [field]: '' }));
    }
    if (field === 'jenisId' && formErrors.kategori) {
      setFormErrors(prev => ({ ...prev, kategori: '' }));
    }
  };

  // Validasi nominal Rupiah
  const handlePriceBlur = (field) => {
    const raw = parseNumberOnly(formData[field]);
    if (formData[field] !== '' && formData[field] !== null && formData[field] !== undefined) {
      if (raw > 0 && raw < 1000) {
        setFormErrors(prev => ({
          ...prev,
          [field]: 'Nominal rupiah tidak valid'
        }));
      }
    }
  };

  // Modal Tambah Modul
  const handleOpenAdd = () => {
    setEditingModul(null);
    setFormErrors(INITIAL_FORM_ERRORS);
    setFormData({
      ...INITIAL_FORM_DATA,
      jenisId: jenisList[0]?.id || '',
    });
    setIsModalOpen(true);
  };

  // Modal Edit Modul
  const handleOpenEdit = (modul) => {
    setEditingModul(modul);
    setFormErrors(INITIAL_FORM_ERRORS);
    setFormData({
      nama: modul.nama || modul.judul_modul || '',
      jenisId: modul.jenis_id || jenisList.find(j => j.nama === modul.kategori)?.id || '',
      hpp: modul.hpp ? formatNumberDots(modul.hpp) : '',
      hargaJual: modul.hargaJual ? formatNumberDots(modul.hargaJual) : '',
      stok: modul.stokFisik !== undefined ? modul.stokFisik : (modul.stok !== undefined ? modul.stok : ''),
      cover: modul.cover || null,
      coverFile: null,
    });
    setIsModalOpen(true);
  };

  // Tutup Modal Tambah dan Edit
  const handleCloseModal = () => {
    if (isSubmitting) return;
    if (formData.cover && formData.cover.startsWith('blob:')) {
      URL.revokeObjectURL(formData.cover);
    }
    setIsModalOpen(false);
    setEditingModul(null);
    setFormErrors(INITIAL_FORM_ERRORS);
    setFormData(INITIAL_FORM_DATA);
  };

  // Modal Hapus Modul
  const handleRequestDelete = (id) => {
    setDeleteConfirmId(id);
  };

  const handleConfirmDelete = async () => {
    if (deleteConfirmId === null || deleteConfirmId === undefined || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/api/modul/${deleteConfirmId}`, {
        method: 'DELETE',
      });
      setModulList(prev => prev.filter(item => item.id !== deleteConfirmId));
      setDeleteConfirmId(null);
      showNotification(res?.message || 'Modul berhasil dihapus!', 'success');
    } catch (err) {
      setDeleteConfirmId(null);
      showNotification(err.message || 'Gagal menghapus modul.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Batalkan hapus modul
  const handleCancelDelete = () => {
    if (isSubmitting) return;
    setDeleteConfirmId(null);
  };

  // Modal Nonaktifkan / Aktifkan Modul
  const handleRequestToggleStatus = (modul) => {
    setStatusConfirmModul(modul);
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusConfirmModul || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const nextActive = !isModulActive(statusConfirmModul);
      const res = await apiRequest(`/api/modul/${statusConfirmModul.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextActive }),
      });
      if (res?.data) {
        setModulList(prev =>
          prev.map(item => (item.id === statusConfirmModul.id ? res.data : item))
        );
      }
      setStatusConfirmModul(null);
      showNotification(
        res?.message || (nextActive ? 'Modul berhasil diaktifkan kembali!' : 'Modul berhasil dinonaktifkan!'),
        'success'
      );
    } catch (err) {
      setStatusConfirmModul(null);
      showNotification(err.message || 'Gagal mengubah status modul.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelToggleStatus = () => {
    if (isSubmitting) return;
    setStatusConfirmModul(null);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const errors = {};
    if (!formData.nama || !formData.nama.trim()) {
      errors.nama = 'Judul modul wajib diisi';
    }
    if (!formData.jenisId) {
      errors.kategori = 'Jenis modul wajib dipilih';
    }

    // Validasi nominal Rupiah pada HPP dan Harga Jual
    const validatePrice = (val, label) => {
      const num = parseNumberOnly(val);
      if (val === '' || val === null || val === undefined) {
        return `${label} wajib diisi`;
      }
      if (num < 1000) {
        return 'Nominal rupiah tidak valid';
      }
      if (num > 2147483647) {
        return `${label} maksimal Rp 2.147.483.647`;
      }
      return '';
    };

    const hppErr = validatePrice(formData.hpp, 'HPP');
    if (hppErr) errors.hpp = hppErr;

    const hargaErr = validatePrice(formData.hargaJual, 'Harga jual');
    if (hargaErr) errors.hargaJual = hargaErr;

    if (!editingModul) {
      const stokNum = Number(formData.stok);
      if (formData.stok === '' || formData.stok === null || formData.stok === undefined) {
        errors.stok = 'Stok modul wajib diisi';
      } else if (!Number.isInteger(stokNum) || stokNum < 0 || stokNum > 2147483647) {
        errors.stok = 'Stok modul harus berupa bilangan bulat 0–2.147.483.647';
      }
    }
    if (!formData.cover && !formData.coverFile) {
      errors.cover = 'Foto modul wajib diunggah';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setFormErrors(INITIAL_FORM_ERRORS);

    const hppNum = parseNumberOnly(formData.hpp);
    const hargaNum = parseNumberOnly(formData.hargaJual);

    const payload = new FormData();
    payload.append('judul_modul', formData.nama.trim());
    payload.append('jenis_id', String(formData.jenisId));
    payload.append('hpp', String(hppNum));
    payload.append('harga_jual', String(hargaNum));
    if (!editingModul) {
      payload.append('stok_fisik', String(Number(formData.stok)));
    }
    if (formData.coverFile) {
      payload.append('cover', formData.coverFile);
    }

    setIsSubmitting(true);
    try {
      if (editingModul) {
        const res = await apiRequest(`/api/modul/${editingModul.id}`, {
          method: 'PUT',
          body: payload,
        });
        if (res?.data) {
          setModulList(prev =>
            prev.map(item => (item.id === editingModul.id ? res.data : item))
          );
        }
        if (formData.cover && formData.cover.startsWith('blob:')) {
          URL.revokeObjectURL(formData.cover);
        }
        setIsModalOpen(false);
        setEditingModul(null);
        setFormData(INITIAL_FORM_DATA);
        showNotification(res?.message || 'Modul berhasil diperbarui!', 'success');
      } else {
        const res = await apiRequest('/api/modul', {
          method: 'POST',
          body: payload,
        });
        if (res?.data) {
          const nextLength = modulList.length + 1;
          setModulList(prev => [...prev, res.data]);
          if (
            !searchTerm.trim() &&
            selectedKategori === 'Semua Jenis' &&
            selectedStatus === 'Semua Status'
          ) {
            setCurrentPage(Math.ceil(nextLength / itemsPerPage) || 1);
          }
        }
        if (formData.cover && formData.cover.startsWith('blob:')) {
          URL.revokeObjectURL(formData.cover);
        }
        setIsModalOpen(false);
        setEditingModul(null);
        setFormData(INITIAL_FORM_DATA);
        showNotification(res?.message || 'Modul berhasil ditambahkan!', 'success');
      }
    } catch (err) {
      if (err.field) {
        setFormErrors(prev => ({ ...prev, [err.field]: err.message }));
      } else {
        showNotification(err.message || 'Gagal menyimpan data modul.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isModulActive = (item) => {
    if (item?.isActive !== undefined) return Boolean(item.isActive);
    if (item?.is_active !== undefined) return Boolean(Number(item.is_active));
    return true;
  };

  // Helper status dinamis berdasarkan status aktif & ketersediaan stok
  const getDynamicStatus = (item) => {
    if (!isModulActive(item)) return 'Nonaktif';
    const tersedia = getStokTersedia(item);
    if (tersedia === 0) return 'Habis';
    if (tersedia <= 5) return 'Stok Menipis';
    return item.status || 'Tersedia';
  };

  // Filter data modul berdasarkan pencarian, kategori, dan status
  const filteredList = modulList.filter(item => {
    const matchSearch = (item.nama || item.judul_modul || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchKategori =
      selectedKategori === 'Semua Jenis' ||
      Number(item.jenis_id) === Number(selectedKategori);
    const matchStatus = selectedStatus === 'Semua Status' || getDynamicStatus(item) === selectedStatus;
    return matchSearch && matchKategori && matchStatus;
  });

  // Pagination (1-10)
  const totalPages = Math.ceil(filteredList.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const paginatedList = filteredList.slice(startIndex, startIndex + itemsPerPage);

  // Validasi Format Rupiah
  const formatRupiah = (number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(number);
  };

  return (
    <div style={styles.layoutContainer}>
      {/* Sidebar */}
      <Sidebar
        activeMenu="Data Modul"
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      <div style={styles.mainWrapper}>
        {/* Navbar */}
        <Navbar
          title="Data Modul"
          onToggleSidebar={() => setIsMobileSidebarOpen(prev => !prev)}
        />

        <main style={styles.contentBody}>
          {/* Notifikasi */}
          {notification && (
            <div
              className="toast-responsive"
              style={{
                ...styles.toast,
                backgroundColor: notification.type === 'success' ? '#23573c' : '#dc2626'
              }}
            >
              {notification.type === 'success' ? (
                <CheckCircleOutlinedIcon sx={{ fontSize: 20 }} />
              ) : (
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 20 }} />
              )}
              <span>{notification.message}</span>
            </div>
          )}

          {/* Filter */}
          <div className="filter-card-responsive" style={styles.filterCard}>
            <div className="filter-left-responsive" style={styles.filterLeft}>
              {/* Search Bar */}
              <div className="search-wrapper-responsive" style={styles.searchWrapper}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5b7566" strokeWidth="2" style={styles.searchIcon}>
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  placeholder="Cari judul modul..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="search-input-responsive"
                  style={styles.searchInput}
                />
              </div>

              {/* Dropdown */}
              <CustomDropdown
                value={selectedKategori}
                onChange={(val) => {
                  setSelectedKategori(val);
                  setCurrentPage(1);
                }}
                options={jenisFilterOptions}
                className="select-wrapper-responsive"
                style={{ width: '180px' }}
                selectStyle={styles.customSelect}
                arrowColor="#1a3e2b"
              />

              <CustomDropdown
                value={selectedStatus}
                onChange={(val) => {
                  setSelectedStatus(val);
                  setCurrentPage(1);
                }}
                options={STATUS_OPTIONS}
                className="select-wrapper-responsive"
                style={{ width: '160px' }}
                selectStyle={styles.customSelect}
                arrowColor="#1a3e2b"
              />
            </div>

            {/* Tombol Tambah */}
            <button onClick={handleOpenAdd} className="btn-add-responsive btn-primary-green" style={styles.btnAdd}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Tambah Modul</span>
            </button>
          </div>

          {/* Data Table */}
          <div style={styles.tableContainer}>
            <div style={styles.tableResponsive}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.tableHeaderRow}>
                    <th style={{ ...styles.th, width: '48px', textAlign: 'center' }}>NO</th>
                    <th style={{ ...styles.th, width: '70px', textAlign: 'center' }}>FOTO</th>
                    <th style={styles.th}>JUDUL MODUL</th>
                    <th style={styles.th}>JENIS</th>
                    <th style={styles.th}>HPP</th>
                    <th style={styles.th}>HARGA JUAL</th>
                    <th style={styles.th}>STOK MODUL</th>
                    <th style={styles.th}>STATUS</th>
                    <th style={{ ...styles.th, textAlign: 'center' }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                        Memuat data modul...
                      </td>
                    </tr>
                  ) : paginatedList.map((item, index) => {
                    const rowNumber = startIndex + index + 1;
                    return (
                      <tr key={item.id} style={styles.tr}>
                        {/* NO */}
                        <td style={{ ...styles.td, textAlign: 'center', fontWeight: '600', color: '#64748b' }}>
                          {rowNumber}
                        </td>

                        {/* FOTO */}
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          {item.cover ? (
                            <img
                              src={item.cover}
                              alt={item.nama || "Cover Modul"}
                              style={styles.coverThumb}
                            />
                          ) : (
                            <div style={{ ...styles.coverThumb, backgroundColor: '#ebf2ed', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#5b7566', fontSize: '10px', fontWeight: '600' }}>
                              No Img
                            </div>
                          )}
                        </td>

                        {/* Judul Modul */}
                        <td style={styles.td}>
                          <div style={styles.namaModulOnly}>{item.nama}</div>
                        </td>

                        {/* Jenis */}
                        <td style={styles.td}>
                          <div style={styles.jenisTextPlainBold}>{item.kategori}</div>
                        </td>

                        {/* HPP */}
                        <td style={styles.td}>
                          <div style={styles.priceHighlight}>{formatRupiah(item.hpp)}</div>
                        </td>

                        {/* Harga Jual */}
                        <td style={styles.td}>
                          <div style={styles.priceHighlight}>{formatRupiah(item.hargaJual)}</div>
                        </td>

                        {/* Stok Modul */}
                        <td style={styles.td}>
                          <div>
                            <span style={styles.stokValue}>{item.stokFisik !== undefined ? item.stokFisik : item.stok}</span>
                            <span style={{ fontSize: '11px', color: getStokTersedia(item) > 0 ? '#16a34a' : '#dc2626', display: 'block', marginTop: '2px', whiteSpace: 'nowrap' }}>
                              Tersedia: {getStokTersedia(item)}
                              {Boolean(item.stokReserved) && (
                                <span style={{ color: '#d97706', fontWeight: '600', marginLeft: '4px' }}>
                                  ({item.stokReserved} dipesan)
                                </span>
                              )}
                            </span>
                          </div>
                        </td>

                        {/* Status */}
                        <td style={styles.td}>
                          {getDynamicStatus(item) === 'Nonaktif' ? (
                            <span style={styles.statusNonaktifNoDot}>Nonaktif</span>
                          ) : getDynamicStatus(item) === 'Habis' ? (
                            <span style={styles.statusHabisNoDot}>Habis</span>
                          ) : getDynamicStatus(item) === 'Stok Menipis' ? (
                            <span style={styles.statusMenipisNoDot}>Stok Menipis</span>
                          ) : (
                            <span style={styles.statusTersediaNoDot}>Tersedia</span>
                          )}
                        </td>

                        {/* Action Buttons */}
                        <td style={{ ...styles.td, textAlign: 'center' }}>
                          <div style={styles.actionFlex}>
                            <button
                              onClick={() => handleOpenEdit(item)}
                              title="Edit Modul"
                              className="btn-action-edit"
                              style={styles.btnActionEdit}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </button>
                            <button
                              onClick={() => handleRequestToggleStatus(item)}
                              title={isModulActive(item) ? 'Nonaktifkan Modul' : 'Aktifkan Modul'}
                              style={isModulActive(item) ? styles.btnActionDeactivate : styles.btnActionActivate}
                            >
                              {isModulActive(item) ? (
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                                  <line x1="1" y1="1" x2="23" y2="23" />
                                </svg>
                              ) : (
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                              )}
                            </button>
                            <button
                              onClick={() => handleRequestDelete(item.id)}
                              title="Hapus Modul"
                              className="btn-action-delete"
                              style={styles.btnActionDelete}
                            >
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {!isLoading && filteredList.length === 0 && (
                    <tr>
                      <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                        {searchTerm || selectedKategori !== 'Semua Jenis' || selectedStatus !== 'Semua Status'
                          ? 'Tidak ada data modul yang sesuai dengan pencarian.'
                          : 'Belum ada data modul.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="pagination-responsive" style={styles.paginationRow}>
              <div style={styles.pageInfoPlain}>
                {filteredList.length > 0 ? startIndex + 1 : 0} - {Math.min(startIndex + itemsPerPage, filteredList.length)} dari {filteredList.length}
              </div>
              <div style={styles.pageButtons}>
                <button
                  disabled={safeCurrentPage === 1}
                  onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
                  className="btn-page-arrow"
                  style={{
                    ...styles.btnPageArrowWhite,
                    opacity: safeCurrentPage === 1 ? 0.4 : 1,
                    cursor: safeCurrentPage === 1 ? 'not-allowed' : 'pointer'
                  }}
                >
                  &lt;
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                  <button
                    key={num}
                    onClick={() => setCurrentPage(num)}
                    className={`btn-page-num ${safeCurrentPage === num ? 'active' : ''}`}
                    style={safeCurrentPage === num ? styles.btnPageNumGreen : styles.btnPageNumWhite}
                  >
                    {num}
                  </button>
                ))}
                <button
                  disabled={safeCurrentPage === totalPages}
                  onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
                  className="btn-page-arrow"
                  style={{
                    ...styles.btnPageArrowWhite,
                    opacity: safeCurrentPage === totalPages ? 0.4 : 1,
                    cursor: safeCurrentPage === totalPages ? 'not-allowed' : 'pointer'
                  }}
                >
                  &gt;
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Modal Tambah dan Edit */}
      {isModalOpen && (
        <div style={styles.modalOverlay} onClick={handleCloseModal}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                {editingModul ? 'Edit Modul' : 'Tambah Modul'}
              </h2>
            </div>

            <form noValidate onSubmit={handleSave} style={styles.modalFormWrapper}>
              <div style={styles.modalFormBody}>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />

                {/* Judul Modul */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Judul Modul</label>
                  <input
                    type="text"
                    value={formData.nama}
                    onChange={(e) => handleInputChange('nama', e.target.value)}
                    placeholder="Masukkan judul modul"
                    style={{
                      ...styles.modalInput,
                      borderColor: formErrors.nama ? '#ef4444' : '#23573c'
                    }}
                  />
                  {formErrors.nama && (
                    <span style={styles.errorText}>{formErrors.nama}</span>
                  )}
                </div>

                {/* Jenis */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Jenis</label>
                  <CustomDropdown
                    value={formData.jenisId}
                    onChange={(val) => handleInputChange('jenisId', val)}
                    options={jenisFormOptions}
                    selectStyle={{
                      ...styles.modalSelect,
                      borderColor: formErrors.kategori ? '#ef4444' : '#23573c'
                    }}
                    arrowColor="#23573c"
                  />
                  {formErrors.kategori && (
                    <span style={styles.errorText}>{formErrors.kategori}</span>
                  )}
                </div>

                {/* HPP and Harga Jual */}
                <div className="modal-form-grid2" style={styles.formGrid2}>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>HPP (Harga Pokok Penjualan)</label>
                    <input
                      type="text"
                      value={formData.hpp}
                      onChange={(e) => handleInputChange('hpp', formatNumberDots(e.target.value))}
                      onBlur={() => handlePriceBlur('hpp')}
                      placeholder="Rp 00.000"
                      style={{
                        ...styles.modalInput,
                        borderColor: formErrors.hpp ? '#ef4444' : '#23573c'
                      }}
                    />
                    {formErrors.hpp && (
                      <span style={styles.errorText}>{formErrors.hpp}</span>
                    )}
                  </div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Harga Jual</label>
                    <input
                      type="text"
                      value={formData.hargaJual}
                      onChange={(e) => handleInputChange('hargaJual', formatNumberDots(e.target.value))}
                      onBlur={() => handlePriceBlur('hargaJual')}
                      placeholder="Rp 00.000"
                      style={{
                        ...styles.modalInput,
                        borderColor: formErrors.hargaJual ? '#ef4444' : '#23573c'
                      }}
                    />
                    {formErrors.hargaJual && (
                      <span style={styles.errorText}>{formErrors.hargaJual}</span>
                    )}
                  </div>
                </div>

                {/* Stok Modul */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Stok Modul</label>
                  <input
                    type="number"
                    disabled={Boolean(editingModul)}
                    value={formData.stok}
                    onChange={(e) => handleInputChange('stok', e.target.value)}
                    placeholder="Contoh: 100 "
                    style={{
                      ...styles.modalInput,
                      borderColor: editingModul ? '#cbd5e1' : (formErrors.stok ? '#ef4444' : '#23573c'),
                      ...(editingModul ? { backgroundColor: '#f1f5f9', color: '#64748b', cursor: 'not-allowed' } : {})
                    }}
                  />
                  {!editingModul && formErrors.stok && (
                    <span style={styles.errorText}>{formErrors.stok}</span>
                  )}
                </div>

                {/* Foto Modul */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Foto Modul</label>
                  <div
                    onClick={handleUploadClick}
                    style={{
                      ...styles.uploadDropzone,
                      borderColor: formErrors.cover ? '#ef4444' : '#23573c'
                    }}
                  >
                    {formData.cover ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <img
                          src={formData.cover}
                          alt="Preview"
                          style={{ width: '36px', height: '48px', objectFit: 'cover', borderRadius: '4px' }}
                        />
                        <div style={{ textAlign: 'left' }}>
                          <p style={{ fontSize: '12.5px', color: '#23573c', margin: 0, fontWeight: '600' }}>
                            Klik untuk mengganti foto
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <svg
                          width="24"
                          height="24"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#23573c"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ marginBottom: '2px' }}
                        >
                          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                          <circle cx="8.5" cy="8.5" r="1.5" />
                          <polyline points="21 15 16 10 5 21" />
                        </svg>
                        <span style={styles.uploadMainText}>Unggah foto</span>
                        <span style={styles.uploadSubText}>Format JPG/PNG, maks. 2MB</span>
                      </>
                    )}
                  </div>
                  {formErrors.cover && (
                    <span style={styles.errorText}>{formErrors.cover}</span>
                  )}
                </div>
              </div>

              {/* Tombol Simpan dan Batal */}
              <div style={styles.modalFooterBar}>
                <button type="button" disabled={isSubmitting} onClick={handleCloseModal} className="btn-secondary-outline" style={styles.btnModalCancel}>
                  Batal
                </button>
                <button type="submit" disabled={isSubmitting} className="btn-primary-green" style={styles.btnModalSave}>
                  {isSubmitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/*Modal Hapus */}
      {deleteConfirmId !== null && deleteConfirmId !== undefined && (
        <div style={styles.modalOverlay} onClick={handleCancelDelete}>
          <div style={styles.deleteModalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.deleteIconWrapper}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </div>
            <h3 style={styles.deleteModalTitle}>Konfirmasi Hapus</h3>
            <p style={styles.deleteModalText}>
              Apakah Anda yakin ingin menghapus modul ini?
            </p>
            <div style={styles.deleteModalActions}>
              <button disabled={isSubmitting} onClick={handleCancelDelete} className="btn-secondary-outline" style={styles.btnDeleteCancel}>
                Batal
              </button>
              <button disabled={isSubmitting} onClick={handleConfirmDelete} className="btn-danger-red" style={styles.btnDeleteConfirm}>
                {isSubmitting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nonaktifkan / Aktifkan Modul */}
      {statusConfirmModul && (
        <div style={styles.modalOverlay} onClick={handleCancelToggleStatus}>
          <div style={styles.deleteModalContent} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                ...styles.deleteIconWrapper,
                backgroundColor: isModulActive(statusConfirmModul) ? '#fef3c7' : '#dcfce7'
              }}
            >
              {isModulActive(statusConfirmModul) ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="2">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </div>
            <h3 style={styles.deleteModalTitle}>
              {isModulActive(statusConfirmModul) ? 'Nonaktifkan Modul' : 'Aktifkan Modul'}
            </h3>
            <p style={styles.deleteModalText}>
              {isModulActive(statusConfirmModul)
                ? `Apakah Anda yakin ingin menonaktifkan modul "${statusConfirmModul.nama || statusConfirmModul.judul_modul}"?`
                : `Apakah Anda yakin ingin mengaktifkan kembali modul "${statusConfirmModul.nama || statusConfirmModul.judul_modul}"?`}
            </p>
            <div style={styles.deleteModalActions}>
              <button disabled={isSubmitting} onClick={handleCancelToggleStatus} className="btn-secondary-outline" style={styles.btnDeleteCancel}>
                Batal
              </button>
              <button
                disabled={isSubmitting}
                onClick={handleConfirmToggleStatus}
                style={{
                  ...styles.btnDeleteConfirm,
                  backgroundColor: isModulActive(statusConfirmModul) ? '#d97706' : '#23573c'
                }}
              >
                {isSubmitting
                  ? 'Memproses...'
                  : isModulActive(statusConfirmModul)
                  ? 'Nonaktifkan'
                  : 'Aktifkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Status (Tersedia, Menipis, Habis)
const baseStatusBadge = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '105px',
  height: '28px',
  borderRadius: '6px',
  fontSize: '11.5px',
  fontWeight: '700',
  letterSpacing: '0.4px',
  whiteSpace: 'nowrap',
  boxSizing: 'border-box'
};

const styles = {
  layoutContainer: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#f8faf9'
  },
  mainWrapper: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflowX: 'hidden',
    backgroundColor: '#f8faf9'
  },
  contentBody: {
    padding: '24px 32px 32px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
    backgroundColor: '#f8faf9'
  },
  filterCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '16px 20px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
  },
  filterLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  searchWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center'
  },
  searchIcon: {
    position: 'absolute',
    left: '12px'
  },
  searchInput: {
    width: '300px',
    padding: '10px 14px 10px 38px',
    fontSize: '13px',
    border: '1px solid #23573c',
    borderRadius: '10px',
    outline: 'none',
    backgroundColor: '#f6faf7'
  },

  customSelect: {
    padding: '10px 14px',
    fontSize: '13px',
    fontWeight: '500',
    border: '1px solid #c7d9cd',
    borderRadius: '10px',
    outline: 'none',
    backgroundColor: '#f6faf7',
    color: '#1a3e2b',
    cursor: 'pointer'
  },

  btnAdd: {
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    padding: '10px 20px',
    borderRadius: '10px',
    fontSize: '13.5px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    boxShadow: '0 4px 12px rgba(35, 87, 60, 0.25)'
  },
  tableContainer: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #dce4de',
    boxShadow: '0 2px 10px rgba(0,0,0,0.02)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  tableResponsive: {
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch'
  },
  table: {
    width: '100%',
    minWidth: '720px',
    borderCollapse: 'collapse',
    textAlign: 'left'
  },
  tableHeaderRow: {
    backgroundColor: '#ebf2ed',
    borderBottom: '1px solid #dce4de'
  },
  th: {
    padding: '16px 20px',
    fontSize: '12px',
    fontWeight: '700',
    color: '#1d4632',
    letterSpacing: '0.5px',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap'
  },
  tr: {
    borderBottom: '1px solid #f0f5f2',
    transition: 'background 0.15s'
  },
  td: {
    padding: '14px 20px',
    fontSize: '13.5px',
    verticalAlign: 'middle'
  },
  coverThumb: {
    width: '38px',
    height: '50px',
    objectFit: 'cover',
    borderRadius: '6px',
    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
    display: 'inline-block',
    verticalAlign: 'middle'
  },
  namaModulOnly: {
    fontWeight: '700',
    color: '#1a3e2b',
    fontSize: '14px'
  },

  jenisTextPlainBold: {
    fontSize: '14px',
    color: '#1a3e2b',
    fontWeight: '700'
  },

  priceHighlight: {
    fontWeight: '700',
    color: '#1a3e2b'
  },
  stokValue: {
    fontWeight: '700',
    fontSize: '14px',
    color: '#162a20'
  },

  statusTersediaNoDot: {
    ...baseStatusBadge,
    backgroundColor: '#dcfce7',
    color: '#16a34a',
    border: '1px solid #16a34a'
  },
  statusMenipisNoDot: {
    ...baseStatusBadge,
    backgroundColor: '#fef3c7',
    color: '#d97706',
    border: '1px solid #d97706'
  },
  statusHabisNoDot: {
    ...baseStatusBadge,
    backgroundColor: '#fee2e2',
    color: '#dc2626',
    border: '1px solid #dc2626'
  },
  statusNonaktifNoDot: {
    ...baseStatusBadge,
    backgroundColor: '#f1f5f9',
    color: '#475569',
    border: '1px solid #94a3b8'
  },

  actionFlex: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px'
  },
  btnActionEdit: {
    backgroundColor: '#f0f5f2',
    color: '#23573c',
    border: 'none',
    padding: '6px',
    borderRadius: '6px',
    cursor: 'pointer'
  },
  btnActionDeactivate: {
    backgroundColor: '#fef3c7',
    color: '#d97706',
    border: 'none',
    padding: '6px',
    borderRadius: '6px',
    cursor: 'pointer'
  },
  btnActionActivate: {
    backgroundColor: '#dcfce7',
    color: '#16a34a',
    border: 'none',
    padding: '6px',
    borderRadius: '6px',
    cursor: 'pointer'
  },
  btnActionDelete: {
    backgroundColor: '#fef2f2',
    color: '#ef4444',
    border: 'none',
    padding: '6px',
    borderRadius: '6px',
    cursor: 'pointer'
  },

  paginationRow: {
    padding: '16px 24px',
    minHeight: '64px',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderTop: '1px solid #edf2ef'
  },
  pageInfoPlain: {
    fontSize: '14px',
    color: '#64748b',
    fontWeight: '400'
  },
  pageButtons: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  btnPageArrowWhite: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    border: '1px solid #dce4de',
    backgroundColor: '#ffffff',
    color: '#3d5246',
    fontSize: '14px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnPageNumGreen: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnPageNumWhite: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    border: '1px solid #dce4de',
    backgroundColor: '#ffffff',
    color: '#3d5246',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },

  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '20px'
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    width: '540px',
    maxWidth: '100%',
    maxHeight: '92vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
    overflow: 'hidden'
  },
  modalHeader: {
    padding: '18px 24px',
    borderBottom: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc'
  },
  modalTitle: {
    fontSize: '16px',
    fontWeight: '700',
    color: '#0f172a',
    margin: 0
  },
  modalFormWrapper: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    overflow: 'hidden'
  },
  modalFormBody: {
    padding: '20px 24px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    maxHeight: 'calc(92vh - 140px)'
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  label: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#1e293b'
  },
  errorText: {
    fontSize: '11.5px',
    color: '#ef4444',
    fontWeight: '500',
    marginTop: '4px'
  },
  modalInput: {
    padding: '11px 14px',
    fontSize: '13px',
    borderRadius: '10px',
    border: '1px solid #23573c',
    outline: 'none',
    backgroundColor: '#ffffff',
    color: '#1e293b',
    fontFamily: 'inherit'
  },
  modalSelect: {
    width: '100%',
    padding: '11px 14px',
    fontSize: '13px',
    borderRadius: '10px',
    border: '1px solid #23573c',
    outline: 'none',
    backgroundColor: '#ffffff',
    color: '#1e293b',
    cursor: 'pointer'
  },
  formGrid2: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '14px'
  },
  uploadDropzone: {
    backgroundColor: '#ffffff',
    border: '1px solid #23573c',
    borderRadius: '10px',
    padding: '18px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '4px',
    cursor: 'pointer'
  },
  uploadMainText: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#1e293b'
  },
  uploadSubText: {
    fontSize: '11.5px',
    color: '#64748b'
  },
  modalFooterBar: {
    padding: '14px 24px',
    backgroundColor: '#f8fafc',
    borderTop: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '10px'
  },
  btnModalCancel: {
    padding: '9px 20px',
    borderRadius: '8px',
    border: '1px solid #23573c',
    backgroundColor: '#ffffff',
    color: '#23573c',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  btnModalSave: {
    padding: '9px 22px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  deleteModalContent: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    width: '400px',
    maxWidth: '90%',
    padding: '24px',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
  },
  deleteIconWrapper: {
    width: '48px',
    height: '48px',
    borderRadius: '50%',
    backgroundColor: '#fef2f2',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  deleteModalTitle: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#0f172a',
    margin: 0
  },
  deleteModalText: {
    fontSize: '14px',
    color: '#64748b',
    margin: 0
  },
  deleteModalActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px',
    marginTop: '12px',
    width: '100%'
  },
  btnDeleteCancel: {
    flex: 1,
    padding: '10px 16px',
    borderRadius: '8px',
    border: '1px solid #23573c',
    backgroundColor: '#ffffff',
    color: '#23573c',
    fontSize: '13.5px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  btnDeleteConfirm: {
    flex: 1,
    padding: '10px 16px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#ef4444',
    color: '#ffffff',
    fontSize: '13.5px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  toast: {
    position: 'fixed',
    top: '24px',
    right: '24px',
    zIndex: 99999,
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '14px 22px',
    borderRadius: '10px',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: '600',
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.22)',
    animation: 'fadeIn 0.25s ease',
    maxWidth: 'calc(100vw - 48px)'
  }
};
