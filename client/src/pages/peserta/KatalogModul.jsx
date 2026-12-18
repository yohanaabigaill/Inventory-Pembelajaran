import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiRequest } from '../../utils/api';

// Icons
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import AddShoppingCartOutlinedIcon from '@mui/icons-material/AddShoppingCartOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import LocalMallOutlinedIcon from '@mui/icons-material/LocalMallOutlined';
import Skeleton from '@mui/material/Skeleton';

// Custom Dropdown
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
      : value;

  return (
    <div
      ref={containerRef}
      className={`custom-dropdown-container ${className}`}
      style={{ position: 'relative', userSelect: 'none', ...style }}
    >
      <div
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

// Filter status stok
const STATUS_STOK_OPTIONS = [
  'Semua Status',
  'Tersedia',
  'Pre-Order (PO)'
];

// Hitung stok tersedia modul (stok fisik dikurangi stok yang sedang dipesan)
const getStokTersedia = (item) => {
  if (item.stokTersedia !== undefined && item.stokTersedia !== null) {
    return Number(item.stokTersedia);
  }
  const fisik = Number(item.stokFisik !== undefined ? item.stokFisik : item.stok || 0);
  const reserved = Number(item.stokReserved || 0);
  return Math.max(0, fisik - reserved);
};

export default function KatalogModul() {
  const navigate = useNavigate();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKategori, setSelectedKategori] = useState('Semua Jenis');
  const [selectedStatusStok, setSelectedStatusStok] = useState('Semua Status');
  const [isLoading, setIsLoading] = useState(true);
  const [moduls, setModuls] = useState([]);
  const [jenisList, setJenisList] = useState([]);
  const [brokenCovers, setBrokenCovers] = useState({});

  // Cart State
  const [cartItems, setCartItems] = useState([]);

  // Toast Notifikasi
  const [notification, setNotification] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setNotification({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setNotification(null);
    }, 3200);
  };

  useEffect(() => {
    let isMounted = true;

    const loadKatalog = async () => {
      setIsLoading(true);
      try {
        const [modulRes, jenisRes, cartRes] = await Promise.all([
          apiRequest('/api/modul'),
          apiRequest('/api/jenis-modul'),
          apiRequest('/api/keranjang').catch(() => null),
        ]);
        if (!isMounted) return;
        setModuls(Array.isArray(modulRes?.data) ? modulRes.data : []);
        setJenisList(Array.isArray(jenisRes?.data) ? jenisRes.data : []);
        if (Array.isArray(cartRes?.data)) {
          setCartItems(cartRes.data);
        }
      } catch (err) {
        if (!isMounted) return;
        showToast(err.message || 'Gagal memuat katalog modul.', 'error');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadKatalog();

    return () => {
      isMounted = false;
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  const jenisFilterOptions = useMemo(() => {
    return [
      { value: 'Semua Jenis', label: 'Semua Jenis' },
      ...jenisList.map((j) => ({ value: j.id, label: j.nama })),
    ];
  }, [jenisList]);

  // Filter modul berdasarkan pencarian, kategori, dan status stok
  const filteredModuls = moduls.filter((item) => {
    const stokTersedia = getStokTersedia(item);
    const matchSearch = (item.nama || item.judul_modul || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchKategori =
      selectedKategori === 'Semua Jenis' ||
      Number(item.jenis_id) === Number(selectedKategori);
    const matchStock =
      selectedStatusStok === 'Semua Status' ||
      (selectedStatusStok === 'Tersedia' && stokTersedia > 0) ||
      (selectedStatusStok === 'Pre-Order (PO)' && stokTersedia === 0);
    return matchSearch && matchKategori && matchStock;
  });

  const formatRupiah = (number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(number);
  };

  // Tambah modul ke keranjang
  const handleAddToCart = async (modul) => {
    const stokTersedia = getStokTersedia(modul);
    const isPo = stokTersedia === 0;

    try {
      const res = await apiRequest('/api/keranjang', {
        method: 'POST',
        body: JSON.stringify({
          modul_id: modul.id,
          jumlah: 1,
        }),
      });
      if (Array.isArray(res?.data)) {
        setCartItems(res.data);
      }
      showToast(
        res?.message ||
          (isPo
            ? 'Modul Pre-Order ditambahkan ke keranjang'
            : 'Berhasil ditambahkan ke keranjang')
      );
    } catch (err) {
      showToast(err.message || 'Gagal menambahkan modul ke keranjang.', 'error');
    }
  };

  // Beli Langsung  Menuju ke Halaman Checkout
  const handleBuyNow = (modul) => {
    const stokTersedia = getStokTersedia(modul);
    const isPo = stokTersedia === 0;
    navigate('/checkout', {
      state: {
        items: [{ ...modul, qty: 1, isPo, stok: stokTersedia }],
        canEditQty: true,
        from: 'katalog'
      }
    });
  };

  return (
    <div style={styles.layoutContainer}>
      {/* Sidebar role santri */}
      <Sidebar
        role="santri"
        activeMenu="Katalog Modul"
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      <div style={styles.mainWrapper}>
        {/* Navbar */}
        <Navbar
          title="Katalog Modul"
          onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        />

        <main style={styles.contentBody}>
          {/* Toast Notifikasi */}
          {notification && (
            <div
              className="toast-responsive"
              style={{
                ...styles.toast,
                backgroundColor: notification.type === 'error' ? '#dc2626' : '#23573c'
              }}
            >
              {notification.type === 'error' ? (
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 20 }} />
              ) : (
                <CheckCircleOutlinedIcon sx={{ fontSize: 20 }} />
              )}
              <span>{notification.message}</span>
            </div>
          )}

          {/* Filter Card */}
          <div className="filter-card-responsive" style={styles.filterCard}>
            <div className="filter-left-responsive" style={styles.filterLeft}>
              {/* Search Bar */}
              <div className="search-wrapper-responsive" style={styles.searchWrapper}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#5b7566"
                  strokeWidth="2"
                  style={styles.searchIcon}
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  placeholder="Cari judul modul..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input-responsive"
                  style={styles.searchInput}
                />
              </div>

              {/* Dropdown Jenis Modul */}
              <CustomDropdown
                value={selectedKategori}
                onChange={(val) => setSelectedKategori(val)}
                options={jenisFilterOptions}
                className="select-wrapper-responsive"
                style={{ width: '180px' }}
                selectStyle={styles.customSelect}
                arrowColor="#1a3e2b"
              />

              {/* Dropdown Status Stok */}
              <CustomDropdown
                value={selectedStatusStok}
                onChange={(val) => setSelectedStatusStok(val)}
                options={STATUS_STOK_OPTIONS}
                className="select-wrapper-responsive"
                style={{ width: '160px' }}
                selectStyle={styles.customSelect}
                arrowColor="#1a3e2b"
              />
            </div>
          </div>

          {/* Grid Modul */}
          <div className="catalog-grid-responsive" style={styles.catalogGrid}>
            {isLoading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} style={styles.modulCard}>
                  <div style={{ ...styles.coverWrapper, padding: 0 }}>
                    <Skeleton variant="rectangular" width="100%" height={300} animation="wave" sx={{ bgcolor: '#e5e7eb' }} />
                  </div>
                  <div style={styles.cardContent}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <Skeleton variant="text" width="40%" height={18} animation="wave" />
                      <Skeleton variant="text" width="25%" height={18} animation="wave" />
                    </div>
                    <Skeleton variant="text" width="85%" height={26} sx={{ my: 0.5 }} animation="wave" />
                    <Skeleton variant="text" width="50%" height={22} sx={{ mb: 1.5 }} animation="wave" />
                    <Skeleton variant="rectangular" width="100%" height={40} sx={{ borderRadius: '10px', bgcolor: '#e5e7eb' }} animation="wave" />
                  </div>
                </div>
              ))
            ) : (
              <>
                {filteredModuls.map((item) => {
                  const stokTersedia = getStokTersedia(item);
                  const isPo = stokTersedia === 0;
              return (
                <div
                  key={item.id}
                  className="modul-card-hover"
                  style={styles.modulCard}
                >
                  {/* Gambar Cover Modul */}
                  <div style={styles.coverWrapper}>
                    {item.cover && !brokenCovers[item.id] ? (
                      <img
                        src={item.cover}
                        alt={item.nama}
                        style={styles.coverImage}
                        onError={() => setBrokenCovers((prev) => ({ ...prev, [item.id]: true }))}
                      />
                    ) : (
                      <div style={{ color: '#64748b', fontSize: '12px', fontWeight: '600' }}>
                        Belum ada foto
                      </div>
                    )}
                  </div>

                  {/* Isi Card */}
                  <div style={styles.cardContent}>
                    {/* Baris Atas: Kategori (kiri) & Stok (kanan) */}
                    <div style={styles.cardTopRow}>
                      <span style={styles.cardJenis}>{item.kategori}</span>
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: '600',
                          color: stokTersedia > 0 ? '#475569' : '#b45309',
                          backgroundColor: stokTersedia > 0 ? 'transparent' : '#fef3c7',
                          padding: stokTersedia > 0 ? '0' : '2px 7px',
                          borderRadius: stokTersedia > 0 ? '0' : '5px',
                          border: stokTersedia > 0 ? 'none' : '1px solid #fde68a'
                        }}
                      >
                        {stokTersedia > 0 ? `Stok: ${stokTersedia}` : 'Pre-Order (PO)'}
                      </span>
                    </div>

                    <h3 style={styles.modulTitle}>
                      {item.nama}
                    </h3>

                    {/* Harga Jual */}
                    <div style={styles.priceRow}>
                      <span style={styles.priceValue}>{formatRupiah(item.hargaJual)}</span>
                    </div>

                    {/* Tombol Aksi */}
                    <div style={styles.cardActionRow}>
                      {/* Tombol + Keranjang */}
                      <button
                        type="button"
                        onClick={() => handleAddToCart(item)}
                        className="btn-secondary-outline"
                        style={styles.btnTambahKeranjang}
                      >
                        <AddShoppingCartOutlinedIcon sx={{ fontSize: 18 }} />
                        <span>Keranjang</span>
                      </button>

                      {/* Tombol Beli */}
                      <button
                        type="button"
                        onClick={() => handleBuyNow(item)}
                        className="btn-primary-green"
                        style={{
                          ...styles.btnBeliLangsung,
                          backgroundColor: isPo ? '#b45309' : '#23573c'
                        }}
                      >
                        <LocalMallOutlinedIcon sx={{ fontSize: 17 }} />
                        <span>{isPo ? 'Pesan PO' : 'Beli'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredModuls.length === 0 && (
              <div style={styles.emptyContainer}>
                <p style={{ margin: 0, fontWeight: '600', color: '#475569', fontSize: '14px' }}>
                  {searchTerm || selectedKategori !== 'Semua Jenis' || selectedStatusStok !== 'Semua Status'
                    ? 'Tidak ada modul yang sesuai dengan pencarian.'
                    : 'Belum ada data modul.'}
                </p>
              </div>
            )}
              </>
            )}
          </div>
        </main>
      </div>


      <button
        type="button"
        onClick={() => navigate('/keranjang')}
        className="cart-floating-btn"
        style={styles.floatingCartBtn}
        aria-label="Buka Keranjang Belanja"
      >
        <ShoppingCartOutlinedIcon sx={{ fontSize: 26, color: '#ffffff' }} />
        {cartItems.length > 0 && (
          <span style={styles.floatingCartBadge}>
            {cartItems.length}
          </span>
        )}
      </button>
    </div>
  );
}

const styles = {
  layoutContainer: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#f8faf9',
    fontFamily: "'Poppins', sans-serif"
  },
  mainWrapper: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflowX: 'hidden',
    backgroundColor: '#f8faf9'
  },
  contentBody: {
    padding: '24px 32px 40px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px'
  },
  filterCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '16px 20px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
    flexWrap: 'wrap',
    gap: '12px'
  },
  filterLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap'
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
    backgroundColor: '#f6faf7',
    fontFamily: 'inherit'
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
  btnKeranjangHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 18px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    borderRadius: '10px',
    border: 'none',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(35, 87, 60, 0.22)',
    transition: 'all 0.2s ease',
    marginLeft: 'auto'
  },
  cartBadgeCount: {
    backgroundColor: '#ffffff',
    color: '#23573c',
    fontSize: '11.5px',
    fontWeight: '800',
    padding: '1px 7px',
    borderRadius: '12px',
    marginLeft: '2px'
  },
  catalogGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: '22px',
    width: '100%'
  },
  modulCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    userSelect: 'none',
    border: '1px solid #e2e8f0',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease'
  },
  coverWrapper: {
    position: 'relative',
    width: '100%',
    height: '300px',
    backgroundColor: '#f4f7f5',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '6px 8px',
    boxSizing: 'border-box'
  },
  coverImage: {
    maxWidth: '100%',
    maxHeight: '100%',
    width: 'auto',
    height: '100%',
    objectFit: 'contain',
    borderRadius: '6px',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.08)',
    display: 'block',
    transition: 'transform 0.35s ease'
  },
  cardContent: {
    padding: '16px 18px 18px',
    display: 'flex',
    flexDirection: 'column',
    flex: 1
  },
  cardTopRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '6px'
  },
  cardJenis: {
    display: 'inline-block',
    backgroundColor: '#eaf7ef',
    border: '1px solid #23573c',
    borderRadius: '8px',
    padding: '2px 8px',
    fontSize: '11px',
    fontWeight: '700',
    color: '#23573c'
  },
  modulTitle: {
    fontSize: '16.5px',
    fontWeight: '700',
    color: '#0f172a',
    margin: '0 0 6px 0',
    lineHeight: 1.3
  },
  priceRow: {
    display: 'flex',
    alignItems: 'center',
    marginBottom: '14px'
  },
  priceValue: {
    fontSize: '17px',
    fontWeight: '800',
    color: '#23573c',
    lineHeight: 1.2
  },
  cardActionRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    marginTop: 'auto'
  },
  btnTambahKeranjang: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '5px',
    padding: '9px 8px',
    borderRadius: '10px',
    border: '1px solid #23573c',
    backgroundColor: '#eaf7ef',
    color: '#23573c',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    fontFamily: 'inherit',
    height: '38px',
    boxSizing: 'border-box',
    whiteSpace: 'nowrap'
  },
  btnBeliLangsung: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '5px',
    padding: '9px 8px',
    borderRadius: '10px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    boxShadow: '0 3px 8px rgba(35, 87, 60, 0.22)',
    fontFamily: 'inherit',
    height: '38px',
    boxSizing: 'border-box',
    whiteSpace: 'nowrap'
  },
  btnStokHabis: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '10px 12px',
    borderRadius: '10px',
    border: 'none',
    backgroundColor: '#e2e8f0',
    color: '#94a3b8',
    fontSize: '12.5px',
    fontWeight: '700',
    marginTop: 'auto',
    cursor: 'not-allowed',
    fontFamily: 'inherit',
    minHeight: '38px',
    boxSizing: 'border-box'
  },
  emptyContainer: {
    gridColumn: '1 / -1',
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    padding: '40px 20px',
    textAlign: 'center',
    border: '1px solid #e2e8f0'
  },
  floatingCartBtn: {
    position: 'fixed',
    bottom: '28px',
    right: '32px',
    width: '56px',
    height: '56px',
    borderRadius: '50%',
    backgroundColor: '#23573c',
    border: 'none',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 8px 24px rgba(35, 87, 60, 0.38)',
    zIndex: 990,
    transition: 'transform 0.2s ease, box-shadow 0.2s ease'
  },
  floatingCartBadge: {
    position: 'absolute',
    top: '-4px',
    right: '-4px',
    backgroundColor: '#ef4444',
    color: '#ffffff',
    fontSize: '11.5px',
    fontWeight: '800',
    minWidth: '22px',
    height: '22px',
    borderRadius: '11px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0 5px',
    boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
    border: '2px solid #ffffff'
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
    backgroundColor: '#23573c',
    fontSize: '14px',
    fontWeight: '600',
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.22)',
    animation: 'fadeIn 0.25s ease',
    maxWidth: 'calc(100vw - 48px)'
  }
};
