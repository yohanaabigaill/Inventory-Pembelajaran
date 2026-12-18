import React, { useState, useRef, useEffect, useMemo } from 'react';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiRequest } from '../../utils/api';

// Icons
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import HighlightOffOutlinedIcon from '@mui/icons-material/HighlightOffOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

const NOW = new Date();
const CURRENT_YEAR = NOW.getFullYear();
const CURRENT_MONTH_INDEX = NOW.getMonth();

// Custom Dropdown
function CustomDropdown({
  value,
  onChange,
  options = [],
  style = {},
  selectStyle = {},
  arrowColor = '#1a3e2b',
  className = '',
  icon = null,
  labelPrefix = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleSelect = (val) => {
    onChange(val);
    setIsOpen(false);
  };

  const selectedOpt = options.find((o) => (typeof o === 'object' ? o.value === value : o === value));
  const rawLabel = selectedOpt
    ? (typeof selectedOpt === 'object' ? selectedOpt.label : selectedOpt)
    : (typeof value === 'string' ? value : (value?.label || value));
  const displayLabel = labelPrefix ? `${labelPrefix}${rawLabel}` : rawLabel;

  return (
    <div
      ref={containerRef}
      className={`custom-dropdown-container ${className}`}
      style={{ position: 'relative', userSelect: 'none', ...style }}
    >
      <div
        onClick={() => setIsOpen((prev) => !prev)}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
          {icon && <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>{icon}</span>}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {displayLabel}
          </span>
        </div>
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
            maxHeight: '260px',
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
                  borderTopLeftRadius: isFirst ? '9px' : '0',
                  borderTopRightRadius: isFirst ? '9px' : '0',
                  borderBottomLeftRadius: isLast ? '9px' : '0',
                  borderBottomRightRadius: isLast ? '9px' : '0'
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

// Dropdown Kalender Bulan & Tahun
function MonthYearCalendarPicker({
  selectedMonth,
  selectedYear,
  onSelect,
  style = {},
  selectStyle = {},
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => Number(selectedYear) || CURRENT_YEAR);
  const containerRef = useRef(null);

  const handleToggle = () => {
    if (!isOpen) {
      setViewYear(Number(selectedYear) || CURRENT_YEAR);
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleMonthClick = (m) => {
    onSelect(m, String(viewYear));
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className={`custom-dropdown-container ${className}`}
      style={{ position: 'relative', userSelect: 'none', ...style }}
    >
      <div
        onClick={handleToggle}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
          <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#23573c" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {selectedMonth} {selectedYear}
          </span>
        </div>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#1a3e2b"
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
          className="calendar-picker-popup"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            backgroundColor: '#ffffff',
            border: '1px solid #c7d9cd',
            borderRadius: '14px',
            boxShadow: '0 12px 30px -4px rgba(0, 0, 0, 0.16)',
            zIndex: 9999,
            width: '270px',
            maxWidth: 'calc(100vw - 32px)',
            padding: '16px',
            boxSizing: 'border-box'
          }}
        >
          {/* Header Kalender */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px',
              paddingBottom: '10px',
              borderBottom: '1px solid #f0f4f1'
            }}
          >
            <button
              type="button"
              onClick={() => setViewYear((y) => Math.max(2024, y - 1))}
              disabled={viewYear <= 2024}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                border: '1px solid #dce4de',
                backgroundColor: viewYear <= 2024 ? '#f8faf9' : '#ffffff',
                color: viewYear <= 2024 ? '#94a3b8' : '#1a3e2b',
                cursor: viewYear <= 2024 ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                fontWeight: '700',
                transition: 'all 0.15s ease'
              }}
            >
              &lt;
            </button>
            <span style={{ fontSize: '15px', fontWeight: '700', color: '#1a3e2b', letterSpacing: '0.3px' }}>
              {viewYear}
            </span>
            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                border: '1px solid #dce4de',
                backgroundColor: '#ffffff',
                color: '#1a3e2b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px',
                fontWeight: '700',
                transition: 'all 0.15s ease'
              }}
            >
              &gt;
            </button>
          </div>

          {/* Grid 12 Bulan */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px'
            }}
          >
            {MONTH_NAMES.map((m) => {
              const isSelected = selectedMonth === m && String(viewYear) === String(selectedYear);
              const isCurrentCalendarMonth = m === (MONTH_NAMES[CURRENT_MONTH_INDEX] || 'November') && viewYear === CURRENT_YEAR;

              return (
                <div
                  key={m}
                  onClick={() => handleMonthClick(m)}
                  style={{
                    padding: '8px 4px',
                    textAlign: 'center',
                    fontSize: '12.5px',
                    fontWeight: isSelected ? '700' : '500',
                    color: isSelected ? '#ffffff' : (isCurrentCalendarMonth ? '#23573c' : '#1e293b'),
                    backgroundColor: isSelected ? '#23573c' : (isCurrentCalendarMonth ? '#ebf5ee' : '#f8faf9'),
                    border: isSelected ? '1px solid #23573c' : (isCurrentCalendarMonth ? '1px solid #b7d6c2' : '1px solid #eef3f0'),
                    borderRadius: '8px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: isSelected ? '0 2px 6px rgba(35, 87, 60, 0.25)' : 'none'
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = '#e2eee6';
                      e.currentTarget.style.borderColor = '#23573c';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = isCurrentCalendarMonth ? '#ebf5ee' : '#f8faf9';
                      e.currentTarget.style.borderColor = isCurrentCalendarMonth ? '#b7d6c2' : '#eef3f0';
                    }
                  }}
                >
                  {m.slice(0, 3)}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function VerifikasiStokOpname() {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [selectedTahun, setSelectedTahun] = useState(() => String(CURRENT_YEAR));
  const [selectedBulan, setSelectedBulan] = useState(() => MONTH_NAMES[CURRENT_MONTH_INDEX] || 'Desember');

  const [jenisList, setJenisList] = useState([]);
  const [currentPeriodData, setCurrentPeriodData] = useState({
    statusPeriode: 'Belum Diinput',
    catatanPenolakan: '',
    tanggalVerifikasi: null,
    isExpired: false,
    deadlineDate: null,
    items: []
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua Jenis');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Selected Checkboxes
  const [selectedItemIds, setSelectedItemIds] = useState(new Set());

  // Dialog / Modal States
  const [isModalKirimVerifikasiOpen, setIsModalKirimVerifikasiOpen] = useState(false);
  const [alasanPenolakan, setAlasanPenolakan] = useState('');
  const [errorAlasan, setErrorAlasan] = useState('');

  // Toast Notification
  const [notification, setNotification] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setNotification({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const effectiveBulan = selectedBulan === 'Bulan' ? (MONTH_NAMES[CURRENT_MONTH_INDEX] || 'Desember') : selectedBulan;
  const effectiveYear = selectedTahun === 'Tahun' ? String(CURRENT_YEAR) : selectedTahun;

  const selectedMonthIndex = useMemo(() => {
    const idx = MONTH_NAMES.indexOf(effectiveBulan);
    return idx >= 0 ? idx : CURRENT_MONTH_INDEX;
  }, [effectiveBulan]);

  const selectedYearNum = Number(effectiveYear) || CURRENT_YEAR;

  const isFutureMonth = useMemo(() => {
    if (selectedYearNum > CURRENT_YEAR) return true;
    if (selectedYearNum === CURRENT_YEAR && selectedMonthIndex > CURRENT_MONTH_INDEX) return true;
    return false;
  }, [selectedYearNum, selectedMonthIndex]);

  const periodKey = useMemo(() => {
    return `${effectiveYear}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;
  }, [effectiveYear, selectedMonthIndex]);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  // Muat daftar jenis modul untuk dropdown
  useEffect(() => {
    let isMounted = true;
    const fetchJenis = async () => {
      try {
        const res = await apiRequest('/api/jenis-modul');
        if (!isMounted) return;
        setJenisList(Array.isArray(res?.data) ? res.data : []);
      } catch {
      }
    };
    fetchJenis();
    return () => {
      isMounted = false;
    };
  }, []);

  // Muat data stok opname sesuai periode yang dipilih
  useEffect(() => {
    let isMounted = true;
    const fetchStokOpname = async () => {
      setIsLoading(true);
      try {
        const res = await apiRequest(`/api/stok-opname?periode=${encodeURIComponent(periodKey)}`);
        if (!isMounted) return;
        const data = res?.data || {};
        setCurrentPeriodData({
          statusPeriode: data.statusPeriode || 'Belum Diinput',
          catatanPenolakan: data.catatanPenolakan || '',
          tanggalVerifikasi: data.tanggalVerifikasi || null,
          isExpired: Boolean(data.isExpired),
          deadlineDate: data.deadlineDate || null,
          items: Array.isArray(data.items) ? data.items : []
        });
      } catch (err) {
        if (!isMounted) return;
        showToast(err.message || 'Gagal memuat data stok opname.', 'error');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    fetchStokOpname();
    return () => {
      isMounted = false;
    };
  }, [periodKey]);

  const kategoriOptions = useMemo(() => {
    return ['Semua Jenis', ...jenisList.map((j) => j.nama)];
  }, [jenisList]);

  const currentItems = useMemo(() => currentPeriodData.items || [], [currentPeriodData]);
  const statusPeriode = currentPeriodData.statusPeriode || 'Belum Diinput';

  const disetujuiCount = useMemo(() => {
    return currentItems.filter((it) => it.status === 'Disetujui').length;
  }, [currentItems]);

  const ditolakCount = useMemo(() => {
    return currentItems.filter((it) => it.status === 'Ditolak').length;
  }, [currentItems]);

  const reservedConflictItems = useMemo(() => {
    return currentItems.filter((it) => {
      const hasFisik = it.inputFisik !== '' && it.inputFisik !== null && it.inputFisik !== undefined;
      return hasFisik && Number(it.inputFisik) < Number(it.stokReserved || 0);
    });
  }, [currentItems]);

  const isPeriodDitolak = statusPeriode === 'Ditolak';
  const isPeriodDisetujui = statusPeriode === 'Disetujui';
  const isPeriodMenunggu = statusPeriode === 'Menunggu Verifikasi';
  const isPeriodExpired = Boolean(currentPeriodData.isExpired) && !isPeriodDisetujui;
  const isPeriodFinalized = isPeriodDisetujui || isPeriodDitolak;
  const isNotSubmitted = statusPeriode === 'Belum Diinput' || statusPeriode === 'Draf' || isFutureMonth || isPeriodExpired;
  const isCanVerify = !isFutureMonth && !isPeriodExpired && isPeriodMenunggu;
  const isAllVerified = isCanVerify && currentItems.length > 0 && (disetujuiCount + ditolakCount === currentItems.length);
  const belumDiverifikasiCount = currentItems.length - (disetujuiCount + ditolakCount);

  // Filter Data
  const filteredData = useMemo(() => {
    return currentItems.filter((item) => {
      if (selectedCategory !== 'Semua Jenis' && item.kategori !== selectedCategory) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return item.nama.toLowerCase().includes(q) || (item.kategori || '').toLowerCase().includes(q);
      }

      return true;
    });
  }, [currentItems, selectedCategory, searchQuery]);

  // Modul yang masih dapat dipilih (hanya jika periode Menunggu Verifikasi dan modul tidak dikunci)
  const selectableItems = useMemo(() => {
    if (!isCanVerify) return [];
    return filteredData.filter((it) => !it.isLocked);
  }, [filteredData, isCanVerify]);

  const isAllSelectableChecked = selectableItems.length > 0 && selectableItems.every((it) => selectedItemIds.has(it.id));
  const isSelectAllDisabled = !isCanVerify || selectableItems.length === 0;

  // Reset pilihan centang ketika periode berganti atau ketika status periode tidak dapat diverifikasi
  useEffect(() => {
    setSelectedItemIds(new Set());
  }, [periodKey, isCanVerify, isPeriodFinalized]);

  // Pagination
  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safeCurrentPage - 1) * itemsPerPage;
    return filteredData.slice(start, start + itemsPerPage);
  }, [filteredData, safeCurrentPage, itemsPerPage]);

  // Tandai status modul yang dicentang secara langsung (Disetujui / Ditolak)
  const handleTandaiStatusTerpilih = (targetStatus) => {
    if (!isCanVerify) {
      if (isNotSubmitted) {
        showToast('Admin belum menginput atau mengajukan stok opname untuk periode ini.', 'error');
      }
      return;
    }
    if (selectedItemIds.size === 0) return;

    setCurrentPeriodData((prev) => ({
      ...prev,
      items: (prev.items || []).map((it) => {
        if (selectedItemIds.has(it.id) && !it.isLocked) {
          return { ...it, status: targetStatus };
        }
        return it;
      })
    }));

    setSelectedItemIds(new Set());
  };

  // Handler: Kirim Verifikasi Final ke Backend
  const handleKirimVerifikasiFinal = async () => {
    if (isSubmitting) return;
    if (!isAllVerified) {
      setErrorAlasan(`Masih ada ${belumDiverifikasiCount} modul yang belum diverifikasi.`);
      return;
    }

    if (ditolakCount > 0 && !alasanPenolakan.trim()) {
      setErrorAlasan('Catatan wajib diisi');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/api/stok-opname/verify', {
        method: 'POST',
        body: JSON.stringify({
          periode: periodKey,
          decisions: currentItems.map((it) => ({
            modul_id: it.modul_id || it.id,
            status: it.status
          })),
          catatan_penolakan: ditolakCount > 0 ? alasanPenolakan.trim() : ''
        })
      });

      if (res?.data) {
        setCurrentPeriodData({
          statusPeriode: res.data.statusPeriode || 'Belum Diinput',
          catatanPenolakan: res.data.catatanPenolakan || '',
          tanggalVerifikasi: res.data.tanggalVerifikasi || null,
          isExpired: Boolean(res.data.isExpired),
          deadlineDate: res.data.deadlineDate || null,
          items: Array.isArray(res.data.items) ? res.data.items : []
        });
      }

      setSelectedItemIds(new Set());
      setIsModalKirimVerifikasiOpen(false);
      setAlasanPenolakan('');
      setErrorAlasan('');
      showToast(res?.message || 'Hasil verifikasi stok opname berhasil dikirim!', 'success');
    } catch (err) {
      if (err.field === 'catatan_penolakan') {
        setErrorAlasan(err.message);
      } else {
        showToast(err.message || 'Gagal mengirim hasil verifikasi stok opname.', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render Badge Status Periode & Modul
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'Disetujui':
        return <span style={styles.badgeDisetujui}>Disetujui</span>;
      case 'Menunggu Verifikasi':
      case 'Menunggu':
        return <span style={styles.badgeMenunggu}>Menunggu Verifikasi</span>;
      case 'Ditolak':
        return <span style={styles.badgeDitolak}>Ditolak</span>;
      case 'Draf':
        return <span style={styles.badgeDraf}>Draf</span>;
      case 'Sudah Diinput':
        return <span style={styles.badgeSudahDiinput}>Sudah Diinput</span>;
      case 'Belum Diinput':
      default:
        return <span style={styles.badgeBelumDiinput}>{status || 'Belum Diinput'}</span>;
    }
  };

  return (
    <div style={styles.layoutContainer}>
      {/* Sidebar Role Super Admin */}
      <Sidebar
        role="super_admin"
        activeMenu="Verifikasi Stok Opname"
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      <div style={styles.mainWrapper}>
        {/* Navbar */}
        <Navbar
          title="Verifikasi Stok Opname"
          onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        />

        {/* Content Body */}
        <main className="content-body-responsive" style={styles.contentBody}>
          {/* Toast Notification */}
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

          {/* Status Periode Banner */}
          {(!isPeriodDitolak || isPeriodExpired) && (() => {
            const bannerConfig = isFutureMonth
              ? {
                  variant: styles.statusBannerEmpty,
                  icon: <ErrorOutlineOutlinedIcon sx={{ fontSize: 22, color: '#64748b' }} />,
                  titleColor: '#334155',
                  descColor: '#475569',
                  title: 'Periode Belum Tersedia',
                  desc: `Stok opname belum dapat dilakukan untuk periode ${effectiveBulan} ${effectiveYear}.`
                }
              : isPeriodExpired
                ? {
                    variant: styles.statusBannerEmpty,
                    icon: <AccessTimeOutlinedIcon sx={{ fontSize: 22, color: '#b45309' }} />,
                    titleColor: '#92400e',
                    descColor: '#b45309',
                    title: 'Batas Waktu Opname Berakhir',
                    desc: `Batas waktu verifikasi stok opname untuk periode ${effectiveBulan} ${effectiveYear} telah berakhir.`
                  }
              : isPeriodDisetujui
                ? {
                    variant: styles.statusBannerApproved,
                    icon: <CheckCircleOutlinedIcon sx={{ fontSize: 22, color: '#15803d' }} />,
                    titleColor: '#166534',
                    descColor: '#15803d',
                    title: 'Hasil Stok Opname Telah Disetujui',
                    desc: `Stok opname periode ${effectiveBulan} ${effectiveYear} telah disetujui.`
                  }
                : isPeriodMenunggu
                  ? {
                      variant: styles.statusBannerWaiting,
                      icon: <AccessTimeOutlinedIcon sx={{ fontSize: 22, color: '#b45309' }} />,
                      titleColor: '#92400e',
                      descColor: '#b45309',
                      title: 'Menunggu Verifikasi Super Admin',
                      desc: `Stok opname periode ${effectiveBulan} ${effectiveYear} telah diajukan dan sedang menunggu verifikasi.`
                    }
                  : statusPeriode === 'Draf'
                    ? {
                        variant: styles.statusBannerDraft,
                        icon: <SaveOutlinedIcon sx={{ fontSize: 22, color: '#0369a1' }} />,
                        titleColor: '#075985',
                        descColor: '#0369a1',
                        title: 'Draf Stok Opname Tersimpan',
                        desc: `Data stok opname periode ${effectiveBulan} ${effectiveYear} masih tersimpan sebagai draf oleh Admin dan belum diajukan untuk verifikasi.`
                      }
                    : {
                        variant: styles.statusBannerEmpty,
                        icon: <ErrorOutlineOutlinedIcon sx={{ fontSize: 22, color: '#64748b' }} />,
                        titleColor: '#334155',
                        descColor: '#475569',
                        title: 'Belum Diinput',
                        desc: `Admin belum menginput stok fisik modul untuk periode ${effectiveBulan} ${effectiveYear}.`
                      };

            return (
              <div style={{ ...styles.statusBannerBase, ...bannerConfig.variant }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {bannerConfig.icon}
                  <div>
                    <strong style={{ color: bannerConfig.titleColor, fontSize: '13.5px' }}>
                      {bannerConfig.title}
                    </strong>
                    <div style={{ color: bannerConfig.descColor, fontSize: '12.5px', marginTop: '2px' }}>
                      {bannerConfig.desc}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Rejection Alert Banner (jika periode Ditolak) */}
          {isPeriodDitolak && (
            <div style={styles.rejectionBanner}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <CancelOutlinedIcon sx={{ fontSize: 22, color: '#b91c1c', marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <strong style={{ color: '#991b1b', fontSize: '13.5px' }}>
                    Pengajuan Stok Opname Ditolak oleh Super Admin
                  </strong>
                  <div style={{ color: '#b91c1c', fontSize: '12.5px', marginTop: '2px' }}>
                    Catatan Super Admin:{' '}
                    <em>"{currentPeriodData.catatanPenolakan || 'Mohon hitung ulang fisik modul yang memiliki selisih.'}"</em>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Filter Card & Action Bar */}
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
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="search-input-responsive"
                  style={styles.searchInput}
                />
              </div>

              {/* Dropdown Jenis Modul */}
              <CustomDropdown
                value={selectedCategory}
                onChange={(val) => {
                  setSelectedCategory(val);
                  setCurrentPage(1);
                }}
                options={kategoriOptions}
                className="select-wrapper-responsive"
                style={{ width: '135px', flexShrink: 0 }}
                selectStyle={styles.customSelect}
                arrowColor="#1a3e2b"
              />

              {/* Filter Kalender Periode */}
              <MonthYearCalendarPicker
                selectedMonth={effectiveBulan}
                selectedYear={effectiveYear}
                onSelect={(m, y) => {
                  setSelectedBulan(m);
                  setSelectedTahun(y);
                  setCurrentPage(1);
                }}
                className="select-wrapper-responsive"
                style={{ width: '195px', flexShrink: 0 }}
                selectStyle={styles.customSelect}
              />
            </div>

            {/* Tombol Aksi Verifikasi Super Admin (FR-06) */}
            <div className="action-buttons-responsive" style={styles.actionButtonsSuperAdmin}>
              {selectedItemIds.size > 0 && isCanVerify ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleTandaiStatusTerpilih('Ditolak')}
                    className="btn-danger-soft"
                    style={styles.btnTolak}
                  >
                    <HighlightOffOutlinedIcon sx={{ fontSize: 18 }} />
                    <span>Tolak ({selectedItemIds.size})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTandaiStatusTerpilih('Disetujui')}
                    className="btn-primary-green"
                    style={styles.btnSetujui}
                  >
                    <CheckCircleOutlinedIcon sx={{ fontSize: 18 }} />
                    <span>Setujui ({selectedItemIds.size})</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isNotSubmitted}
                    onClick={() => {
                      if (isNotSubmitted) {
                        showToast('Admin belum menginput atau mengajukan stok opname untuk periode ini.', 'error');
                        return;
                      }
                      if (isCanVerify) {
                        showToast('Centang modul di tabel untuk menandai status Ditolak.', 'info');
                      } else if (ditolakCount > 0) {
                        showToast(`${ditolakCount} modul saat ini berstatus Ditolak.`, 'error');
                      }
                    }}
                    className="btn-danger-soft"
                    style={{
                      ...styles.btnTolak,
                      ...(isNotSubmitted ? {
                        backgroundColor: '#f1f5f9',
                        border: '1px solid #e2e8f0',
                        color: '#94a3b8',
                        cursor: 'not-allowed',
                        boxShadow: 'none'
                      } : {
                        backgroundColor: ditolakCount > 0 ? '#fee2e2' : '#fef2f2',
                        border: 'none',
                        outline: 'none',
                        color: '#dc2626'
                      }),
                      fontWeight: '700'
                    }}
                  >
                    <HighlightOffOutlinedIcon sx={{ fontSize: 18 }} />
                    <span>Tolak</span>
                  </button>
                  <button
                    type="button"
                    disabled={isNotSubmitted}
                    onClick={() => {
                      if (isNotSubmitted) {
                        showToast('Admin belum menginput atau mengajukan stok opname untuk periode ini.', 'error');
                        return;
                      }
                      if (isCanVerify) {
                        showToast('Centang modul di tabel untuk menandai status Disetujui.', 'info');
                      } else if (disetujuiCount > 0) {
                        showToast(`${disetujuiCount} modul saat ini berstatus Disetujui.`, 'success');
                      }
                    }}
                    className="btn-primary-green"
                    style={{
                      ...styles.btnSetujui,
                      ...(isNotSubmitted ? {
                        backgroundColor: '#e2e8f0',
                        border: '1px solid #cbd5e1',
                        color: '#94a3b8',
                        cursor: 'not-allowed',
                        boxShadow: 'none'
                      } : {
                        backgroundColor: '#23573c',
                        color: '#ffffff'
                      }),
                      fontWeight: '700'
                    }}
                  >
                    <CheckCircleOutlinedIcon sx={{ fontSize: 18 }} />
                    <span>Setujui</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Table Card */}
          <div style={styles.card}>
            <div style={styles.tableResponsive}>
              <table style={styles.table}>
                <colgroup>
                  <col style={{ width: '70px' }} />
                  <col style={{ width: '45px' }} />
                  <col style={{ width: '265px' }} />
                  <col style={{ width: '165px' }} />
                  <col style={{ width: '105px' }} />
                  <col style={{ width: '105px' }} />
                  <col style={{ width: '85px' }} />
                  <col style={{ width: '200px' }} />
                </colgroup>
                <thead>
                  <tr style={styles.thRow}>
                    <th style={{ ...styles.th, width: '70px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: isSelectAllDisabled ? 'not-allowed' : 'pointer',
                          margin: 0,
                          userSelect: 'none',
                          opacity: isSelectAllDisabled ? 0.5 : 1
                        }}
                      >
                        <input
                          type="checkbox"
                          disabled={isSelectAllDisabled}
                          checked={isAllSelectableChecked}
                          onChange={(e) => {
                            if (isSelectAllDisabled) return;
                            if (e.target.checked) {
                              const next = new Set(selectedItemIds);
                              selectableItems.forEach((it) => next.add(it.id));
                              setSelectedItemIds(next);
                            } else {
                              const next = new Set(selectedItemIds);
                              selectableItems.forEach((it) => next.delete(it.id));
                              setSelectedItemIds(next);
                            }
                          }}
                          style={{
                            cursor: isSelectAllDisabled ? 'not-allowed' : 'pointer',
                            width: '16px',
                            height: '16px',
                            accentColor: '#23573c'
                          }}
                        />
                        <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#23573c', letterSpacing: '0.3px' }}>
                          SEMUA
                        </span>
                      </label>
                    </th>
                    <th style={{ ...styles.th, width: '45px', textAlign: 'center' }}>NO</th>
                    <th style={{ ...styles.th, width: '265px' }}>JUDUL MODUL</th>
                    <th style={{ ...styles.th, width: '165px' }}>JENIS</th>
                    <th style={{ ...styles.th, width: '105px', textAlign: 'center' }}>STOK FISIK</th>
                    <th style={{ ...styles.th, width: '105px', textAlign: 'center' }}>INPUT FISIK</th>
                    <th style={{ ...styles.th, width: '85px', textAlign: 'center' }}>SELISIH</th>
                    <th style={{ ...styles.th, width: '200px', textAlign: 'center', paddingRight: '20px' }}>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                        Memuat data stok opname...
                      </td>
                    </tr>
                  ) : paginatedData.length > 0 ? (
                    paginatedData.map((item, index) => {
                      const rowNumber = (safeCurrentPage - 1) * itemsPerPage + index + 1;
                      const hasInputFisik = item.inputFisik !== '' && item.inputFisik !== null && item.inputFisik !== undefined;
                      const numericFisik = hasInputFisik ? Number(item.inputFisik) : item.stokSistem;
                      const selisih = hasInputFisik ? numericFisik - item.stokSistem : 0;
                      const isMatch = selisih === 0;
                      const isSelected = selectedItemIds.has(item.id);
                      const isItemLocked = !isCanVerify || Boolean(item.isLocked);

                      return (
                        <tr
                          key={item.id}
                          style={{
                            ...styles.tr,
                            backgroundColor:
                              item.status === 'Ditolak'
                                ? '#fffaf8'
                                : item.status === 'Disetujui'
                                ? '#fafcfb'
                                : hasInputFisik && !isMatch
                                ? '#fffdf7'
                                : 'transparent'
                          }}
                        >
                          {/* CHECKBOX */}
                          <td style={{ ...styles.td, textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              disabled={isItemLocked}
                              checked={isCanVerify && isSelected}
                              onChange={(e) => {
                                if (isItemLocked) return;
                                const next = new Set(selectedItemIds);
                                if (e.target.checked) {
                                  next.add(item.id);
                                } else {
                                  next.delete(item.id);
                                }
                                setSelectedItemIds(next);
                              }}
                              style={{
                                cursor: isItemLocked ? 'not-allowed' : 'pointer',
                                width: '16px',
                                height: '16px',
                                accentColor: '#23573c',
                                opacity: isItemLocked ? 0.45 : 1
                              }}
                            />
                          </td>

                          {/* NO */}
                          <td style={{ ...styles.td, textAlign: 'center', color: '#64748b', fontWeight: '600' }}>
                            {rowNumber}
                          </td>

                          {/* JUDUL MODUL */}
                          <td style={{ ...styles.td, maxWidth: '280px' }}>
                            <div style={styles.moduleNameMain} title={item.nama}>
                              {item.nama}
                            </div>
                            {hasInputFisik && numericFisik < Number(item.stokReserved || 0) && (
                              <div style={{ fontSize: '11.5px', color: '#b45309', fontWeight: '600', marginTop: '3px', whiteSpace: 'normal', lineHeight: '1.35' }}>
                                Stok fisik ({numericFisik}) lebih kecil dari stok dipesan ({item.stokReserved}).
                              </div>
                            )}
                          </td>

                          {/* JENIS */}
                          <td style={styles.td}>
                            <span style={styles.jenisTextPlainBold}>{item.kategori}</span>
                          </td>

                          {/* STOK SISTEM */}
                          <td style={{ ...styles.td, textAlign: 'center', fontWeight: '700', fontSize: '14px', color: '#162a20' }}>
                            {item.stokSistem}
                          </td>

                          {/* INPUT FISIK (ADMIN) */}
                          <td style={{ ...styles.td, textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                minWidth: '45px',
                                padding: '4px 8px',
                                borderRadius: '6px',
                                backgroundColor: hasInputFisik ? '#f8faf9' : '#f1f5f9',
                                border: hasInputFisik ? '1px solid #dce4de' : '1px dashed #cbd5e1',
                                fontWeight: '700',
                                color: hasInputFisik ? '#1a3e2b' : '#94a3b8',
                                fontSize: '13px'
                              }}
                            >
                              {hasInputFisik ? item.inputFisik : '-'}
                            </span>
                          </td>

                          {/* SELISIH */}
                          <td style={{ ...styles.td, textAlign: 'center' }}>
                            {!hasInputFisik ? (
                              <span style={{ color: '#94a3b8', fontWeight: '500', fontSize: '13px' }}>-</span>
                            ) : isMatch ? (
                              <span style={styles.badgeCocok}>0</span>
                            ) : (
                              <span
                                style={{
                                  ...styles.badgeSelisih,
                                  backgroundColor: selisih < 0 ? '#fef2f2' : '#eff6ff',
                                  color: selisih < 0 ? '#dc2626' : '#2563eb'
                                }}
                              >
                                {selisih > 0 ? `+${selisih}` : selisih}
                              </span>
                            )}
                          </td>

                          {/* STATUS */}
                          <td style={{ ...styles.td, textAlign: 'center', paddingRight: '20px' }}>
                            {renderStatusBadge(item.status)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                        Tidak ada data modul yang cocok dengan kriteria filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination & Tombol Kirim Verifikasi */}
            <div className="pagination-responsive" style={styles.cardFooter}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                <div style={styles.pageInfo}>
                  {filteredData.length > 0 ? (safeCurrentPage - 1) * itemsPerPage + 1 : 0} - {Math.min(safeCurrentPage * itemsPerPage, filteredData.length)} dari {filteredData.length}
                </div>
                <div style={styles.paginationButtons}>
                  <button
                    disabled={safeCurrentPage === 1}
                    onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
                    className="btn-page-arrow"
                    style={{ ...styles.btnPageArrow, opacity: safeCurrentPage === 1 ? 0.4 : 1 }}
                  >
                    &lt;
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                    <button
                      key={num}
                      onClick={() => setCurrentPage(num)}
                      className={`btn-page-num ${safeCurrentPage === num ? 'active' : ''}`}
                      style={{
                        ...styles.btnPageNum,
                        ...(safeCurrentPage === num ? styles.btnPageNumActive : {})
                      }}
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    disabled={safeCurrentPage === totalPages}
                    onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
                    className="btn-page-arrow"
                    style={{ ...styles.btnPageArrow, opacity: safeCurrentPage === totalPages ? 0.4 : 1 }}
                  >
                    &gt;
                  </button>
                </div>
              </div>

              {/* Tombol Kirim Verifikasi di Paling Bawah Tabel */}
              <button
                type="button"
                className={`btn-kirim-responsive ${isCanVerify && isAllVerified ? 'btn-primary-green' : 'btn-kirim-pending'}`}
                disabled={isPeriodFinalized || isFutureMonth || isPeriodExpired || isSubmitting}
                onClick={() => {
                  if (isPeriodExpired) {
                    showToast('Batas waktu verifikasi stok opname untuk periode ini telah berakhir.', 'error');
                    return;
                  }
                  if (isNotSubmitted) {
                    showToast('Admin belum menginput atau mengajukan stok opname untuk periode ini.', 'error');
                    return;
                  }
                  if (isPeriodFinalized) {
                    showToast('Hasil verifikasi stok opname untuk periode ini sudah dikirim.', 'info');
                    return;
                  }
                  if (!isCanVerify) return;
                  if (!isAllVerified) {
                    showToast(`Masih ada ${belumDiverifikasiCount} modul yang belum diverifikasi.`, 'error');
                    return;
                  }
                  setAlasanPenolakan('');
                  setErrorAlasan('');
                  setIsModalKirimVerifikasiOpen(true);
                }}
                style={styles.btnKirimVerifikasi}
              >
                <SendOutlinedIcon sx={{ fontSize: 18 }} />
                <span>{isSubmitting ? 'Mengirim...' : 'Kirim Verifikasi'}</span>
              </button>
            </div>
          </div>
        </main>
      </div>

      {/* Modal Konfirmasi Kirim Verifikasi */}
      {isModalKirimVerifikasiOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    ...styles.modalIconBox,
                    backgroundColor: ditolakCount > 0 ? '#fee2e2' : '#dcfce7',
                    color: ditolakCount > 0 ? '#dc2626' : '#16a34a'
                  }}
                >
                  {ditolakCount > 0 ? (
                    <HighlightOffOutlinedIcon sx={{ fontSize: 24 }} />
                  ) : (
                    <CheckCircleOutlinedIcon sx={{ fontSize: 24 }} />
                  )}
                </div>
                <h3 style={styles.modalTitle}>Kirim Hasil Verifikasi</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsModalKirimVerifikasiOpen(false);
                  setErrorAlasan('');
                }}
                className="btn-modal-close-icon"
                style={styles.modalCloseBtn}
              >
                <CloseOutlinedIcon sx={{ fontSize: 20 }} />
              </button>
            </div>

            <div style={styles.modalBody}>
              <p style={{ fontSize: '13.5px', color: '#334155', lineHeight: 1.5, margin: 0 }}>
                Hasil verifikasi stok opname periode <strong>{effectiveBulan} {effectiveYear}</strong>:
              </p>

              <div style={styles.modalSummaryBox}>
                <div style={styles.modalSummaryRow}>
                  <span>Total Modul:</span>
                  <strong>{currentItems.length} modul</strong>
                </div>
                <div style={styles.modalSummaryRow}>
                  <span>Modul Disetujui:</span>
                  <strong style={{ color: '#16a34a' }}>{disetujuiCount} modul</strong>
                </div>
                <div style={styles.modalSummaryRow}>
                  <span>Modul Ditolak:</span>
                  <strong style={{ color: ditolakCount > 0 ? '#dc2626' : '#64748b' }}>
                    {ditolakCount} modul
                  </strong>
                </div>
              </div>

              {reservedConflictItems.length > 0 && (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '10px 12px',
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#991b1b',
                    lineHeight: '1.5'
                  }}
                >
                  <strong style={{ display: 'block', marginBottom: '4px' }}>
                    Perhatian: Stok fisik lebih kecil dari stok yang sedang dipesan
                  </strong>
                  {reservedConflictItems.map((it) => (
                    <div key={it.id}>
                      • <strong>{it.nama}</strong>: fisik {it.inputFisik} &lt; dipesan {it.stokReserved}
                    </div>
                  ))}
                </div>
              )}

              {ditolakCount > 0 ? (
                <div style={{ marginTop: '14px' }}>
                  <label
                    style={{
                      fontSize: '12.5px',
                      fontWeight: '600',
                      color: '#1e293b',
                      display: 'block',
                      marginBottom: '6px'
                    }}
                  >
                    Catatan
                  </label>
                  <textarea
                    rows={4}
                    value={alasanPenolakan}
                    onChange={(e) => {
                      setAlasanPenolakan(e.target.value);
                      if (errorAlasan) setErrorAlasan('');
                    }}
                    placeholder="Contoh: Mohon hitung ulang fisik modul Asasi karena ada selisih. Modul lainnya sudah sesuai."
                    className="input-focus-green"
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '8px',
                      border: `1px solid ${errorAlasan ? '#dc2626' : '#dce4de'}`,
                      fontSize: '13px',
                      fontFamily: 'inherit',
                      boxSizing: 'border-box',
                      outline: 'none',
                      resize: 'vertical'
                    }}
                  />
                  {errorAlasan && (
                    <span style={{ fontSize: '12px', color: '#dc2626', display: 'block', marginTop: '4px' }}>
                      {errorAlasan}
                    </span>
                  )}
                </div>
              ) : null}
            </div>

            <div style={styles.modalFooter}>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setIsModalKirimVerifikasiOpen(false);
                  setErrorAlasan('');
                }}
                className="btn-secondary-outline"
                style={{ ...styles.btnModalBatal, opacity: isSubmitting ? 0.6 : 1 }}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleKirimVerifikasiFinal}
                className="btn-primary-green"
                style={{ ...styles.btnModalConfirmSetujui, opacity: isSubmitting ? 0.7 : 1, cursor: isSubmitting ? 'not-allowed' : 'pointer' }}
              >
                <SendOutlinedIcon sx={{ fontSize: 18 }} />
                <span>{isSubmitting ? 'Mengirim...' : 'Kirim Sekarang'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  layoutContainer: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#f8faf9',
    fontFamily: "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
  },
  mainWrapper: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflowX: 'hidden',
    backgroundColor: '#f8faf9'
  },
  contentBody: {
    padding: '24px 32px 100px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px'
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
  },

  // Banners
  rejectionBanner: {
    padding: '14px 18px',
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderLeft: '4px solid #dc2626',
    borderRadius: '10px'
  },
  statusBannerBase: {
    borderRadius: '10px',
    padding: '14px 18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px'
  },
  statusBannerApproved: {
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderLeft: '4px solid #16a34a'
  },
  statusBannerWaiting: {
    backgroundColor: '#fffbeb',
    border: '1px solid #fde68a',
    borderLeft: '4px solid #d97706'
  },
  statusBannerDraft: {
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    borderLeft: '4px solid #0284c7'
  },
  statusBannerEmpty: {
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderLeft: '4px solid #94a3b8'
  },

  // Filter Card
  filterCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '16px 20px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
    flexWrap: 'nowrap',
    gap: '12px'
  },
  filterLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'nowrap',
    flex: '1 1 auto',
    minWidth: 0
  },
  searchWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flex: '1 1 200px',
    minWidth: '140px',
    maxWidth: '260px',
    borderRadius: '10px'
  },
  searchIcon: {
    position: 'absolute',
    left: '12px',
    pointerEvents: 'none'
  },
  searchInput: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '10px 14px 10px 38px',
    fontSize: '13px',
    border: '1px solid #23573c',
    borderRadius: '10px',
    outline: 'none',
    backgroundColor: '#f6faf7',
    fontFamily: 'inherit',
    color: '#1a3e2b'
  },
  customSelect: {
    padding: '10px 14px',
    fontSize: '13px',
    border: '1px solid #c7d9cd',
    borderRadius: '10px',
    outline: 'none',
    backgroundColor: '#f6faf7',
    color: '#1a3e2b',
    fontWeight: '600',
    fontFamily: 'inherit'
  },

  // Action Buttons Super Admin
  actionButtonsSuperAdmin: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexShrink: 0
  },
  btnSetujui: {
    height: '40px',
    padding: '0 18px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '13.5px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    boxShadow: '0 2px 6px rgba(35, 87, 60, 0.25)',
    transition: 'all 0.15s ease',
    whiteSpace: 'nowrap',
    flexShrink: 0
  },
  btnTolak: {
    height: '40px',
    padding: '0 16px',
    backgroundColor: '#fef2f2',
    color: '#dc2626',
    border: 'none',
    outline: 'none',
    borderRadius: '8px',
    fontSize: '13.5px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    transition: 'all 0.15s ease',
    whiteSpace: 'nowrap',
    flexShrink: 0
  },

  // Table Card
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    border: '1px solid #eef2ef',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
    overflow: 'hidden'
  },
  tableResponsive: {
    width: '100%',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch'
  },
  table: {
    width: '100%',
    minWidth: '980px',
    tableLayout: 'fixed',
    borderCollapse: 'collapse',
    fontSize: '13.5px',
    textAlign: 'left'
  },
  thRow: {
    backgroundColor: '#ebf2ed',
    borderBottom: '2px solid #dce4de'
  },
  th: {
    backgroundColor: '#ebf2ed',
    padding: '14px 10px',
    fontSize: '11.5px',
    fontWeight: '700',
    color: '#23573c',
    letterSpacing: '0.4px',
    whiteSpace: 'nowrap'
  },
  tr: {
    borderBottom: '1px solid #eef2ef',
    transition: 'background-color 0.12s ease'
  },
  td: {
    padding: '12px 10px',
    verticalAlign: 'middle',
    color: '#334155'
  },
  moduleNameMain: {
    fontWeight: '700',
    color: '#1a3e2b',
    fontSize: '13.5px',
    lineHeight: '1.4',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: '260px'
  },
  jenisTextPlainBold: {
    fontSize: '14px',
    color: '#1a3e2b',
    fontWeight: '700',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },
  badgeCocok: {
    display: 'inline-block',
    minWidth: '32px',
    padding: '4px 8px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '700',
    backgroundColor: '#f0fdf4',
    color: '#16a34a'
  },
  badgeSelisih: {
    display: 'inline-block',
    minWidth: '32px',
    padding: '4px 8px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '700',
    textAlign: 'center'
  },
  badgeDisetujui: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '105px',
    height: '28px',
    padding: '0 12px',
    backgroundColor: '#dcfce7',
    color: '#16a34a',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    border: '1px solid #16a34a',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },
  badgeMenunggu: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '105px',
    height: '28px',
    padding: '0 12px',
    backgroundColor: '#fef3c7',
    color: '#d97706',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    border: '1px solid #d97706',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },
  badgeDitolak: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '105px',
    height: '28px',
    padding: '0 12px',
    backgroundColor: '#fee2e2',
    color: '#dc2626',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    border: '1px solid #dc2626',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },
  badgeDraf: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '105px',
    height: '28px',
    padding: '0 12px',
    backgroundColor: '#e0f2fe',
    color: '#0284c7',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    border: '1px solid #0284c7',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },
  badgeSudahDiinput: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '105px',
    height: '28px',
    padding: '0 12px',
    backgroundColor: '#ecfdf5',
    color: '#047857',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    border: '1px solid #10b981',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },
  badgeBelumDiinput: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: '105px',
    height: '28px',
    padding: '0 12px',
    backgroundColor: '#f1f5f9',
    color: '#64748b',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '600',
    letterSpacing: '0.4px',
    border: '1px solid #94a3b8',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },

  // Pagination
  cardFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '14px 20px',
    backgroundColor: '#ffffff',
    borderTop: '1px solid #eef2ef'
  },
  pageInfo: {
    fontSize: '14px',
    color: '#64748b',
    fontWeight: '400'
  },
  paginationButtons: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  btnPageArrow: {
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
    justifyContent: 'center',
    transition: 'all 0.15s'
  },
  btnPageNum: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    border: '1px solid #dce4de',
    backgroundColor: '#ffffff',
    color: '#3d5246',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.15s'
  },
  btnPageNumActive: {
    backgroundColor: '#23573c',
    border: 'none',
    color: '#ffffff',
    fontWeight: '700',
    boxShadow: '0 2px 6px rgba(35, 87, 60, 0.3)'
  },
  btnKirimVerifikasi: {
    height: '40px',
    padding: '0 20px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    boxShadow: '0 2px 6px rgba(35, 87, 60, 0.25)',
    transition: 'all 0.15s ease'
  },

  // Modals
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99999,
    padding: '20px'
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    width: '100%',
    maxWidth: '480px',
    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
    overflow: 'hidden',
    animation: 'fadeIn 0.2s ease'
  },
  modalHeader: {
    padding: '18px 22px',
    borderBottom: '1px solid #eef2ef',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  modalIconBox: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  modalTitle: {
    fontSize: '16px',
    fontWeight: '700',
    color: '#1e293b',
    margin: 0
  },
  modalCloseBtn: {
    border: 'none',
    backgroundColor: 'transparent',
    color: '#94a3b8',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '4px'
  },
  modalBody: {
    padding: '20px 22px'
  },
  modalSummaryBox: {
    backgroundColor: '#f8faf9',
    border: '1px solid #eef2ef',
    borderRadius: '10px',
    padding: '12px 14px',
    marginTop: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  modalSummaryRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '12.5px',
    color: '#475569'
  },
  modalFooter: {
    padding: '14px 22px',
    backgroundColor: '#f8faf9',
    borderTop: '1px solid #eef2ef',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '10px'
  },
  btnModalBatal: {
    height: '38px',
    padding: '0 16px',
    backgroundColor: '#ffffff',
    color: '#23573c',
    border: '1.5px solid #23573c',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  btnModalConfirmSetujui: {
    height: '38px',
    padding: '0 18px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  }
};
