import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiRequest } from '../../utils/api';

// Icons
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';

const STATUS_FILTER_OPTIONS = [
  'Semua Status',
  'Habis',
  'Stok Menipis'
];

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

  const displayLabel = typeof value === 'string' ? value : (value?.label || value);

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
                key={optVal}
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

export default function Dashboard() {
  const navigate = useNavigate();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [stats, setStats] = useState({
    total_judul_modul: 0,
    total_stok_fisik: 0,
    total_santri: 0
  });
  const [lowStockModuls, setLowStockModuls] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [statusFilter, setStatusFilter] = useState('Semua Status');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setFetchError('');
    try {
      const res = await apiRequest('/api/dashboard');
      const payload = res?.data || {};
      setStats({
        total_judul_modul: Number(payload.stats?.total_judul_modul ?? 0),
        total_stok_fisik: Number(payload.stats?.total_stok_fisik ?? 0),
        total_santri: Number(payload.stats?.total_santri ?? 0)
      });
      setLowStockModuls(Array.isArray(payload.low_stock_moduls) ? payload.low_stock_moduls : []);
    } catch (err) {
      setFetchError(err.message || 'Gagal memuat data dashboard.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Filter berdasarkan status (Semua Status / Habis / Stok Menipis)
  const filteredLowStockModuls = useMemo(() => {
    if (statusFilter === 'Habis') {
      return lowStockModuls.filter((m) => Number(m.stok) === 0);
    }
    if (statusFilter === 'Stok Menipis') {
      return lowStockModuls.filter((m) => Number(m.stok) > 0 && Number(m.stok) <= 5);
    }
    return lowStockModuls;
  }, [lowStockModuls, statusFilter]);

  // Pagination
  const totalPages = Math.ceil(filteredLowStockModuls.length / itemsPerPage) || 1;
  const paginatedLowStockModuls = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredLowStockModuls.slice(start, start + itemsPerPage);
  }, [filteredLowStockModuls, currentPage]);

  // Statistik Utama
  const totalJudulModul = stats.total_judul_modul;
  const totalStokFisik = stats.total_stok_fisik;
  const totalSantri = stats.total_santri;

  return (
    <div style={styles.layoutContainer}>
      {/* Sidebar */}
      <Sidebar
        role="admin"
        activeMenu="Dashboard"
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      <div style={styles.mainWrapper}>
        {/* Navbar */}
        <Navbar
          title="Dashboard"
          onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        />

        {/* Content Body */}
        <main style={styles.contentBody} className="content-body-responsive">
          {/* 3 KARTU STATISTIK */}
          <div style={styles.statsGrid} className="stats-grid-responsive">
            {/* Card 1: Total Judul Modul */}
            <div style={styles.statCard}>
              <div style={styles.statInfo}>
                <div style={styles.statLabel}>Total Judul Modul</div>
                <div style={styles.statValue}>{isLoading ? '...' : totalJudulModul}</div>
              </div>
              <div style={{ ...styles.statIconBox, backgroundColor: '#e8f5ed', color: '#23573c' }}>
                <MenuBookOutlinedIcon sx={{ fontSize: 26 }} />
              </div>
            </div>

            {/* Card 2: Total Stok Fisik */}
            <div style={styles.statCard}>
              <div style={styles.statInfo}>
                <div style={styles.statLabel}>Total Stok Fisik</div>
                <div style={styles.statValue}>{isLoading ? '...' : totalStokFisik.toLocaleString('id-ID')}</div>
              </div>
              <div style={{ ...styles.statIconBox, backgroundColor: '#e8f5ed', color: '#23573c' }}>
                <Inventory2OutlinedIcon sx={{ fontSize: 26 }} />
              </div>
            </div>

            {/* Card 3: Total Santri */}
            <div style={styles.statCard}>
              <div style={styles.statInfo}>
                <div style={styles.statLabel}>Total Santri</div>
                <div style={styles.statValue}>{isLoading ? '...' : totalSantri}</div>
              </div>
              <div style={{ ...styles.statIconBox, backgroundColor: '#e8f5ed', color: '#23573c' }}>
                <PeopleAltOutlinedIcon sx={{ fontSize: 26 }} />
              </div>
            </div>
          </div>

          {/* DAFTAR MODUL DENGAN STOK MENIPIS */}
          <div style={styles.cardSection}>
              <div style={styles.cardHeader}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={styles.sectionIconBoxWarning}>
                    <WarningAmberRoundedIcon sx={{ fontSize: 20, color: '#dc2626' }} />
                  </div>
                  <div>
                    <h2 style={styles.cardTitle}>Daftar Modul Stok Menipis</h2>
                  </div>
                </div>

                <CustomDropdown
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    setCurrentPage(1);
                  }}
                  options={STATUS_FILTER_OPTIONS}
                  className="select-wrapper-responsive"
                  style={{ width: '170px' }}
                  selectStyle={styles.customSelect}
                  arrowColor="#1a3e2b"
                />
              </div>

              {fetchError ? (
                <div style={styles.emptyBox}>
                  <WarningAmberRoundedIcon sx={{ fontSize: 40, color: '#dc2626', marginBottom: '8px' }} />
                  <div style={{ fontWeight: '700', color: '#dc2626', fontSize: '14.5px' }}>
                    {fetchError}
                  </div>
                  <button
                    type="button"
                    onClick={fetchDashboardData}
                    className="btn-primary-green"
                    style={{ ...styles.btnRestockTable, marginTop: '12px' }}
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : (
                <>
                  <div style={styles.tableContainer}>
                    <table style={styles.table}>
                      <thead>
                        <tr style={styles.thRow}>
                          <th style={{ ...styles.th, width: '40px', textAlign: 'center' }}>NO</th>
                          <th style={styles.th}>JUDUL MODUL</th>
                          <th style={styles.th}>JENIS</th>
                          <th style={{ ...styles.th, textAlign: 'center' }}>STOK MODUL</th>
                          <th style={styles.th}>STATUS</th>
                          <th style={{ ...styles.th, textAlign: 'center' }}>AKSI</th>
                        </tr>
                      </thead>
                      <tbody>
                        {isLoading ? (
                          <tr>
                            <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                              Memuat data dashboard...
                            </td>
                          </tr>
                        ) : paginatedLowStockModuls.length > 0 ? (
                          paginatedLowStockModuls.map((modul, idx) => {
                            const isHabis = modul.stok === 0;
                            const rowNumber = (currentPage - 1) * itemsPerPage + idx + 1;

                            return (
                              <tr key={modul.id} style={styles.tr}>
                                <td style={{ ...styles.td, textAlign: 'center', color: '#64748b', fontWeight: '600' }}>
                                  {rowNumber}
                                </td>
                                <td style={styles.td}>
                                  <div style={styles.namaModulOnly}>
                                    {modul.nama}
                                  </div>
                                </td>
                                <td style={styles.td}>
                                  <div style={styles.jenisTextPlainBold}>
                                    {modul.kategori}
                                  </div>
                                </td>
                                <td style={{ ...styles.td, textAlign: 'center' }}>
                                  <div>
                                    <span style={styles.stokValue}>
                                      {modul.stokFisik !== undefined ? modul.stokFisik : modul.stok}
                                    </span>
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        color: Number(modul.stokTersedia ?? modul.stok) > 0 ? '#16a34a' : '#dc2626',
                                        display: 'block',
                                        marginTop: '2px',
                                        whiteSpace: 'nowrap'
                                      }}
                                    >
                                      Tersedia: {modul.stokTersedia !== undefined ? modul.stokTersedia : modul.stok}
                                      {Boolean(modul.stokReserved) && (
                                        <span style={{ color: '#d97706', fontWeight: '600', marginLeft: '4px' }}>
                                          ({modul.stokReserved} dipesan)
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                </td>
                                <td style={styles.td}>
                                  {isHabis ? (
                                    <span style={styles.statusHabisNoDot}>Habis</span>
                                  ) : (
                                    <span style={styles.statusMenipisNoDot}>Stok Menipis</span>
                                  )}
                                </td>
                                <td style={{ ...styles.td, textAlign: 'center' }}>
                                  <button
                                    type="button"
                                    onClick={() => navigate('/modul-masuk')}
                                    className="btn-primary-green"
                                    style={styles.btnRestockTable}
                                  >
                                    <AddCircleOutlineOutlinedIcon sx={{ fontSize: 16 }} />
                                    <span>Tambah</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="6" style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '14px' }}>
                              {statusFilter !== 'Semua Status'
                                ? 'Tidak ada data modul yang sesuai dengan pencarian.'
                                : 'Semua stok modul terpenuhi.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="pagination-responsive" style={styles.cardFooter}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                      <div style={styles.pageInfo}>
                        {filteredLowStockModuls.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} - {Math.min(currentPage * itemsPerPage, filteredLowStockModuls.length)} dari {filteredLowStockModuls.length}
                      </div>
                      <div style={styles.paginationButtons}>
                        <button
                          type="button"
                          disabled={currentPage === 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          className="btn-page-arrow"
                          style={{ ...styles.btnPageArrow, opacity: currentPage === 1 ? 0.4 : 1 }}
                        >
                          &lt;
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                          <button
                            type="button"
                            key={num}
                            onClick={() => setCurrentPage(num)}
                            className={`btn-page-num ${currentPage === num ? 'active' : ''}`}
                            style={{
                              ...styles.btnPageNum,
                              ...(currentPage === num ? styles.btnPageNumActive : {})
                            }}
                          >
                            {num}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={currentPage === totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          className="btn-page-arrow"
                          style={{ ...styles.btnPageArrow, opacity: currentPage === totalPages ? 0.4 : 1 }}
                        >
                          &gt;
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
          </div>
        </main>
      </div>
    </div>
  );
}

// Status Badge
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
    padding: '24px 32px 60px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px'
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '16px'
  },
  statCard: {
    backgroundColor: '#ffffff',
    borderRadius: '14px',
    border: '1px solid #eef2ef',
    borderLeft: '4px solid #23573c',
    padding: '18px 20px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '14px',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.03)'
  },
  statInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  statLabel: {
    fontSize: '14px',
    fontWeight: '600',
    color: '#475569',
    lineHeight: '1.3'
  },
  statValue: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#1a3e2b',
    lineHeight: '1.2'
  },
  statIconBox: {
    width: '46px',
    height: '46px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  cardSection: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #dce4de',
    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.02)'
  },
  cardHeader: {
    padding: '16px 20px',
    borderBottom: '1px solid #edf2ef',
    borderTopLeftRadius: '16px',
    borderTopRightRadius: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    flexWrap: 'wrap'
  },
  customSelect: {
    padding: '9px 14px',
    fontSize: '13px',
    fontWeight: '500',
    border: '1px solid #c7d9cd',
    borderRadius: '10px',
    outline: 'none',
    backgroundColor: '#f6faf7',
    color: '#1a3e2b',
    cursor: 'pointer'
  },
  sectionIconBoxWarning: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    backgroundColor: '#fee2e2',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  cardTitle: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#1a3e2b',
    fontFamily: "'Poppins', sans-serif",
    margin: 0,
    lineHeight: 1.2
  },
  tableContainer: {
    overflowX: 'auto',
    width: '100%'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left'
  },
  thRow: {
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
  stokValue: {
    fontWeight: '700',
    fontSize: '14px',
    color: '#162a20'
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
  btnRestockTable: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 12px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow: '0 1px 3px rgba(35, 87, 60, 0.2)',
    transition: 'all 0.15s ease'
  },
  emptyBox: {
    padding: '36px 20px',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    borderBottomLeftRadius: '16px',
    borderBottomRightRadius: '16px'
  },
  cardFooter: {
    minHeight: '64px',
    boxSizing: 'border-box',
    padding: '16px 24px',
    backgroundColor: '#ffffff',
    borderTop: '1px solid #edf2ef',
    borderBottomLeftRadius: '16px',
    borderBottomRightRadius: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '16px'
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
  }
};
