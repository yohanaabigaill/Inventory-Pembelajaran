import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiRequest, addOrderItemsToKeranjang } from '../../utils/api';

// Icons
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import PaymentOutlinedIcon from '@mui/icons-material/PaymentOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import ZoomInOutlinedIcon from '@mui/icons-material/ZoomInOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import html2pdf from 'html2pdf.js';
import logoRsq from '../../assets/logo rsq.jpeg';

import {
  isOrderExpired,
  isTransferBankOrder,
  getOrderProofHistory,
  REJECTION_TYPES
} from '../../utils/stockManager';

export default function DetailPesanan() {
  const navigate = useNavigate();
  const { id } = useParams();
  const location = useLocation();

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [copiedBank, setCopiedBank] = useState(false);
  const [showLightbox, setShowLightbox] = useState(false);
  const [lightboxImg, setLightboxImg] = useState('');
  const [lightboxTitle, setLightboxTitle] = useState('Bukti Foto');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [newProofFile, setNewProofFile] = useState(null);
  const [newProofRawFile, setNewProofRawFile] = useState(null);
  const [isSubmittingProof, setIsSubmittingProof] = useState(false);
  const [showKwitansiModal, setShowKwitansiModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showKonfirmasiSelesai, setShowKonfirmasiSelesai] = useState(false);
  const [buktiSampaiFile, setBuktiSampaiFile] = useState(null);
  const [buktiSampaiRawFile, setBuktiSampaiRawFile] = useState(null);
  const [isSubmittingSelesai, setIsSubmittingSelesai] = useState(false);
  const [failedCovers, setFailedCovers] = useState({});

  // Toast
  const [notification, setNotification] = useState(null);
  const notifTimerRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    setNotification({ message, type });
    notifTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 3500);
  };

  // Ambil data order
  const [order, setOrder] = useState(() => {
    if (location.state?.order && (!id || location.state.order.id === id)) {
      return location.state.order;
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(() => !(location.state?.order && (!id || location.state.order.id === id)) && Boolean(id));
  const [fetchError, setFetchError] = useState('');
  const [isReordering, setIsReordering] = useState(false);

  const targetOrderId = id || location.state?.order?.id;

  const fetchOrderDetail = useCallback(async ({ silent = false } = {}) => {
    if (!targetOrderId) {
      setIsLoading(false);
      return;
    }
    if (!silent) {
      setIsLoading(true);
      setFetchError('');
    }
    try {
      const res = await apiRequest(`/api/pesanan/${targetOrderId}`);
      if (res?.data) {
        setOrder(res.data);
      }
    } catch (err) {
      if (err.status === 404) {
        setOrder(null);
      } else if (!silent) {
        setFetchError(err.message || 'Gagal memuat detail pesanan.');
      }
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, [targetOrderId]);

  useEffect(() => {
    window.scrollTo(0, 0);
    fetchOrderDetail({ silent: Boolean(location.state?.order && (!id || location.state.order.id === id)) });
  }, [fetchOrderDetail, id, location.state]);

  const expirySyncedRef = useRef(false);
  useEffect(() => {
    expirySyncedRef.current = false;
  }, [order?.id, order?.statusPembayaran]);

  useEffect(() => {
    const checkExpired = () => {
      if (!expirySyncedRef.current && order && isOrderExpired(order, Date.now())) {
        expirySyncedRef.current = true;
        setNewProofFile(null);
        setNewProofRawFile(null);
        fetchOrderDetail({ silent: true });
      }
    };

    checkExpired();
    if (order && (order.status === 'Kedaluwarsa' || order.statusPembayaran === 'Kedaluwarsa')) {
      setNewProofFile(null);
      setNewProofRawFile(null);
    }
    const interval = setInterval(checkExpired, 30000);
    return () => clearInterval(interval);
  }, [order, fetchOrderDetail]);

  // Kunci scroll saat lightbox atau modal batal atau modal kuitansi/selesai terbuka
  useEffect(() => {
    if (showLightbox || isCancelling || showKwitansiModal || showInvoiceModal || showKonfirmasiSelesai) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [showLightbox, isCancelling, showKwitansiModal, showInvoiceModal, showKonfirmasiSelesai]);

  const formatRupiah = (number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(number);
  };

  const formatTanggal = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      if (dateStr.includes('/')) {
        const datePart = dateStr.split(' ')[0];
        const parts = datePart.split('/');
        if (parts.length === 3) {
          const [d, m, y] = parts;
          return `${parseInt(d, 10)} ${monthNames[parseInt(m, 10) - 1] || m} ${y}`;
        }
      }
      if (dateStr.includes('-')) {
        const datePart = dateStr.split(' ')[0];
        const [year, month, day] = datePart.split('-');
        if (year && month && day) {
          return `${parseInt(day, 10)} ${monthNames[parseInt(month, 10) - 1] || month} ${year}`;
        }
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  // Unduh PDF Kuitansi
  const terbilang = (nominal) => {
    const angka = Math.floor(Math.abs(Number(nominal) || 0));
    const bilangan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if (angka < 12) return bilangan[angka];
    if (angka < 20) return terbilang(angka - 10) + ' Belas';
    if (angka < 100) return terbilang(Math.floor(angka / 10)) + ' Puluh' + (angka % 10 !== 0 ? ' ' + terbilang(angka % 10) : '');
    if (angka < 200) return 'Seratus' + (angka % 100 !== 0 ? ' ' + terbilang(angka % 100) : '');
    if (angka < 1000) return terbilang(Math.floor(angka / 100)) + ' Ratus' + (angka % 100 !== 0 ? ' ' + terbilang(angka % 100) : '');
    if (angka < 2000) return 'Seribu' + (angka % 1000 !== 0 ? ' ' + terbilang(angka % 1000) : '');
    if (angka < 1000000) return terbilang(Math.floor(angka / 1000)) + ' Ribu' + (angka % 1000 !== 0 ? ' ' + terbilang(angka % 1000) : '');
    if (angka < 1000000000) return terbilang(Math.floor(angka / 1000000)) + ' Juta' + (angka % 1000000 !== 0 ? ' ' + terbilang(angka % 1000000) : '');
    return terbilang(Math.floor(angka / 1000000000)) + ' Miliar' + (angka % 1000000000 !== 0 ? ' ' + terbilang(angka % 1000000000) : '');
  };

  // Unduh PDF Invoice
  const handlePrintInvoice = () => {
    const element = document.getElementById('printable-invoice');
    if (!element) return;
    const invoiceCode = order?.nomor_invoice || `INV/${(order?.id || '').replace(/^ORD-/, '')}`;
    const nomorInvoice = order ? invoiceCode.replace(/\//g, '-') : 'Invoice';

    const offscreen = document.createElement('div');
    offscreen.style.position = 'fixed';
    offscreen.style.left = '-9999px';
    offscreen.style.top = '0';
    offscreen.style.width = '700px';
    offscreen.style.backgroundColor = '#ffffff';
    offscreen.style.zIndex = '-9999';

    const clone = element.cloneNode(true);
    clone.style.width = '700px';
    clone.style.maxWidth = '700px';
    clone.style.padding = '8px 14px';
    clone.style.boxSizing = 'border-box';
    clone.style.overflow = 'visible';
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.border = 'none';

    offscreen.appendChild(clone);
    document.body.appendChild(offscreen);

    const opt = {
      margin: [12, 18, 12, 18],
      filename: nomorInvoice + '.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, width: 700, letterRendering: true, scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
    };

    const cleanup = () => {
      if (document.body.contains(offscreen)) {
        document.body.removeChild(offscreen);
      }
    };

    try {
      const exporter = typeof html2pdf === 'function' ? html2pdf : (html2pdf && html2pdf.default ? html2pdf.default : window.html2pdf);
      if (typeof exporter === 'function') {
        exporter()
          .set(opt)
          .from(clone)
          .save()
          .then(cleanup)
          .catch((err) => {
            console.error('Error in save:', err);
            cleanup();
          });
      } else {
        cleanup();
        window.print();
      }
    } catch (err) {
      console.error('Error generating PDF:', err);
      cleanup();
      window.print();
    }
  };

  const handlePrintKwitansi = () => {
    const element = document.getElementById('printable-kwitansi');
    if (!element) return;
    const kwitansiCode = order?.nomor_kwitansi || `KWT/${(order?.id || '').replace(/^ORD-/, '')}`;
    const nomorKwitansi = order ? kwitansiCode.replace(/\//g, '-') : 'Kuitansi';

    const offscreen = document.createElement('div');
    offscreen.style.position = 'fixed';
    offscreen.style.left = '-9999px';
    offscreen.style.top = '0';
    offscreen.style.width = '700px';
    offscreen.style.backgroundColor = '#ffffff';
    offscreen.style.zIndex = '-9999';

    const clone = element.cloneNode(true);
    clone.style.width = '700px';
    clone.style.maxWidth = '700px';
    clone.style.padding = '8px 14px';
    clone.style.boxSizing = 'border-box';
    clone.style.overflow = 'visible';
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.border = 'none';

    offscreen.appendChild(clone);
    document.body.appendChild(offscreen);

    const opt = {
      margin: [12, 20, 12, 20],
      filename: nomorKwitansi + '.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, width: 700, letterRendering: true, scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
    };

    const cleanup = () => {
      if (document.body.contains(offscreen)) {
        document.body.removeChild(offscreen);
      }
    };

    try {
      const exporter = typeof html2pdf === 'function' ? html2pdf : (html2pdf && html2pdf.default ? html2pdf.default : window.html2pdf);
      if (typeof exporter === 'function') {
        exporter()
          .set(opt)
          .from(clone)
          .save()
          .then(cleanup)
          .catch((err) => {
            console.error('Error in save:', err);
            cleanup();
          });
      } else {
        cleanup();
        window.print();
      }
    } catch (err) {
      console.error('Error generating PDF:', err);
      cleanup();
      window.print();
    }
  };

  const isKwitansiAvailable = (status, statusPengiriman) => {
    const s = (status || '').toLowerCase().trim();
    const sp = (statusPengiriman || '').toLowerCase().trim();
    if (
      s === 'belum bayar' ||
      s === 'menunggu verifikasi' ||
      s === 'ditolak' ||
      s === 'pembayaran ditolak' ||
      s === 'dibatalkan' ||
      s === 'pesanan dibatalkan' ||
      s === 'kedaluwarsa'
    ) {
      return false;
    }
    const allowed = ['perlu dikirim', 'diproses', 'dikirim', 'selesai', 'disetujui'];
    return allowed.includes(s) || allowed.includes(sp);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Belum Bayar':
        return {
          color: '#2563eb',
          bg: '#dbeafe',
          border: '#2563eb'
        };
      case 'Menunggu Verifikasi':
        return {
          color: '#d97706',
          bg: '#fef3c7',
          border: '#d97706'
        };
      case 'Disetujui':
        return {
          color: '#16a34a',
          bg: '#dcfce7',
          border: '#16a34a'
        };
      case 'Diproses':
      case 'Perlu Dikirim':
        return {
          color: '#d97706',
          bg: '#fef3c7',
          border: '#d97706'
        };
      case 'Dikirim':
        return {
          color: '#2563eb',
          bg: '#dbeafe',
          border: '#2563eb'
        };
      case 'Ditolak':
      case 'Pembayaran Ditolak':
        return {
          color: '#dc2626',
          bg: '#fee2e2',
          border: '#dc2626'
        };
      case 'Dibatalkan':
      case 'Pesanan Dibatalkan':
        return {
          color: '#64748b',
          bg: '#f1f5f9',
          border: '#cbd5e1'
        };
      case 'Kedaluwarsa':
        return {
          color: '#c2410c',
          bg: '#ffedd5',
          border: '#ea580c'
        };
      case 'Selesai':
      default:
        return {
          color: '#16a34a',
          bg: '#dcfce7',
          border: '#16a34a'
        };
    }
  };

  const handleCopyRekening = () => {
    navigator.clipboard.writeText('1155770003');
    setCopiedBank(true);
    showToast('Nomor rekening BSI berhasil disalin', 'success');
    setTimeout(() => setCopiedBank(false), 2500);
  };

  const handleChooseProof = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      showToast('Format file harus berupa JPG, JPEG, atau PNG', 'error');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran file maksimal 5MB', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setNewProofFile(reader.result);
      setNewProofRawFile(file);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBatalPreviewBukti = () => {
    setNewProofFile(null);
    setNewProofRawFile(null);
  };

  const handleSimpanBukti = async () => {
    if (!newProofRawFile || !order || isSubmittingProof) return;
    setIsSubmittingProof(true);
    try {
      const formData = new FormData();
      formData.append('bukti_pembayaran', newProofRawFile);
      const res = await apiRequest(`/api/pesanan/${order.id}/bukti-pembayaran`, {
        method: 'POST',
        body: formData,
      });
      if (res?.data) {
        setOrder(res.data);
      }
      setNewProofFile(null);
      setNewProofRawFile(null);
      showToast(res?.message || 'Bukti transfer berhasil disimpan dan menunggu verifikasi Admin', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan bukti pembayaran.', 'error');
    } finally {
      setIsSubmittingProof(false);
    }
  };

  const handleHapusBukti = async () => {
    if (!order || isSubmittingProof) return;
    setIsSubmittingProof(true);
    try {
      const res = await apiRequest(`/api/pesanan/${order.id}/bukti-pembayaran`, {
        method: 'DELETE',
      });
      if (res?.data) {
        setOrder(res.data);
      }
      setNewProofFile(null);
      setNewProofRawFile(null);
      const nextStatus = res?.data?.status;
      showToast(
        res?.message || 'Bukti transfer berhasil dihapus',
        nextStatus === 'Kedaluwarsa' ? 'error' : 'success'
      );
    } catch (err) {
      showToast(err.message || 'Gagal menghapus bukti pembayaran.', 'error');
    } finally {
      setIsSubmittingProof(false);
    }
  };

  const handleConfirmBatal = async () => {
    if (!canCancelOrder || !order || isSubmittingCancel) return;
    setIsSubmittingCancel(true);
    try {
      const res = await apiRequest(`/api/pesanan/${order.id}/batal`, {
        method: 'PATCH',
      });
      if (res?.data) {
        setOrder(res.data);
      }
      setIsCancelling(false);
      setNewProofFile(null);
      setNewProofRawFile(null);
      showToast(res?.message || 'Pesanan berhasil dibatalkan', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal membatalkan pesanan.', 'error');
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  const handleFileBuktiSampai = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      showToast('Format foto harus berupa JPG, JPEG, atau PNG', 'error');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 5MB', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setBuktiSampaiFile(reader.result);
      setBuktiSampaiRawFile(file);
      showToast('Foto bukti modul berhasil dipilih', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleConfirmPesananSelesai = async () => {
    if (!order || isSubmittingSelesai) return;
    setIsSubmittingSelesai(true);
    try {
      const formData = new FormData();
      if (buktiSampaiRawFile) {
        formData.append('bukti_sampai', buktiSampaiRawFile);
      }
      const res = await apiRequest(`/api/pesanan/${order.id}/selesai`, {
        method: 'PATCH',
        body: formData,
      });
      if (res?.data) {
        setOrder(res.data);
      }
      setBuktiSampaiFile(null);
      setBuktiSampaiRawFile(null);
      setShowKonfirmasiSelesai(false);
      showToast(res?.message || 'Pesanan berhasil diterima', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengonfirmasi pesanan diterima.', 'error');
    } finally {
      setIsSubmittingSelesai(false);
    }
  };

  const handlePesanLagi = async () => {
    if (isReordering || !order || !order.items?.length) return;
    setIsReordering(true);
    try {
      const { addedIds, failedItems } = await addOrderItemsToKeranjang(order.items);
      if (addedIds.length === 0) {
        showToast(
          failedItems[0]?.message || 'Semua modul pada pesanan ini sedang nonaktif atau stoknya habis.',
          'error'
        );
        return;
      }
      const warningToast =
        failedItems.length > 0
          ? `Sebagian modul tidak dapat ditambahkan: ${failedItems.map((f) => `${f.nama} (${f.message})`).join(', ')}`
          : '';
      navigate('/keranjang', { state: { precheckedIds: addedIds, warningToast } });
    } finally {
      setIsReordering(false);
    }
  };

  const handleKembaliKePesanan = () => {
    navigate('/pesanan', {
      state: {
        targetOrderId: order?.id || id,
        targetPage: location.state?.page || sessionStorage.getItem('last_viewed_order_page')
      }
    });
  };

  if (!order) {
    return (
      <div style={styles.layoutContainer}>
        <Sidebar
          role="santri"
          activeMenu="Pesanan"
          isOpen={isMobileSidebarOpen}
          onClose={() => setIsMobileSidebarOpen(false)}
        />
        <div style={styles.mainWrapper}>
          <Navbar
            title="Detail Pesanan"
            onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          />
          <main style={styles.contentBody}>
            {isLoading ? (
              <div style={styles.emptyCard}>
                <p style={{ ...styles.emptySubtitle, fontWeight: '600' }}>Memuat detail pesanan...</p>
              </div>
            ) : fetchError ? (
              <div style={styles.emptyCard}>
                <div style={{ ...styles.emptyIconWrap, backgroundColor: '#fef2f2' }}>
                  <ErrorOutlineOutlinedIcon sx={{ fontSize: 46, color: '#dc2626' }} />
                </div>
                <h3 style={{ ...styles.emptyTitle, color: '#dc2626' }}>Gagal Memuat Detail Pesanan</h3>
                <p style={styles.emptySubtitle}>{fetchError}</p>
                <button
                  type="button"
                  onClick={() => fetchOrderDetail()}
                  className="btn-primary-green"
                  style={styles.btnPrimaryLg}
                >
                  Coba Lagi
                </button>
              </div>
            ) : (
              <div style={styles.emptyCard}>
                <div style={styles.emptyIconWrap}>
                  <ShoppingBagOutlinedIcon sx={{ fontSize: 50, color: '#94a3b8' }} />
                </div>
                <h3 style={styles.emptyTitle}>Pesanan Tidak Ditemukan</h3>
                <p style={styles.emptySubtitle}>
                  Pesanan dengan nomor <strong>{id}</strong> tidak dapat ditemukan atau telah dihapus.
                </p>
                <button
                  type="button"
                  onClick={handleKembaliKePesanan}
                  className="btn-primary-green"
                  style={styles.btnPrimaryLg}
                >
                  Kembali ke Pesanan Saya
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
    );
  }

  const badge = getStatusBadge(order.status);
  // Kuitansi hanya muncul jika pembayaran lunas (Disetujui)
  const hasKwitansi = order.statusPembayaran
    ? order.statusPembayaran === 'Disetujui'
    : isKwitansiAvailable(order.status, order.statusPengiriman);
  // Invoice muncul pada status perlu dikirim, diproses, dikirim, selesai
  const hasInvoice = !['dibatalkan', 'pesanan dibatalkan', 'ditolak', 'pembayaran ditolak', 'kedaluwarsa'].includes(
    (order.status || '').toLowerCase().trim()
  ) && !['dibatalkan', 'ditolak', 'kedaluwarsa'].includes(
    (order.statusPembayaran || '').toLowerCase().trim()
  );
  const isOrderPaid = order.statusPembayaran
    ? order.statusPembayaran === 'Disetujui'
    : ([
        'perlu dikirim',
        'diproses',
        'dikirim',
        'selesai',
        'disetujui'
      ].includes((order.status || '').toLowerCase().trim()) ||
      [
        'perlu dikirim',
        'diproses',
        'dikirim',
        'selesai',
        'disetujui'
      ].includes((order.statusPengiriman || '').toLowerCase().trim()));

  const isBelumBayar =
    (order.status === 'Belum Bayar' || order.statusPembayaran === 'Belum Bayar') &&
    order.status !== 'Dibatalkan' &&
    order.status !== 'Kedaluwarsa';
  const isDitolak =
    (order.status === 'Ditolak' ||
      order.status === 'Pembayaran Ditolak' ||
      order.statusPembayaran === 'Ditolak') &&
    order.status !== 'Dibatalkan' &&
    order.status !== 'Kedaluwarsa';
  const proofHistory = getOrderProofHistory(order);
  const hasPartialPaymentInHistory = proofHistory.some(
    (p) => p.status === 'Ditolak' && p.jenisPenolakan === REJECTION_TYPES.PARTIAL_PAYMENT
  );
  const isPartialPaymentRejection =
    isDitolak && order.jenisPenolakan === REJECTION_TYPES.PARTIAL_PAYMENT;
  const isCodUstazahPending =
    order.metodePengiriman === 'Titip ke Ustazah' &&
    order.metodeBayar === 'Tunai' &&
    order.statusPembayaran === 'Menunggu Verifikasi';
  const canCancelCod =
    isCodUstazahPending && (!order.statusPengiriman || order.statusPengiriman === 'Perlu Dikirim');
  const canEditProof = isBelumBayar;
  const canReuploadOnReject = isDitolak && isTransferBankOrder(order);
  const canCancelOrder =
    isBelumBayar ||
    canCancelCod ||
    (isDitolak && isTransferBankOrder(order) && !isPartialPaymentRejection && !hasPartialPaymentInHistory);
  const isDikirim =
    (order.status || '').toLowerCase().trim() === 'dikirim' ||
    (order.statusPengiriman || '').toLowerCase().trim() === 'dikirim';

  const ongkir =
    order.biayaKirim !== undefined
      ? order.biayaKirim
      : order.metodePengiriman === 'Via Kurir'
      ? 10000
      : 0;

  const totalModul = order.items.reduce((acc, it) => acc + it.hargaJual * it.qty, 0);

  return (
    <div style={styles.layoutContainer}>
      <Sidebar
        role="santri"
        activeMenu="Pesanan"
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      <div style={styles.mainWrapper}>
        <Navbar
          title="Detail Pesanan"
          onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        />

        <main className="detail-pesanan-main-container content-body-responsive" style={styles.contentBody}>
          {/* Toast */}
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

          {/* Page Header Bar */}
          <div style={styles.pageHeaderBar}>
            <button
              type="button"
              onClick={handleKembaliKePesanan}
              className="btn-secondary-outline"
              style={styles.btnKembali}
            >
              <ArrowBackOutlinedIcon sx={{ fontSize: 18 }} />
              <span>Kembali ke Pesanan Saya</span>
            </button>
          </div>

          <div className="detail-pesanan-grid-container" style={styles.gridContainer}>
            {/* Status Header Card */}
            <div className="detail-header-status-card" style={styles.headerStatusCard}>
              <div className="detail-header-top-row" style={styles.headerStatusTopRow}>
                <div className="detail-header-order-id-row" style={styles.headerOrderIdRow}>
                  <span className="detail-header-order-id-label" style={styles.headerOrderIdLabel}>NO PESANAN</span>
                  <span className="detail-header-order-id-value" style={styles.headerOrderIdValue}>{order.id}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {hasInvoice && (
                    <button
                      type="button"
                      onClick={() => setShowInvoiceModal(true)}
                      className="btn-secondary-outline"
                      style={styles.btnLihatInvoiceHeader}
                    >
                      <DescriptionOutlinedIcon sx={{ fontSize: 18 }} />
                      <span>Lihat Invoice</span>
                    </button>
                  )}
                  {hasKwitansi && (
                    <button
                      type="button"
                      onClick={() => setShowKwitansiModal(true)}
                      className="btn-secondary-outline"
                      style={styles.btnLihatKwitansiHeader}
                    >
                      <ReceiptLongOutlinedIcon sx={{ fontSize: 18 }} />
                      <span>Lihat Kuitansi</span>
                    </button>
                  )}
                  {isCodUstazahPending && ['Dikirim', 'Selesai'].includes(order.statusPengiriman) && (
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: '700',
                        color: '#d97706',
                        backgroundColor: '#fef3c7',
                        border: '1px solid #f59e0b',
                        padding: '5px 10px',
                        borderRadius: '8px',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      Menunggu Verifikasi Bayar
                    </span>
                  )}
                  <div
                    className="detail-status-badge"
                    style={{
                      ...styles.statusBadge,
                      color: badge.color,
                      backgroundColor: badge.bg,
                      border: `1px solid ${badge.border}`
                    }}
                  >
                    {order.status}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div className="detail-header-order-date-row" style={styles.headerOrderDateRow}>
                  <span className="detail-header-order-date-label" style={{ ...styles.headerOrderDateLabel, minWidth: '148px' }}>TANGGAL PEMESANAN</span>
                  <span className="detail-header-order-date-value" style={styles.headerOrderDateValue}>{order.tanggal}</span>
                </div>
                {order.tanggalPembayaran && (
                  <div className="detail-header-order-date-row" style={styles.headerOrderDateRow}>
                    <span className="detail-header-order-date-label" style={{ ...styles.headerOrderDateLabel, minWidth: '148px' }}>TANGGAL PEMBAYARAN</span>
                    <span className="detail-header-order-date-value" style={styles.headerOrderDateValue}>{order.tanggalPembayaran}</span>
                  </div>
                )}
                {order.tanggalVerifikasi && (
                  <div className="detail-header-order-date-row" style={styles.headerOrderDateRow}>
                    <span className="detail-header-order-date-label" style={{ ...styles.headerOrderDateLabel, minWidth: '148px' }}>TANGGAL VERIFIKASI</span>
                    <span className="detail-header-order-date-value" style={styles.headerOrderDateValue}>{order.tanggalVerifikasi}</span>
                  </div>
                )}
                {order.tanggalKirim && (
                  <div className="detail-header-order-date-row" style={styles.headerOrderDateRow}>
                    <span className="detail-header-order-date-label" style={{ ...styles.headerOrderDateLabel, minWidth: '148px' }}>TANGGAL KIRIM</span>
                    <span className="detail-header-order-date-value" style={styles.headerOrderDateValue}>{order.tanggalKirim}</span>
                  </div>
                )}
                {(order.tanggalSampai || order.buktiSampai?.tanggal) && (
                  <div className="detail-header-order-date-row" style={styles.headerOrderDateRow}>
                    <span className="detail-header-order-date-label" style={{ ...styles.headerOrderDateLabel, minWidth: '148px' }}>TANGGAL SAMPAI</span>
                    <span className="detail-header-order-date-value" style={styles.headerOrderDateValue}>
                      {order.tanggalSampai || order.buktiSampai?.tanggal}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Notifikasi Ditolak */}
            {isDitolak && (
              <div style={styles.alertReject}>
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 22, color: '#dc2626', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#991b1b' }}>
                    {!isTransferBankOrder(order)
                      ? 'Pembayaran Tunai Ditolak'
                      : isPartialPaymentRejection
                        ? 'Nominal transfer kurang'
                        : 'Bukti tidak valid / Dana belum masuk'}
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#b91c1c', marginTop: '3px', lineHeight: '1.5' }}>
                    {order.alasanPenolakan || 'Pembayaran ditolak oleh Admin.'}
                  </div>
                  {isTransferBankOrder(order) ? (
                    <div style={{ fontSize: '12px', color: '#991b1b', marginTop: '6px', lineHeight: '1.5' }}>
                      {isPartialPaymentRejection ? (
                        <>
                          Silakan unggah bukti transfer pelunasan melalui tombol{' '}
                          <strong>Unggah Ulang Bukti</strong> di bawah.
                        </>
                      ) : hasPartialPaymentInHistory ? (
                        <>
                          Silakan unggah ulang bukti transfer yang valid melalui tombol{' '}
                          <strong>Unggah Ulang Bukti</strong> di bawah.
                        </>
                      ) : (
                        <>
                          Unggah ulang bukti transfer dalam <strong>1 x 24 jam</strong> agar pesanan tidak{' '}
                          <strong>Kedaluwarsa</strong>.
                        </>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: '12px', color: '#991b1b', marginTop: '6px', lineHeight: '1.5' }}>
                      Stok pesanan telah dilepaskan. Silakan buat pesanan baru jika ingin mengulang pemesanan.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Notifikasi Dibatalkan */}
            {(order.status === 'Dibatalkan' || order.statusPembayaran === 'Dibatalkan') && (
              <div style={styles.alertCancel}>
                <CancelOutlinedIcon sx={{ fontSize: 22, color: '#64748b', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#334155' }}>
                    Pesanan Dibatalkan
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '3px' }}>
                    Pesanan ini telah dibatalkan dan tidak akan diproses lebih lanjut.
                  </div>
                </div>
              </div>
            )}

            {/* Notifikasi Kedaluwarsa */}
            {(order.status === 'Kedaluwarsa' || order.statusPembayaran === 'Kedaluwarsa') && (
              <div style={styles.alertExpired}>
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 22, color: '#ea580c', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#9a3412' }}>
                    Pesanan Kedaluwarsa
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#c2410c', marginTop: '3px', lineHeight: '1.5' }}>
                    {proofHistory.length > 0
                      ? 'Batas waktu unggah ulang bukti transfer (1 x 24 jam) telah berakhir setelah bukti sebelumnya ditolak. Silakan buat pesanan baru.'
                      : 'Batas waktu pembayaran Transfer Bank (1 x 24 jam) telah berakhir dan belum ada bukti transfer yang diunggah. Silakan buat pesanan baru.'}
                  </div>
                </div>
              </div>
            )}

            {/* Info Menunggu Restock (jika stok fisik gudang saat ini < jumlah pesanan non-PO) */}
            {order.has_kurang_stok && (
              <div style={styles.alertDeadline}>
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 22, color: '#d97706', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#92400e' }}>
                    Menunggu Restock Gudang
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#b45309', marginTop: '3px', lineHeight: '1.5' }}>
                    Stok gudang kurang{' '}
                    <strong>
                      {order.total_kekurangan_stok ||
                        order.items.reduce((sum, it) => sum + (it.kekurangan_stok || 0), 0)}{' '}
                      pcs
                    </strong>
                    . Pengiriman diproses setelah stok tersedia.
                  </div>
                </div>
              </div>
            )}

            {/* Info Batas Pembayaran 1 x 24 Jam (Belum Bayar Transfer Bank) */}
            {isBelumBayar && isTransferBankOrder(order) && (
              <div style={styles.alertDeadline}>
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 22, color: '#d97706', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#92400e' }}>
                    Menunggu Pembayaran (Batas 1 x 24 Jam)
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#b45309', marginTop: '3px', lineHeight: '1.5' }}>
                    Unggah bukti transfer dalam <strong>1 x 24 jam</strong> agar pesanan tidak otomatis{' '}
                    <strong>Kedaluwarsa</strong>.
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 1: Informasi Santri & Pengiriman */}
            <div style={styles.sectionCard}>
              <div style={styles.sectionCardHeader}>
                <div style={styles.sectionIconBadge}>
                  <PersonOutlineOutlinedIcon sx={{ fontSize: 18, color: '#23573c' }} />
                </div>
                <h2 style={styles.sectionHeading}>Informasi Santri & Pengiriman</h2>
              </div>

              <div className="detail-info-grid" style={styles.infoGrid}>
                <div style={styles.infoItem}>
                  <span style={styles.infoLabel}>NAMA LENGKAP SANTRI</span>
                  <p style={styles.infoValue}>{order.namaPenerima || 'Fulan bin Fulan'}</p>
                </div>
                <div style={styles.infoItem}>
                  <span style={styles.infoLabel}>NO. WhatsApp / HP</span>
                  <p style={styles.infoValue}>{order.noHp || '081234567890'}</p>
                </div>
                <div style={styles.infoItem}>
                  <span style={styles.infoLabel}>METODE PENGIRIMAN</span>
                  <p style={styles.infoValue}>{order.metodePengiriman || 'Via Kurir'}</p>
                </div>
                <div style={styles.infoItem}>
                  <span style={styles.infoLabel}>METODE PEMBAYARAN</span>
                  <p style={styles.infoValue}>{order.metodeBayar || 'Transfer Bank'}</p>
                </div>

                <div style={{ ...styles.infoItem, gridColumn: '1 / -1' }}>
                  <span style={styles.infoLabel}>
                    {order.metodePengiriman === 'Ambil di RSQ Pusat'
                      ? 'LOKASI PENGAMBILAN'
                      : order.metodePengiriman === 'Titip ke Ustazah'
                      ? 'KETERANGAN TITIP USTAZAH'
                      : 'ALAMAT LENGKAP PENGIRIMAN'}
                  </span>
                  <p style={{ ...styles.infoValue, lineHeight: '1.6' }}>
                    {order.alamat || 'Jl. Melati No. 45, RT 02/RW 05, Sukajadi, Pekanbaru'}
                  </p>
                </div>
              </div>
            </div>

            {/* Bukti Penerimaan Modul jika pesanan Selesai */}
            {order.status === 'Selesai' && (
              <div style={styles.sectionCard}>
                <div style={styles.sectionCardHeader}>
                  <div style={{ ...styles.sectionIconBadge, backgroundColor: '#dcfce7' }}>
                    <CheckCircleOutlinedIcon sx={{ fontSize: 18, color: '#16a34a' }} />
                  </div>
                  <h2 style={styles.sectionHeading}>Bukti Penerimaan Modul</h2>
                </div>

                {order.buktiSampai?.fotoUrl ? (
                  <div style={styles.buktiSampaiSelesaiCard}>
                    <div style={styles.buktiSampaiSelesaiImgWrap}>
                      <img
                        src={order.buktiSampai.fotoUrl}
                        alt="Foto Bukti Modul Sampai"
                        style={styles.buktiSampaiSelesaiImg}
                        onClick={() => {
                          setLightboxImg(order.buktiSampai.fotoUrl);
                          setLightboxTitle('Bukti Modul Diterima');
                          setShowLightbox(true);
                        }}
                      />
                      <span style={styles.buktiSampaiZoomHint}>Klik untuk memperbesar</span>
                    </div>
                    <div style={styles.buktiSampaiSelesaiInfo}>
                      <div style={styles.buktiSampaiBadgeSuccess}>
                        <CheckCircleOutlinedIcon sx={{ fontSize: 15 }} />
                        <span>Modul Diterima Santri</span>
                      </div>
                      {order.buktiSampai.tanggal && (
                        <p style={styles.buktiSampaiTanggal}>
                          Tanggal Konfirmasi: <strong>{order.buktiSampai.tanggal}</strong>
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div style={styles.buktiSampaiSelesaiNoPhoto}>
                    <CheckCircleOutlinedIcon sx={{ fontSize: 22, color: '#16a34a', flexShrink: 0 }} />
                    <div>
                      <p style={{ margin: 0, fontWeight: '700', color: '#166534', fontSize: '13.5px' }}>
                        Pesanan Selesai & Diterima
                      </p>
                      <p style={{ margin: '2px 0 0', color: '#15803d', fontSize: '12px', lineHeight: '1.5' }}>
                        {order.buktiSampai?.tanggal
                          ? `Dikonfirmasi diterima oleh santri pada ${order.buktiSampai.tanggal} (tanpa lampiran foto).`
                          : 'Modul telah berhasil diserahkan dan diterima oleh santri.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SECTION 2: Rekening Pembayaran & Bukti Transfer */}
            {(!order.metodeBayar || order.metodeBayar === 'Transfer Bank') && (
              <div style={styles.sectionCard}>
                <div style={styles.sectionCardHeader}>
                  <div style={styles.sectionIconBadge}>
                    <PaymentOutlinedIcon sx={{ fontSize: 18, color: '#23573c' }} />
                  </div>
                  <h2 style={styles.sectionHeading}>Informasi Pembayaran & Bukti Transfer</h2>
                </div>

                <div style={styles.bankCardWrapper}>
                  {/* Rekening BSI Box + Bukti Transfer */}
                  <div style={styles.bankDetailCard}>
                    <div style={styles.bankInfoHead}>
                      <div>
                        <span style={styles.bankNameTag}>BANK SYARIAH INDONESIA (BSI)</span>
                        <div style={styles.rekeningNumRow}>
                          <span style={styles.rekeningNumber}>1155770003</span>
                          <button
                            type="button"
                            onClick={handleCopyRekening}
                            className="btn-secondary-outline"
                            style={styles.btnSalinRekening}
                          >
                            <ContentCopyOutlinedIcon sx={{ fontSize: 14 }} />
                            <span>{copiedBank ? 'Tersalin!' : 'Salin'}</span>
                          </button>
                        </div>
                        <div style={styles.rekeningHolder}>
                          a.n. <strong>Rumah Sahabat Quran Batam</strong>
                        </div>
                      </div>
                    </div>

                    {/* Unggah Bukti Transfer */}
                    <div style={styles.uploadContainer}>
                      <div style={styles.uploadHeadRow}>
                        <span style={styles.uploadTitle}>
                          {isDitolak || proofHistory.length > 1
                            ? 'Riwayat Bukti Pembayaran'
                            : 'Bukti Pembayaran / Transfer'}
                        </span>
                      </div>

                      {(() => {
                        const visibleHistory = proofHistory;
                        const showHistoryHeaders = isDitolak || visibleHistory.length > 1;
                        const canShowNewProofPreview = Boolean(newProofFile && (canEditProof || canReuploadOnReject));

                        if (visibleHistory.length > 0 || canShowNewProofPreview) {
                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                                {visibleHistory.map((proof, idx, arr) => {
                                  const isLast = idx === arr.length - 1;
                                  const isProofRejected = proof.status === 'Ditolak';
                                  const isProofApproved = proof.status === 'Disetujui';
                                  if (canShowNewProofPreview && !isDitolak && isLast && proof.status === 'Menunggu Verifikasi') {
                                    return null;
                                  }
                                  return (
                                    <div
                                      key={proof.id || idx}
                                      className="proof-preview-card"
                                      style={{
                                        ...styles.proofPreviewCard,
                                        borderColor: isProofRejected ? '#fecaca' : isProofApproved ? '#bbf7d0' : '#fde68a'
                                      }}
                                    >
                                      {showHistoryHeaders && (
                                        <div style={{ width: '215px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                          <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#1e293b', whiteSpace: 'nowrap' }}>
                                            Bukti #{idx + 1}
                                          </span>
                                          <span
                                            style={{
                                              fontSize: '10.5px',
                                              fontWeight: '700',
                                              padding: '2px 8px',
                                              borderRadius: '5px',
                                              whiteSpace: 'nowrap',
                                              color: isProofRejected ? '#dc2626' : isProofApproved ? '#16a34a' : '#d97706',
                                              backgroundColor: isProofRejected ? '#fee2e2' : isProofApproved ? '#dcfce7' : '#fef3c7'
                                            }}
                                          >
                                            {proof.status || 'Menunggu Verifikasi'}
                                          </span>
                                        </div>
                                      )}

                                      <div style={{ position: 'relative', width: 'fit-content' }}>
                                        <img
                                          src={proof.url}
                                          alt={`Bukti Transfer #${idx + 1}`}
                                          style={styles.proofPreviewImg}
                                          onClick={() => {
                                            setLightboxImg(proof.url);
                                            setLightboxTitle(showHistoryHeaders ? `Bukti Transfer #${idx + 1}` : 'Bukti Transfer');
                                            setShowLightbox(true);
                                          }}
                                        />
                                        <div style={styles.zoomBadge}>
                                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5">
                                            <circle cx="11" cy="11" r="8" />
                                            <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                            <line x1="11" y1="8" x2="11" y2="14" />
                                            <line x1="8" y1="11" x2="14" y2="11" />
                                          </svg>
                                        </div>
                                      </div>

                                      {isProofRejected && (proof.jenisPenolakan || proof.catatan) && (
                                        <div
                                          style={{
                                            width: '215px',
                                            boxSizing: 'border-box',
                                            backgroundColor: '#fef2f2',
                                            border: '1px solid #fecaca',
                                            borderRadius: '8px',
                                            padding: '8px 10px',
                                            fontSize: '11.5px',
                                            lineHeight: '1.45',
                                            color: '#991b1b',
                                            wordBreak: 'break-word'
                                          }}
                                        >
                                          {proof.jenisPenolakan && (
                                            <div style={{ fontWeight: '700', marginBottom: proof.catatan ? '3px' : 0 }}>
                                              {proof.jenisPenolakan === REJECTION_TYPES.PARTIAL_PAYMENT
                                                ? 'Nominal transfer kurang'
                                                : 'Bukti tidak valid / Dana belum masuk'}
                                            </div>
                                          )}
                                          {proof.catatan && (
                                            <div style={{ color: '#b91c1c' }}>
                                              <strong>Alasan:</strong> {proof.catatan}
                                            </div>
                                          )}
                                        </div>
                                      )}

                                      {!newProofFile && canEditProof && isLast && proof.status === 'Menunggu Verifikasi' && (
                                        <div style={styles.proofBtnGroup}>
                                          <label style={styles.btnChangeProof}>
                                            Ganti Foto
                                            <input
                                              type="file"
                                              accept="image/jpeg,image/png,image/jpg"
                                              style={{ display: 'none' }}
                                              onChange={handleChooseProof}
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            onClick={handleHapusBukti}
                                            className="btn-danger-red"
                                            style={styles.btnDeleteProof}
                                          >
                                            Hapus
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}

                                {canShowNewProofPreview && (
                                  <div
                                    className="proof-preview-card"
                                    style={{
                                      ...styles.proofPreviewCard,
                                      borderColor: '#86efac'
                                    }}
                                  >
                                    <div style={{ width: '215px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                                      <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#1e293b', whiteSpace: 'nowrap' }}>
                                        {showHistoryHeaders ? `Bukti #${visibleHistory.length + 1}` : 'Pratinjau Bukti'}
                                      </span>
                                      <span
                                        style={{
                                          fontSize: '10.5px',
                                          fontWeight: '700',
                                          padding: '2px 8px',
                                          borderRadius: '5px',
                                          whiteSpace: 'nowrap',
                                          color: '#23573c',
                                          backgroundColor: '#dcfce7'
                                        }}
                                      >
                                        Belum Disimpan
                                      </span>
                                    </div>

                                    <div style={{ position: 'relative', width: 'fit-content' }}>
                                      <img
                                        src={newProofFile}
                                        alt="Pratinjau Bukti Transfer"
                                        style={styles.proofPreviewImg}
                                        onClick={() => {
                                          setLightboxImg(newProofFile);
                                          setLightboxTitle('Pratinjau Bukti Transfer');
                                          setShowLightbox(true);
                                        }}
                                      />
                                      <div style={styles.zoomBadge}>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5">
                                          <circle cx="11" cy="11" r="8" />
                                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                          <line x1="11" y1="8" x2="11" y2="14" />
                                          <line x1="8" y1="11" x2="14" y2="11" />
                                        </svg>
                                      </div>
                                    </div>

                                    <div style={styles.proofBtnGroup}>
                                      <label style={styles.btnChangeProof}>
                                        Ganti Foto
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/png,image/jpg"
                                          style={{ display: 'none' }}
                                          onChange={handleChooseProof}
                                        />
                                      </label>
                                      <button
                                        type="button"
                                        onClick={handleBatalPreviewBukti}
                                        className="btn-danger-red"
                                        style={styles.btnDeleteProof}
                                      >
                                        Batal
                                      </button>
                                    </div>

                                    <button
                                      type="button"
                                      disabled={isSubmittingProof}
                                      onClick={handleSimpanBukti}
                                      className="btn-primary-green"
                                      style={styles.btnSaveProofInline}
                                    >
                                      {isSubmittingProof ? 'Menyimpan...' : 'Simpan'}
                                    </button>
                                  </div>
                                )}
                              </div>

                              {canReuploadOnReject && !newProofFile && (
                                <div>
                                  <label className="btn-primary-green" style={styles.btnReuploadProof}>
                                    <CloudUploadOutlinedIcon sx={{ fontSize: 18 }} />
                                    <span>Unggah Ulang Bukti</span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/jpg"
                                      style={{ display: 'none' }}
                                      onChange={handleChooseProof}
                                    />
                                  </label>
                                </div>
                              )}
                            </div>
                          );
                        }

                        if (canEditProof || canReuploadOnReject) {
                          return (
                            <label style={styles.dropzoneWrap}>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/jpg"
                                style={{ display: 'none' }}
                                onChange={handleChooseProof}
                              />
                              <div style={styles.dropzoneIconBox}>
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#23573c" strokeWidth="2">
                                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                  <polyline points="17 8 12 3 7 8" />
                                  <line x1="12" y1="3" x2="12" y2="15" />
                                </svg>
                              </div>
                              <div style={styles.dropzoneTextBox}>
                                <span style={styles.dropzoneBold}>
                                  {canReuploadOnReject ? 'Unggah Ulang Bukti Transfer' : 'Klik untuk mengunggah struk / bukti transfer'}
                                </span>
                                <span style={styles.dropzoneHint}>Format file yang didukung: JPG, JPEG, PNG (Maksimal 5MB)</span>
                              </div>
                            </label>
                          );
                        }

                        return (
                          <div style={{ color: '#64748b', fontSize: '12px' }}>
                            Tidak ada bukti transfer yang terlampir.
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: Daftar Modul & Rincian Tagihan */}
            <div style={styles.sectionCard}>
              <div style={styles.sectionCardHeader}>
                <div style={styles.sectionIconBadge}>
                  <ShoppingBagOutlinedIcon sx={{ fontSize: 18, color: '#23573c' }} />
                </div>
                <div>
                  <h2 style={styles.sectionHeading}>Daftar Modul</h2>
                </div>
              </div>

              {/* List Item Modul */}
              <div style={styles.summaryItemsScroll}>
                {order.items.map((item, idx) => {
                  const coverKey = item.id || idx;
                  const showCover = Boolean(item.cover) && !failedCovers[coverKey];
                  return (
                  <div key={idx} style={styles.summaryItemRow}>
                    {showCover ? (
                      <img
                        src={item.cover}
                        alt={item.nama}
                        style={styles.summaryItemThumb}
                        onError={() =>
                          setFailedCovers((prev) => ({ ...prev, [coverKey]: true }))
                        }
                      />
                    ) : (
                      <div style={styles.summaryItemThumbFallback}>Belum ada foto</div>
                    )}
                    <div style={styles.summaryItemInfo}>
                      {/* Baris 1: Nama Modul di kiri */}
                      <div style={styles.summaryItemTopRow}>
                        <div style={styles.summaryItemTitle}>
                          {item.nama}
                          {item.isPo && (
                            <span style={{ marginLeft: '8px', fontSize: '10.5px', fontWeight: '700', color: '#b45309', backgroundColor: '#fef3c7', border: '1px solid #fde68a', padding: '1px 6px', borderRadius: '4px' }}>
                              Pre-Order (PO)
                            </span>
                          )}
                          {item.is_kurang_stok && (
                            <span style={{ marginLeft: '8px', fontSize: '10.5px', fontWeight: '700', color: '#92400e', backgroundColor: '#fef3c7', border: '1px solid #f59e0b', padding: '1px 6px', borderRadius: '4px' }}>
                              Menunggu Restock (kurang {item.kekurangan_stok} pcs)
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Baris 2: Harga Satuan di kiri, Total Harga di kanan */}
                      <div style={styles.summaryItemBottomRow}>
                        <span style={styles.summaryItemQtyPrice}>
                          {item.qty} x {formatRupiah(item.hargaJual)}
                        </span>
                        <div style={styles.summaryItemTotalRight}>
                          {formatRupiah((item.hargaJual || 0) * (Number(item.qty) || 1))}
                        </div>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Kalkulasi Biaya */}
              <div style={styles.calculationSection}>
                <div style={styles.calcRow}>
                  <span style={styles.calcLabel}>Biaya Pengiriman</span>
                  {ongkir > 0 ? (
                    <span style={styles.calcValue}>{formatRupiah(ongkir)}</span>
                  ) : (
                    <span style={styles.freeShippingTag}>Gratis</span>
                  )}
                </div>

                <div style={styles.totalPaymentRow}>
                  <span style={styles.totalPaymentLabel}>Total Tagihan</span>
                  <span style={styles.totalPaymentNumber}>
                    {formatRupiah(order.totalHarga)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Actions Card */}
            {(canCancelOrder || isDikirim || order.status === 'Selesai') && (
              <div className="detail-bottom-actions" style={styles.bottomActionsCard}>
                {canCancelOrder && (
                  <button
                    type="button"
                    onClick={() => setIsCancelling(true)}
                    className="btn-danger-outline-soft"
                    style={styles.btnBatalkanOrder}
                  >
                    <CloseOutlinedIcon sx={{ fontSize: 17 }} />
                    <span>Batalkan Pesanan</span>
                  </button>
                )}

                {isDikirim && (
                  <button
                    type="button"
                    onClick={() => setShowKonfirmasiSelesai(true)}
                    className="btn-primary-green"
                    style={styles.btnKonfirmasiSelesai}
                  >
                    <CheckCircleOutlinedIcon sx={{ fontSize: 18 }} />
                    <span>Konfirmasi Pesanan Diterima</span>
                  </button>
                )}

                {order.status === 'Selesai' && (
                  <button
                    type="button"
                    disabled={isReordering}
                    onClick={handlePesanLagi}
                    className="btn-primary-green"
                    style={{
                      ...styles.btnPesanLagi,
                      opacity: isReordering ? 0.65 : 1,
                      cursor: isReordering ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <ShoppingBagOutlinedIcon sx={{ fontSize: 18 }} />
                    <span>{isReordering ? 'Memproses...' : 'Pesan Lagi'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* MODAL KONFIRMASI BATALKAN PESANAN */}
      {isCancelling && (
        <div style={styles.modalOverlay} onClick={() => setIsCancelling(false)}>
          <div style={styles.modalContentCancel} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalCancelHeader}>
              <h3 style={styles.modalCancelTitle}>Konfirmasi Batalkan Pesanan</h3>
              <button
                type="button"
                onClick={() => setIsCancelling(false)}
                className="btn-modal-close-icon"
                style={styles.modalCloseBtn}
              >
                <CloseOutlinedIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div style={styles.modalCancelBody}>
              <p style={styles.modalCancelText}>
                Apakah Anda yakin ingin membatalkan pesanan <strong>{order.id}</strong>?
                Pesanan yang dibatalkan tidak dapat diproses lagi oleh admin.
              </p>
            </div>

            <div style={styles.modalCancelFooter}>
              <button
                type="button"
                disabled={isSubmittingCancel}
                onClick={() => setIsCancelling(false)}
                className="btn-secondary-outline"
                style={styles.btnBatalModal}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingCancel}
                onClick={handleConfirmBatal}
                className="btn-danger-red"
                style={styles.btnConfirmCancelModal}
              >
                {isSubmittingCancel ? 'Membatalkan...' : 'Ya, Batalkan Pesanan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIGHTBOX BUKTI TRANSFER & MODUL */}
      {showLightbox && (
        <div style={styles.lightboxOverlay} onClick={() => setShowLightbox(false)}>
          <div style={styles.lightboxContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.lightboxHeader}>
              <span style={styles.lightboxTitle}>{lightboxTitle} - {order.id}</span>
              <button
                type="button"
                onClick={() => setShowLightbox(false)}
                className="btn-modal-close-icon"
                style={styles.lightboxCloseBtn}
              >
                <CloseOutlinedIcon sx={{ fontSize: 20 }} />
              </button>
            </div>
            <div style={styles.lightboxImgWrap}>
              <img src={lightboxImg} alt="Bukti Foto Penuh" style={styles.lightboxImg} />
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI PESANAN DITERIMA & UPLOAD BUKTI SAMPAI (OPSIONAL) */}
      {showKonfirmasiSelesai && (
        <div style={styles.modalOverlay} onClick={() => !isSubmittingSelesai && setShowKonfirmasiSelesai(false)}>
          <div style={styles.modalContentKonfirmasiSelesai} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeaderKonfirmasiSelesai}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={styles.modalIconWrapGreen}>
                  <CheckCircleOutlinedIcon sx={{ fontSize: 22, color: '#16a34a' }} />
                </div>
                <div>
                  <h3 style={styles.modalKonfirmasiTitle}>Konfirmasi Pesanan Diterima</h3>
                  <p style={styles.modalKonfirmasiSubtitle}>No. Pesanan: {order.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isSubmittingSelesai && setShowKonfirmasiSelesai(false)}
                className="btn-modal-close-icon"
                style={styles.modalCloseBtn}
              >
                <CloseOutlinedIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div style={styles.modalKonfirmasiBody}>
              <div style={styles.konfirmasiAlertBox}>
                <p style={styles.konfirmasiAlertText}>
                  Apakah paket modul Anda sudah sampai dan Anda terima dengan baik? Klik tombol di bawah untuk menyelesaikan pesanan.
                </p>
              </div>

              {/* Area Upload Bukti Modul Sampai (Opsional) */}
              <div style={{ marginTop: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <label style={styles.uploadBuktiLabel}>
                    Foto Bukti Modul Sampai
                  </label>
                  <span style={styles.badgeOpsional}>Opsional</span>
                </div>

                {buktiSampaiFile ? (
                  <div style={styles.buktiSampaiPreviewBox}>
                    <img
                      src={buktiSampaiFile}
                      alt="Preview Bukti Sampai"
                      style={styles.buktiSampaiPreviewImg}
                      onClick={() => {
                        setLightboxImg(buktiSampaiFile);
                        setLightboxTitle('Bukti Modul Diterima');
                        setShowLightbox(true);
                      }}
                    />
                    <div style={styles.buktiSampaiPreviewActions}>
                      <span style={{ fontSize: '12px', color: '#15803d', fontWeight: '600' }}>✓ Foto Berhasil Dipilih</span>
                      <button
                        type="button"
                        onClick={() => {
                      setBuktiSampaiFile(null);
                      setBuktiSampaiRawFile(null);
                    }}
                        className="btn-danger-red"
                        style={styles.btnHapusBuktiSampai}
                      >
                        Hapus Foto
                      </button>
                    </div>
                  </div>
                ) : (
                  <label style={styles.dropzoneBuktiSampai}>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/jpg"
                      style={{ display: 'none' }}
                      onChange={handleFileBuktiSampai}
                    />
                    <CloudUploadOutlinedIcon sx={{ fontSize: 28, color: '#23573c', mb: 0.5 }} />
                    <span style={styles.dropzoneTextPrimary}>
                      Unggah Foto Modul
                    </span>
                    <span style={styles.dropzoneTextSecondary}>
                      Format: PNG, JPG, JPEG (Maks. 5MB)
                    </span>
                  </label>
                )}
              </div>
            </div>

            <div style={styles.modalKonfirmasiFooter}>
              <button
                type="button"
                disabled={isSubmittingSelesai}
                onClick={() => setShowKonfirmasiSelesai(false)}
                className="btn-secondary-outline"
                style={styles.btnBatalModalKonfirmasi}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingSelesai}
                onClick={handleConfirmPesananSelesai}
                className="btn-primary-green"
                style={styles.btnSubmitKonfirmasiSelesai}
              >
                {isSubmittingSelesai ? 'Menyimpan...' : 'Ya, Pesanan Diterima'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Invoice */}
      {showInvoiceModal && (
        <div style={{ ...styles.modalOverlay, zIndex: 999999, backgroundColor: 'rgba(0, 0, 0, 0.45)' }} onClick={() => setShowInvoiceModal(false)}>
          <div
            style={styles.kwitansiModalContainer}
            onClick={(e) => e.stopPropagation()}
            className="kwitansi-modal-wrapper"
          >
            {/* Action Bar (Download PDF) */}
            <div style={styles.kwitansiActionBar} className="kwitansi-action-bar no-print">
              <span style={{ fontWeight: '700', fontSize: '15px', color: '#1a3e2b' }}>Pratinjau Invoice</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handlePrintInvoice}
                  className="btn-primary-green"
                  style={styles.btnDownloadPdf}
                >
                  <FileDownloadOutlinedIcon sx={{ fontSize: 19 }} />
                  <span>Unduh Invoice (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowInvoiceModal(false)}
                  className="btn-modal-close-icon"
                  style={styles.modalCloseBtn}
                >
                  <CloseOutlinedIcon sx={{ fontSize: 20 }} />
                </button>
              </div>
            </div>

            <div id="printable-invoice" style={styles.kwitansiPaper} className="printable-kwitansi-sheet">
              {/* Header Dokumen */}
              <div style={styles.kwitansiHeader} className="kwitansi-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <img src={logoRsq} alt="Logo RSQ" style={styles.kwitansiLogo} className="kwitansi-header-logo" />
                  <div>
                    <div style={styles.kwitansiBrandName} className="kwitansi-brand-title">RUMAH SAHABAT QUR'AN</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={styles.kwitansiDocType} className="invoice-doc-type">INVOICE</div>
                  <div style={styles.invoiceDocNumber} className="invoice-doc-no">
                    NO: {order.nomor_invoice || `INV/${(order.id || '').replace(/^ORD-/, '')}`}
                  </div>
                  <div className="invoice-doc-date" style={{ ...styles.kwitansiDocDate, fontSize: '11px', whiteSpace: 'nowrap' }}>
                    Tanggal Dokumen : {formatTanggal(order.tanggal)}
                  </div>
                </div>
              </div>

              <div style={styles.kwitansiDivider} />

              {/* Data Penyedia & Pembeli */}
              <div style={styles.invoicePartiesGrid} className="invoice-parties-grid">
                <div style={styles.invoicePartyCol}>
                  <div style={styles.invoicePartyHeader}>Dari</div>
                  <table style={styles.invoicePartyTable}>
                    <tbody>
                      <tr>
                        <td style={styles.invoicePartyLabel}>Nama Penyedia</td>
                        <td style={styles.invoicePartyColon}>:</td>
                        <td style={styles.invoicePartyValue}>RUMAH SAHABAT QUR'AN</td>
                      </tr>
                      <tr>
                        <td style={styles.invoicePartyLabel}>Alamat</td>
                        <td style={styles.invoicePartyColon}>:</td>
                        <td style={styles.invoicePartyValue}>Tiban Bukit Asri B no.20 RT 1 RW X</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div style={styles.invoicePartyCol}>
                  <div style={styles.invoicePartyHeader}>Untuk</div>
                  <table style={styles.invoicePartyTable}>
                    <tbody>
                      <tr>
                        <td style={styles.invoicePartyLabel}>Nama Santri</td>
                        <td style={styles.invoicePartyColon}>:</td>
                        <td style={styles.invoicePartyValue}>
                          {order.namaPenerima || order.namaPembeli || 'Fulan bin Fulan'}
                        </td>
                      </tr>
                      <tr>
                        <td style={styles.invoicePartyLabel}>No. HP / WA</td>
                        <td style={styles.invoicePartyColon}>:</td>
                        <td style={styles.invoicePartyValue}>{order.noHp || '-'}</td>
                      </tr>
                      <tr>
                        <td style={styles.invoicePartyLabel}>Alamat</td>
                        <td style={styles.invoicePartyColon}>:</td>
                        <td style={styles.invoicePartyValue}>{order.alamat || '-'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Data Pembayaran & Pengiriman */}
              <div style={styles.invoiceMetaBar} className="invoice-meta-bar">
                <div className="invoice-meta-item" style={{ flex: 1, minWidth: '130px' }}>
                  <span style={styles.invoiceMetaBarLabel}>Pembayaran:</span>
                  <span style={styles.invoiceMetaBarValue}>
                    {order.metodeBayar || 'Transfer Bank (BSI)'}
                  </span>
                </div>
                <div className="invoice-meta-item" style={{ flex: 1, minWidth: '130px' }}>
                  <span style={styles.invoiceMetaBarLabel}>Metode Pengiriman:</span>
                  <span style={styles.invoiceMetaBarValue}>
                    {order.metodePengiriman || 'Via Kurir'}
                  </span>
                </div>
              </div>

              {/* Tabel Rincian Modul */}
              <div className="invoice-table-scroll-container" style={{ position: 'relative', marginTop: '16px', width: '100%', overflowX: 'auto' }}>
                <div style={styles.invoiceRincianHeading}>Rincian Modul</div>

                <table className="invoice-item-table" style={styles.invoiceItemTable}>
                  <thead>
                    <tr style={styles.invoiceThRow}>
                      <th style={{ ...styles.invoiceTh, textAlign: 'left' }}>Judul Modul</th>
                      <th style={{ ...styles.invoiceTh, textAlign: 'center', width: '90px' }}>Jumlah</th>
                      <th style={{ ...styles.invoiceTh, textAlign: 'right', width: '130px' }}>Harga Satuan</th>
                      <th style={{ ...styles.invoiceTh, textAlign: 'right', width: '140px' }}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.items || []).map((item, idx) => (
                      <tr key={idx} style={styles.invoiceTr}>
                        <td style={{ ...styles.invoiceTd, textAlign: 'left' }}>{item.nama}</td>
                        <td style={{ ...styles.invoiceTd, textAlign: 'center' }}>{item.qty}</td>
                        <td style={{ ...styles.invoiceTd, textAlign: 'right' }}>
                          {formatRupiah(item.hargaJual || 0)}
                        </td>
                        <td style={{ ...styles.invoiceTd, textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                          {formatRupiah((item.hargaJual || 0) * (item.qty || 1))}
                        </td>
                      </tr>
                    ))}

                    {/* Biaya Kurir jika ada */}
                    {ongkir > 0 && (
                      <tr style={styles.invoiceTr}>
                        <td style={{ ...styles.invoiceTd, textAlign: 'left' }}>Biaya Kurir</td>
                        <td style={{ ...styles.invoiceTd, textAlign: 'center' }}>-</td>
                        <td style={{ ...styles.invoiceTd, textAlign: 'right' }}>
                          {formatRupiah(ongkir)}
                        </td>
                        <td style={{ ...styles.invoiceTd, textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                          {formatRupiah(ongkir)}
                        </td>
                      </tr>
                    )}

                    {/* Baris Total */}
                    <tr>
                      <td colSpan={2} style={{ padding: '16px 12px 6px', border: 'none' }}></td>
                      <td style={styles.invoiceTotalLabel}>
                        Total:
                      </td>
                      <td style={styles.invoiceTotalValue}>
                        {formatRupiah(order.totalHarga || order.totalBayar || 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Banner Status Pembayaran */}
              {isOrderPaid ? (
                <div style={styles.invoicePaidBanner}>
                  <div style={styles.invoicePaidBannerHead}>
                    Pembayaran Lunas dengan Nominal:
                  </div>
                  <div style={styles.invoicePaidBannerNominal}>
                    {formatRupiah(order.totalHarga || order.totalBayar || 0)}
                  </div>
                  <div style={styles.invoicePaidBannerTerbilang}>
                    {terbilang(order.totalHarga || order.totalBayar || 0)} Rupiah
                  </div>
                </div>
              ) : (
                <div style={styles.invoiceUnpaidBanner}>
                  <div style={styles.invoiceUnpaidBannerHead}>
                    Total Tagihan Pembayaran:
                  </div>
                  <div style={styles.invoiceUnpaidBannerNominal}>
                    {formatRupiah(order.totalHarga || order.totalBayar || 0)}
                  </div>
                  <div style={styles.invoiceUnpaidBannerTerbilang}>
                    {terbilang(order.totalHarga || order.totalBayar || 0)} Rupiah
                  </div>
                </div>
              )}

              {/* Diterbitkan Atas Nama */}
              <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '24px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <div style={{ textAlign: 'left', minWidth: '220px', paddingLeft: '4px' }}>
                  <div style={{ fontSize: '12px', color: '#334155' }}>Diterbitkan Atas Nama</div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>
                    RUMAH SAHABAT QUR'AN
                  </div>
                  
                  {/* Ruang Tanda Tangan */}
                  <div style={{ height: '70px' }} />

                  <div><span style={{ display: 'inline-block', borderBottom: '1.5px solid #0f172a', paddingBottom: '3px', fontSize: '12.5px', fontWeight: '700', color: '#0f172a', lineHeight: '1.4' }}>
                    Ekowati</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '6px', lineHeight: '1.6', letterSpacing: '0.3px', paddingLeft: '2px' }}>Bendahara RSQ Pusat</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Kuitansi */}
      {showKwitansiModal && (
        <div style={{ ...styles.modalOverlay, zIndex: 999999, backgroundColor: 'rgba(0, 0, 0, 0.45)' }} onClick={() => setShowKwitansiModal(false)}>
          <div
            style={styles.kwitansiModalContainer}
            onClick={(e) => e.stopPropagation()}
            className="kwitansi-modal-wrapper"
          >
            {/* Action Bar (Download PDF) */}
            <div style={styles.kwitansiActionBar} className="kwitansi-action-bar no-print">
              <span style={{ fontWeight: '700', fontSize: '15px', color: '#1a3e2b' }}>Pratinjau Kuitansi</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handlePrintKwitansi}
                  className="btn-primary-green"
                  style={styles.btnDownloadPdf}
                >
                  <FileDownloadOutlinedIcon sx={{ fontSize: 19 }} />
                  <span>Unduh Kuitansi (PDF)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowKwitansiModal(false)}
                  className="btn-modal-close-icon"
                  style={styles.modalCloseBtn}
                >
                  <CloseOutlinedIcon sx={{ fontSize: 20 }} />
                </button>
              </div>
            </div>

            <div id="printable-kwitansi" style={styles.kwitansiPaper} className="printable-kwitansi-sheet">
              <div style={styles.kwitansiHeader} className="kwitansi-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <img src={logoRsq} alt="Logo RSQ" style={styles.kwitansiLogo} className="kwitansi-header-logo" />
                  <div>
                    <div style={styles.kwitansiBrandName} className="kwitansi-brand-title">RUMAH SAHABAT QUR'AN</div>
                  </div>
                </div>
              </div>

              <div style={styles.kwitansiDivider} />

              <h2 style={styles.kwitansiTitle}>Kuitansi/Bukti Pembayaran</h2>
              <table style={styles.kwitansiMetaTable} className="kwitansi-meta-table">
                <tbody>
                  <tr>
                    <td style={styles.metaLabelCol}>Nomor</td>
                    <td style={styles.metaColonCol}>:</td>
                    <td style={styles.metaValueCol}>
                      {order.nomor_kwitansi || `KWT/${(order.id || '').replace(/^ORD-/, '')}`}
                    </td>
                  </tr>
                  <tr>
                    <td style={styles.metaLabelCol}>Nama Santri</td>
                    <td style={styles.metaColonCol}>:</td>
                    <td style={styles.metaValueCol}>
                      {order.namaPenerima || order.namaPembeli || 'Fulan bin Fulan'}
                    </td>
                  </tr>
                  <tr>
                    <td style={styles.metaLabelCol}>Total Tagihan</td>
                    <td style={styles.metaColonCol}>:</td>
                    <td style={styles.metaValueCol}>
                      {formatRupiah(order.totalHarga || order.totalBayar || 0)}
                    </td>
                  </tr>
                  <tr>
                    <td style={styles.metaLabelCol}>Tanggal Pemesanan</td>
                    <td style={styles.metaColonCol}>:</td>
                    <td style={styles.metaValueCol}>
                      {formatTanggal(order.tanggal)}
                    </td>
                  </tr>
                  <tr>
                    <td style={styles.metaLabelCol}>Tanggal Pembayaran</td>
                    <td style={styles.metaColonCol}>:</td>
                    <td style={styles.metaValueCol}>
                      {formatTanggal(order.tanggalPembayaran || order.tanggal)}
                    </td>
                  </tr>
                  <tr>
                    <td style={styles.metaLabelCol}>Pembayaran Terverifikasi</td>
                    <td style={styles.metaColonCol}>:</td>
                    <td style={styles.metaValueCol}>
                      {formatTanggal(order.tanggalVerifikasi || order.tanggalPembayaran || order.tanggal)}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ ...styles.metaLabelCol, verticalAlign: 'top' }}>Untuk Pembayaran</td>
                    <td style={{ ...styles.metaColonCol, verticalAlign: 'top' }}>:</td>
                    <td style={styles.metaValueCol}>
                      Pembayaran modul pembelajaran yang dipesan melalui Sistem Inventory RSQ dengan nomor pesanan {order.id}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Diterbitkan Atas Nama */}
              <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '28px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <div style={{ textAlign: 'left', minWidth: '220px', paddingLeft: '4px' }}>
                  <div style={{ fontSize: '12.5px', color: '#334155' }}>Diterbitkan Atas Nama</div>
                  <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0f172a', marginTop: '3px' }}>
                    RUMAH SAHABAT QUR'AN
                  </div>
                  
                  {/* Ruang Tanda Tangan */}
                  <div style={{ height: '90px' }} />

                  <div><span style={{ display: 'inline-block', borderBottom: '1.5px solid #0f172a', paddingBottom: '3px', fontSize: '13px', fontWeight: '700', color: '#0f172a', lineHeight: '1.4' }}>
                    Ekowati</span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '6px', lineHeight: '1.6', letterSpacing: '0.3px', paddingLeft: '2px' }}>Bendahara RSQ Pusat</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-kwitansi, #printable-kwitansi *,
          #printable-invoice, #printable-invoice * {
            visibility: visible !important;
          }
          #printable-kwitansi,
          #printable-invoice {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            max-width: none !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
            z-index: 9999999 !important;
          }
          .no-print {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>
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
    minWidth: 0,
    minHeight: '100vh'
  },
  contentBody: {
    flex: 1,
    padding: '24px 32px 60px',
    maxWidth: '1080px',
    width: '100%',
    margin: '0 auto',
    boxSizing: 'border-box'
  },
  toast: {
    position: 'fixed',
    top: '24px',
    right: '24px',
    color: '#ffffff',
    padding: '12px 20px',
    borderRadius: '10px',
    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.2)',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    zIndex: 10010,
    fontSize: '13.5px',
    fontWeight: '500'
  },
  pageHeaderBar: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginBottom: '24px'
  },
  btnKembali: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    borderRadius: '10px',
    border: '1px solid #c7d9cd',
    backgroundColor: '#ffffff',
    color: '#23573c',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer',
    width: 'fit-content',
    transition: 'all 0.15s ease'
  },
  pageTitleWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  pageTitle: {
    fontSize: '22px',
    fontWeight: '700',
    color: '#0f291e',
    margin: 0,
    letterSpacing: '-0.2px'
  },
  pageSubtitle: {
    fontSize: '13px',
    color: '#5b7566',
    margin: 0,
    lineHeight: '1.5'
  },
  gridContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  headerStatusCard: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '16px 20px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  headerStatusTopRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    width: '100%'
  },
  headerOrderIdRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  headerOrderIdLabel: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: '0.4px',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap'
  },
  headerOrderIdValue: {
    fontSize: '15px',
    fontWeight: '800',
    color: '#0f291e',
    letterSpacing: '0.3px',
    whiteSpace: 'nowrap'
  },
  headerOrderDateRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  headerOrderDateLabel: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: '0.4px',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap'
  },
  headerOrderDateValue: {
    fontSize: '12.5px',
    fontWeight: '600',
    color: '#334155',
    whiteSpace: 'nowrap'
  },
  statusBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0 12px',
    height: '28px',
    borderRadius: '6px',
    fontSize: '11.5px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box'
  },
  alertReject: {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '10px',
    padding: '14px 16px',
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-start'
  },
  alertCancel: {
    backgroundColor: '#f8fafc',
    border: '1px solid #cbd5e1',
    borderRadius: '10px',
    padding: '14px 16px',
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-start'
  },
  alertExpired: {
    backgroundColor: '#fff7ed',
    border: '1px solid #fdba74',
    borderRadius: '10px',
    padding: '14px 16px',
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-start'
  },
  alertDeadline: {
    backgroundColor: '#fffbeb',
    border: '1px solid #fde68a',
    borderRadius: '10px',
    padding: '14px 16px',
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-start'
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '20px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
  },
  sectionCardHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    paddingBottom: '14px',
    marginBottom: '16px',
    borderBottom: '1px solid #f1f5f9'
  },
  sectionIconBadge: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    backgroundColor: '#eaf4ee',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  sectionHeading: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#0f291e',
    margin: 0
  },
  infoGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '16px'
  },
  infoItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  infoLabel: {
    fontSize: '11px',
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: '0.4px',
    textTransform: 'uppercase'
  },
  infoValue: {
    fontSize: '13.5px',
    fontWeight: '600',
    color: '#1e293b',
    margin: 0
  },
  bankCardWrapper: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  bankDetailCard: {
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: '12px',
    padding: '16px 18px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px'
  },
  bankInfoHead: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '10px'
  },
  bankNameTag: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#166534',
    letterSpacing: '0.4px',
    display: 'block'
  },
  rekeningNumRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginTop: '4px'
  },
  rekeningNumber: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#0f291e',
    letterSpacing: '1px'
  },
  btnSalinRekening: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '4px 10px',
    borderRadius: '6px',
    backgroundColor: '#ffffff',
    border: '1px solid #166534',
    color: '#166534',
    fontSize: '11.5px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  rekeningHolder: {
    fontSize: '12px',
    color: '#475569',
    marginTop: '2px'
  },
  uploadContainer: {
    borderTop: '1px dashed #bbf7d0',
    paddingTop: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  uploadHeadRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap'
  },
  uploadTitle: {
    fontSize: '12.5px',
    fontWeight: '700',
    color: '#166534'
  },
  dropzoneWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '14px 16px',
    borderRadius: '10px',
    backgroundColor: '#ffffff',
    border: '1.5px dashed #86efac',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  dropzoneIconBox: {
    width: '40px',
    height: '40px',
    borderRadius: '8px',
    backgroundColor: '#eaf4ee',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  dropzoneTextBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },
  dropzoneBold: {
    fontSize: '12.5px',
    fontWeight: '700',
    color: '#166534'
  },
  dropzoneHint: {
    fontSize: '11px',
    color: '#64748b'
  },
  proofPreviewCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '12px',
    padding: '14px',
    borderRadius: '10px',
    backgroundColor: '#ffffff',
    border: '1px solid #bbf7d0',
    width: 'fit-content'
  },
  proofPreviewImg: {
    width: '215px',
    height: '215px',
    objectFit: 'cover',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    flexShrink: 0,
    cursor: 'pointer'
  },
  zoomBadge: {
    position: 'absolute',
    bottom: '8px',
    right: '8px',
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none'
  },
  proofBtnGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    width: '215px'
  },
  btnChangeProof: {
    flex: 1,
    textAlign: 'center',
    padding: '7px 10px',
    borderRadius: '6px',
    border: '1px solid #23573c',
    backgroundColor: '#ffffff',
    color: '#23573c',
    fontSize: '11.5px',
    fontWeight: '700',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnDeleteProof: {
    flex: 1,
    textAlign: 'center',
    padding: '7px 10px',
    borderRadius: '6px',
    border: '1px solid #fecaca',
    backgroundColor: '#fff5f5',
    color: '#dc2626',
    fontSize: '11.5px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  btnReuploadProof: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '10px 18px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 2px 6px rgba(35, 87, 60, 0.2)'
  },
  btnSaveProofInline: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '8px 14px',
    borderRadius: '6px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '12.5px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 2px 5px rgba(35, 87, 60, 0.2)',
    width: '215px'
  },
  summaryItemsScroll: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  summaryItemRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '12px 14px',
    borderRadius: '12px',
    backgroundColor: '#ffffff',
    border: '1.2px solid #eef2f6',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)'
  },
  summaryItemThumb: {
    width: '46px',
    height: '60px',
    objectFit: 'cover',
    borderRadius: '6px',
    border: '1px solid #e2e8f0',
    flexShrink: 0
  },
  summaryItemThumbFallback: {
    width: '46px',
    height: '60px',
    borderRadius: '6px',
    backgroundColor: '#f1f5f9',
    border: '1px solid #e2e8f0',
    color: '#64748b',
    fontSize: '9px',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: '3px',
    boxSizing: 'border-box',
    flexShrink: 0
  },
  summaryItemInfo: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: '4px'
  },
  summaryItemTopRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    width: '100%'
  },
  summaryItemBottomRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    width: '100%',
    marginTop: '6px'
  },
  summaryItemTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#0f172a',
    lineHeight: '1.3',
    flex: 1
  },
  summaryItemQtyPrice: {
    fontSize: '12px',
    color: '#64748b',
    fontWeight: '500',
    whiteSpace: 'nowrap',
    flexShrink: 0
  },
  summaryItemTotalRight: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#23573c',
    whiteSpace: 'nowrap',
    flexShrink: 0,
    textAlign: 'right'
  },
  calculationSection: {
    backgroundColor: '#f8fafc',
    borderRadius: '12px',
    padding: '14px 16px',
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    marginTop: '14px'
  },
  calcRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '13.5px'
  },
  calcLabel: {
    color: '#475569',
    fontWeight: '500',
    fontSize: '13.5px'
  },
  calcValue: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#23573c'
  },
  freeShippingTag: {
    color: '#16a34a',
    fontWeight: '700',
    fontSize: '13px'
  },
  totalPaymentRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: '4px'
  },
  totalPaymentLabel: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#0f172a',
    display: 'block'
  },
  totalPaymentNumber: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#23573c'
  },
  bottomActionsCard: {
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    boxSizing: 'border-box',
    backgroundColor: 'transparent',
    border: 'none',
    padding: 0
  },
  btnBatalkanOrder: {
    width: '100%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '11px 20px',
    borderRadius: '8px',
    border: '1.5px solid #f87171',
    backgroundColor: '#fff5f5',
    color: '#dc2626',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer',
    textAlign: 'center',
    transition: 'all 0.15s ease'
  },
  btnPesanLagi: {
    width: '100%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '11px 20px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  btnKonfirmasiSelesai: {
    width: '100%',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '12px 20px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    textAlign: 'center',
    boxShadow: '0 4px 12px rgba(35, 87, 60, 0.25)',
    transition: 'all 0.15s ease'
  },
  buktiSampaiSelesaiCard: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '16px',
    padding: '16px',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '12px'
  },
  buktiSampaiSelesaiImgWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px',
    flexShrink: 0
  },
  buktiSampaiSelesaiImg: {
    width: '100px',
    height: '100px',
    objectFit: 'cover',
    borderRadius: '10px',
    border: '1px solid #cbd5e1',
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
  },
  buktiSampaiZoomHint: {
    fontSize: '10.5px',
    color: '#64748b',
    textAlign: 'center'
  },
  buktiSampaiSelesaiInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    flex: 1
  },
  buktiSampaiBadgeSuccess: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '4px 10px',
    borderRadius: '6px',
    backgroundColor: '#dcfce7',
    color: '#15803d',
    fontSize: '12px',
    fontWeight: '700',
    width: 'fit-content'
  },
  buktiSampaiTanggal: {
    margin: 0,
    fontSize: '12.5px',
    color: '#334155'
  },
  buktiSampaiSelesaiNoPhoto: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    padding: '14px 16px',
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: '12px'
  },
  modalContentKonfirmasiSelesai: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    maxWidth: '500px',
    width: '95%',
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
    overflow: 'hidden'
  },
  modalHeaderKonfirmasiSelesai: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9'
  },
  modalIconWrapGreen: {
    width: '38px',
    height: '38px',
    borderRadius: '50%',
    backgroundColor: '#dcfce7',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  modalKonfirmasiTitle: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#0f172a',
    margin: 0
  },
  modalKonfirmasiSubtitle: {
    fontSize: '12px',
    color: '#64748b',
    margin: '2px 0 0'
  },
  modalKonfirmasiBody: {
    padding: '18px 20px',
    overflowY: 'auto'
  },
  konfirmasiAlertBox: {
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: '10px',
    padding: '12px 14px'
  },
  konfirmasiAlertText: {
    fontSize: '13px',
    color: '#166534',
    lineHeight: '1.5',
    margin: 0
  },
  uploadBuktiLabel: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#1e293b',
    display: 'block'
  },
  badgeOpsional: {
    fontSize: '11px',
    fontWeight: '600',
    color: '#0284c7',
    backgroundColor: '#e0f2fe',
    padding: '2px 8px',
    borderRadius: '999px'
  },
  dropzoneBuktiSampai: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px 14px',
    border: '2px dashed #cbd5e1',
    borderRadius: '10px',
    backgroundColor: '#f8fafc',
    cursor: 'pointer',
    textAlign: 'center',
    transition: 'all 0.2s ease',
    marginTop: '4px'
  },
  dropzoneTextPrimary: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#23573c',
    marginBottom: '2px'
  },
  dropzoneTextSecondary: {
    fontSize: '11.5px',
    color: '#64748b'
  },
  buktiSampaiPreviewBox: {
    border: '1px solid #e2e8f0',
    borderRadius: '10px',
    padding: '10px',
    backgroundColor: '#f8fafc',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginTop: '4px'
  },
  buktiSampaiPreviewImg: {
    width: '64px',
    height: '64px',
    objectFit: 'cover',
    borderRadius: '8px',
    cursor: 'pointer',
    border: '1px solid #cbd5e1'
  },
  buktiSampaiPreviewActions: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  btnHapusBuktiSampai: {
    padding: '4px 10px',
    fontSize: '11.5px',
    fontWeight: '600',
    borderRadius: '6px',
    cursor: 'pointer',
    width: 'fit-content'
  },
  modalKonfirmasiFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '10px',
    padding: '14px 20px',
    borderTop: '1px solid #f1f5f9',
    backgroundColor: '#ffffff'
  },
  btnBatalModalKonfirmasi: {
    padding: '9px 18px',
    fontSize: '13px',
    fontWeight: '600',
    borderRadius: '8px',
    cursor: 'pointer'
  },
  btnSubmitKonfirmasiSelesai: {
    padding: '9px 20px',
    fontSize: '13px',
    fontWeight: '700',
    borderRadius: '8px',
    cursor: 'pointer',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    boxShadow: '0 3px 10px rgba(35, 87, 60, 0.25)'
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '60px 24px',
    textAlign: 'center',
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center'
  },
  emptyIconWrap: {
    width: '80px',
    height: '80px',
    borderRadius: '50%',
    backgroundColor: '#f1f5f9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '16px'
  },
  emptyTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#0f291e',
    margin: '0 0 6px'
  },
  emptySubtitle: {
    fontSize: '13px',
    color: '#64748b',
    margin: '0 0 20px',
    maxWidth: '420px',
    lineHeight: '1.5'
  },
  btnPrimaryLg: {
    padding: '10px 24px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '13.5px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  // Modal Cancel
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10006,
    padding: '16px'
  },
  modalContentCancel: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    maxWidth: '440px',
    width: '100%',
    overflow: 'hidden',
    boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
  },
  modalCancelHeader: {
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  modalCancelTitle: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#0f291e',
    margin: 0
  },
  modalCloseBtn: {
    border: 'none',
    backgroundColor: 'transparent',
    cursor: 'pointer',
    color: '#64748b',
    padding: '4px'
  },
  modalCancelBody: {
    padding: '20px'
  },
  modalCancelText: {
    fontSize: '13px',
    color: '#334155',
    lineHeight: '1.6',
    margin: 0
  },
  modalCancelFooter: {
    padding: '14px 20px',
    backgroundColor: '#f8fafc',
    borderTop: '1px solid #f1f5f9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '10px'
  },
  btnBatalModal: {
    padding: '8px 16px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#475569',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer'
  },
  btnConfirmCancelModal: {
    padding: '8px 16px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#dc2626',
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  // Lightbox
  lightboxOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10008,
    padding: '20px'
  },
  lightboxContent: {
    maxWidth: '90vw',
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    overflow: 'hidden'
  },
  lightboxHeader: {
    padding: '12px 18px',
    borderBottom: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc'
  },
  lightboxTitle: {
    fontSize: '13.5px',
    fontWeight: '700',
    color: '#0f291e'
  },
  lightboxCloseBtn: {
    border: 'none',
    backgroundColor: 'transparent',
    cursor: 'pointer',
    color: '#64748b',
    padding: '4px'
  },
  lightboxImgWrap: {
    padding: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    overflow: 'auto'
  },
  lightboxImg: {
    maxWidth: '100%',
    maxHeight: '75vh',
    objectFit: 'contain'
  },
  kwitansiModalContainer: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    maxWidth: '600px',
    width: '100%',
    maxHeight: '92vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
    overflow: 'hidden'
  },
  kwitansiActionBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '14px 24px',
    backgroundColor: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    boxSizing: 'border-box'
  },
  btnDownloadPdf: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '9px 18px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '13.5px',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(35, 87, 60, 0.25)',
    transition: 'background-color 0.2s ease'
  },
  kwitansiPaper: {
    backgroundColor: '#ffffff',
    margin: '0 auto',
    padding: '20px 30px 28px',
    width: '100%',
    maxWidth: '560px',
    boxSizing: 'border-box',
    borderRadius: '0 0 16px 16px',
    boxShadow: 'none',
    overflowY: 'auto',
    overflowX: 'hidden',
    fontFamily: "'Times New Roman', Times, serif, 'Poppins', sans-serif"
  },
  kwitansiHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '16px'
  },
  kwitansiLogo: {
    width: '68px',
    height: '68px',
    objectFit: 'contain'
  },
  kwitansiBrandName: {
    fontSize: '20px',
    fontWeight: '800',
    color: '#1a3e2b',
    letterSpacing: '0.5px',
    fontFamily: "'Poppins', sans-serif"
  },
  kwitansiDivider: {
    height: '2px',
    backgroundColor: '#1a3e2b',
    margin: '14px 0 16px',
    width: '100%'
  },
  kwitansiTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#0f172a',
    margin: '0 0 16px 0',
    textAlign: 'left'
  },
  kwitansiMetaTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
    lineHeight: '1.7',
    color: '#1e293b'
  },
  metaLabelCol: {
    width: '210px',
    color: '#475569',
    fontWeight: '500',
    padding: '3px 0'
  },
  metaColonCol: {
    width: '14px',
    color: '#475569',
    fontWeight: '600',
    padding: '3px 0',
    textAlign: 'center'
  },
  metaValueCol: {
    color: '#0f172a',
    padding: '3px 0'
  },
  btnLihatInvoiceHeader: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '7px 16px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    boxShadow: '0 2px 6px rgba(35, 87, 60, 0.25)'
  },
  invoiceDocNumber: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#0f172a',
    marginTop: '3px'
  },
  invoicePartiesGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '24px',
    marginBottom: '16px',
    fontSize: '12px',
    lineHeight: '1.6'
  },
  invoicePartyCol: {
    display: 'flex',
    flexDirection: 'column'
  },
  invoicePartyHeader: {
    fontWeight: '700',
    fontSize: '13px',
    color: '#0f172a',
    marginBottom: '6px'
  },
  invoicePartyTable: {
    width: '100%',
    borderCollapse: 'collapse'
  },
  invoicePartyLabel: {
    color: '#475569',
    width: '95px',
    padding: '2px 0',
    verticalAlign: 'top',
    fontSize: '11.5px'
  },
  invoicePartyColon: {
    width: '10px',
    textAlign: 'center',
    padding: '2px 0',
    verticalAlign: 'top',
    color: '#475569'
  },
  invoicePartyValue: {
    color: '#0f172a',
    padding: '2px 0',
    verticalAlign: 'top',
    fontSize: '11.5px'
  },
  invoiceMetaBar: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
    padding: '8px 12px',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '6px',
    fontSize: '12px',
    marginBottom: '14px'
  },
  invoiceMetaBarLabel: {
    fontWeight: '700',
    color: '#475569',
    marginRight: '6px'
  },
  invoiceMetaBarValue: {
    color: '#0f172a',
    fontWeight: '600'
  },
  lunasWatermarkStamp: {
    position: 'absolute',
    top: '40%',
    left: '50%',
    transform: 'translate(-50%, -50%) rotate(-18deg)',
    border: '4px double rgba(234, 88, 12, 0.28)',
    borderRadius: '12px',
    padding: '8px 36px',
    color: 'rgba(234, 88, 12, 0.28)',
    fontSize: '52px',
    fontWeight: '900',
    letterSpacing: '8px',
    pointerEvents: 'none',
    userSelect: 'none',
    fontFamily: "'Arial Black', Impact, sans-serif",
    zIndex: 2,
    textTransform: 'uppercase'
  },
  invoiceRincianHeading: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#1a3e2b',
    marginBottom: '10px',
    letterSpacing: '-0.2px'
  },
  invoiceItemTable: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '12.5px',
    border: 'none'
  },
  invoiceThRow: {
    backgroundColor: '#f8fafc'
  },
  invoiceTh: {
    padding: '9px 12px',
    border: 'none',
    fontWeight: '700',
    color: '#334155',
    fontSize: '12.5px'
  },
  invoiceTr: {
    borderBottom: '1px solid #f1f5f9'
  },
  invoiceTd: {
    padding: '11px 12px',
    border: 'none',
    color: '#334155',
    fontSize: '12.5px'
  },
  invoiceTotalLabel: {
    padding: '16px 12px 6px',
    textAlign: 'right',
    fontWeight: '700',
    fontSize: '13.5px',
    color: '#0f172a',
    border: 'none'
  },
  invoiceTotalValue: {
    padding: '16px 12px 6px',
    textAlign: 'right',
    fontWeight: '700',
    fontSize: '15px',
    color: '#166534',
    border: 'none'
  },
  invoicePaidBanner: {
    marginTop: '16px',
    borderLeft: '4px solid #16a34a',
    backgroundColor: '#f0fdf4',
    padding: '10px 14px',
    borderRadius: '0 8px 8px 0'
  },
  invoicePaidBannerHead: {
    fontSize: '11.5px',
    color: '#166534',
    fontWeight: '600'
  },
  invoicePaidBannerNominal: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#166534',
    marginTop: '2px'
  },
  invoicePaidBannerTerbilang: {
    fontSize: '12px',
    fontStyle: 'italic',
    color: '#15803d',
    marginTop: '2px'
  },
  invoiceUnpaidBanner: {
    marginTop: '16px',
    borderLeft: '4px solid #d97706',
    backgroundColor: '#fffbeb',
    padding: '10px 14px',
    borderRadius: '0 8px 8px 0'
  },
  invoiceUnpaidBannerHead: {
    fontSize: '11.5px',
    color: '#92400e',
    fontWeight: '600'
  },
  invoiceUnpaidBannerNominal: {
    fontSize: '18px',
    fontWeight: '800',
    color: '#b45309',
    marginTop: '2px'
  },
  invoiceUnpaidBannerTerbilang: {
    fontSize: '12px',
    fontStyle: 'italic',
    color: '#92400e',
    marginTop: '2px'
  },
  btnLihatKwitansiHeader: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '7px 16px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    boxShadow: '0 2px 6px rgba(35, 87, 60, 0.25)'
  }
};
