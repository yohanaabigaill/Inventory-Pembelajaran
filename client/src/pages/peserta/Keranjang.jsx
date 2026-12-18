import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiRequest } from '../../utils/api';

// Icons
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import RemoveShoppingCartOutlinedIcon from '@mui/icons-material/RemoveShoppingCartOutlined';
import { Checkbox } from '@mui/material';

const MAX_PO_QTY = 100;
const isInactiveItem = (item) =>
  item?.isActive === false || item?.is_active === false || Number(item?.is_active) === 0;
const isPoItem = (item) =>
  !isInactiveItem(item) && (!!item?.isPo || (item?.stok !== undefined && Number(item.stok) <= 0));
const getMaxQty = (item) => (isPoItem(item) ? MAX_PO_QTY : Math.max(1, Number(item?.stok) || 1));

export default function Keranjang() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // State keranjang
  const [cartItems, setCartItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [isMutating, setIsMutating] = useState(false);
  const [updatingIds, setUpdatingIds] = useState({});
  const [failedCovers, setFailedCovers] = useState({});
  const serverQtyRef = useRef({});
  const inFlightSyncRef = useRef({});
  const syncSeqRef = useRef({});
  const qtyDebounceTimersRef = useRef({});
  const appliedPrecheckRef = useRef(false);
  const appliedWarningRef = useRef(false);

  // Toast
  const [notification, setNotification] = useState(null);
  const notifTimerRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    setNotification({ message, type });
    notifTimerRef.current = setTimeout(() => {
      setNotification(null);
    }, 3200);
  };

  const syncServerQtySnapshot = (items = []) => {
    const nextMap = {};
    items.forEach((it) => {
      nextMap[it.id] = Number(it.qty) || 1;
    });
    serverQtyRef.current = nextMap;
  };

  const mergeWithCheckedState = (serverItems, prevItems = []) => {
    const checkedIds = new Set(prevItems.filter((it) => it.checked).map((it) => it.id));
    const list = Array.isArray(serverItems) ? serverItems : [];
    syncServerQtySnapshot(list);
    return list.map((it) => ({
      ...it,
      checked: checkedIds.has(it.id),
    }));
  };

  // Ambil data keranjang dari backend
  const loadCart = useCallback(async () => {
    setIsLoading(true);
    setFetchError('');
    try {
      const res = await apiRequest('/api/keranjang');
      const serverItems = Array.isArray(res?.data) ? res.data : [];
      syncServerQtySnapshot(serverItems);

      let initialCheckedIds = new Set();
      if (!appliedPrecheckRef.current && Array.isArray(location.state?.precheckedIds) && location.state.precheckedIds.length > 0) {
        appliedPrecheckRef.current = true;
        const requestedSet = new Set(location.state.precheckedIds.map((id) => Number(id)));
        const matchedItems = serverItems.filter((it) => requestedSet.has(Number(it.id)));
        if (matchedItems.length > 0) {
          const targetIsPo = isPoItem(matchedItems[0]);
          matchedItems
            .filter((it) => isPoItem(it) === targetIsPo)
            .forEach((it) => initialCheckedIds.add(it.id));
        }
      }

      if (!appliedWarningRef.current && location.state?.warningToast) {
        appliedWarningRef.current = true;
        showToast(location.state.warningToast, 'error');
      }

      setCartItems(
        serverItems.map((it) => ({
          ...it,
          checked: !isInactiveItem(it) && initialCheckedIds.has(it.id),
        }))
      );
    } catch (err) {
      setFetchError(err.message || 'Gagal memuat keranjang belanja.');
    } finally {
      setIsLoading(false);
    }
  }, [location.state]);

  useEffect(() => {
    loadCart();

    return () => {
      if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
      Object.values(qtyDebounceTimersRef.current).forEach((timerId) => clearTimeout(timerId));
      qtyDebounceTimersRef.current = {};
    };
  }, [loadCart]);

  const formatRupiah = (number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(number);
  };

  // Hitung item yang dicentang
  const activeCartItems = cartItems.filter((item) => !isInactiveItem(item));
  const checkedItems = cartItems.filter((item) => !isInactiveItem(item) && item.checked);
  const checkedCount = checkedItems.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const checkedTotalHarga = checkedItems.reduce(
    (sum, item) => sum + item.hargaJual * (Number(item.qty) || 0),
    0
  );

  const isAllChecked = activeCartItems.length > 0 && activeCartItems.every((item) => item.checked);
  const isSomeChecked = checkedItems.length > 0 && !isAllChecked;

  // Toggle centang item (pisahkan Ready Stock vs Pre-Order)
  const handleToggleItemCheck = (modulId, checked) => {
    const targetItem = cartItems.find((item) => item.id === modulId);
    if (!targetItem) return;

    if (isInactiveItem(targetItem)) {
      showToast('Modul ini sedang nonaktif dan tidak tersedia untuk dipesan.', 'error');
      return;
    }

    const nextChecked = typeof checked === 'boolean' ? checked : !targetItem.checked;
    if (nextChecked && checkedItems.length > 0) {
      const activeIsPo = isPoItem(checkedItems[0]);
      if (isPoItem(targetItem) !== activeIsPo) {
        showToast('Modul Ready Stock dan Pre-Order (PO) harus di-checkout secara terpisah.', 'error');
        return;
      }
    }

    setCartItems((prev) =>
      prev.map((item) => (item.id === modulId ? { ...item, checked: nextChecked } : item))
    );
  };

  // Toggle pilih semua (mengikuti kelompok Ready Stock atau PO jika keranjang campuran)
  const handleToggleSelectAll = (checked) => {
    const hasReady = activeCartItems.some((item) => !isPoItem(item));
    const hasPo = activeCartItems.some((item) => isPoItem(item));

    if (!hasReady || !hasPo) {
      const nextVal = typeof checked === 'boolean' ? checked : !isAllChecked;
      setCartItems((prev) =>
        prev.map((item) => ({ ...item, checked: isInactiveItem(item) ? false : nextVal }))
      );
      return;
    }

    if (checkedItems.length > 0 && checked === false) {
      setCartItems((prev) => prev.map((item) => ({ ...item, checked: false })));
      return;
    }

    const targetIsPo = checkedItems.length > 0 ? isPoItem(checkedItems[0]) : false;
    const sameTypeItems = activeCartItems.filter((item) => isPoItem(item) === targetIsPo);
    const allSameTypeChecked = sameTypeItems.length > 0 && sameTypeItems.every((item) => item.checked);

    if (allSameTypeChecked) {
      setCartItems((prev) => prev.map((item) => ({ ...item, checked: false })));
      return;
    }

    setCartItems((prev) =>
      prev.map((item) => ({
        ...item,
        checked: !isInactiveItem(item) && isPoItem(item) === targetIsPo,
      }))
    );
    showToast('Modul Ready Stock dan Pre-Order (PO) harus di-checkout secara terpisah.', 'error');
  };

  const syncCartQtyToServer = (modulId, targetQty) => {
    const reqSeq = (syncSeqRef.current[modulId] || 0) + 1;
    syncSeqRef.current[modulId] = reqSeq;
    setUpdatingIds((prev) => ({ ...prev, [modulId]: true }));

    const promise = (async () => {
      try {
        const res = await apiRequest(`/api/keranjang/${modulId}`, {
          method: 'PUT',
          body: JSON.stringify({ jumlah: targetQty }),
        });
        if (syncSeqRef.current[modulId] !== reqSeq) {
          return null;
        }
        if (Array.isArray(res?.data)) {
          setCartItems((prev) => mergeWithCheckedState(res.data, prev));
          return res.data;
        }
        serverQtyRef.current[modulId] = targetQty;
        return null;
      } catch (err) {
        if (syncSeqRef.current[modulId] !== reqSeq) {
          return null;
        }
        showToast(err.message || 'Gagal memperbarui jumlah keranjang.', 'error');
        try {
          const refreshRes = await apiRequest('/api/keranjang');
          if (syncSeqRef.current[modulId] === reqSeq && Array.isArray(refreshRes?.data)) {
            setCartItems((prev) => mergeWithCheckedState(refreshRes.data, prev));
          }
        } catch {
        }
        return null;
      } finally {
        if (syncSeqRef.current[modulId] === reqSeq) {
          delete inFlightSyncRef.current[modulId];
          setUpdatingIds((prev) => {
            const next = { ...prev };
            delete next[modulId];
            return next;
          });
        }
      }
    })();

    inFlightSyncRef.current[modulId] = promise;
    return promise;
  };

  const clearQtyDebounce = (modulId) => {
    if (qtyDebounceTimersRef.current[modulId]) {
      clearTimeout(qtyDebounceTimersRef.current[modulId]);
      delete qtyDebounceTimersRef.current[modulId];
    }
  };

  // Update qty (jika syncServer = true langsung kirim ke backend; jika false pakai auto-save debounce 500ms)
  const handleUpdateCartQty = (modulId, newQty, syncServer = true) => {
    if (syncServer && updatingIds[modulId]) return;
    const currentItem = cartItems.find((it) => it.id === modulId);
    if (!currentItem) return;

    clearQtyDebounce(modulId);

    if (newQty === '') {
      setCartItems((prev) =>
        prev.map((item) => (item.id === modulId ? { ...item, qty: '' } : item))
      );
      return;
    }

    const parsed = Number(newQty);
    if (parsed < 1 && Number(currentItem.qty) === 1) {
      return;
    }

    const po = isPoItem(currentItem);
    const maxQty = getMaxQty(currentItem);
    if (!po && currentItem.stok > 0 && parsed > currentItem.stok) {
      showToast('Jumlah melebihi sisa stok', 'error');
    } else if (po && parsed > MAX_PO_QTY) {
      showToast(`Maksimal pemesanan Pre-Order adalah ${MAX_PO_QTY} per modul.`, 'error');
    }

    const clamped = Math.max(1, Math.min(parsed || 1, maxQty));

    setCartItems((prev) =>
      prev.map((item) =>
        item.id === modulId ? { ...item, qty: clamped, isPo: po } : item
      )
    );

    if (syncServer) {
      syncCartQtyToServer(modulId, clamped);
    } else if (Number(serverQtyRef.current[modulId]) !== clamped) {
      qtyDebounceTimersRef.current[modulId] = setTimeout(() => {
        delete qtyDebounceTimersRef.current[modulId];
        syncCartQtyToServer(modulId, clamped);
      }, 500);
    }
  };

  // Hapus satu item
  const handleRemoveFromCart = async (modulId) => {
    if (isMutating) return;
    clearQtyDebounce(modulId);
    syncSeqRef.current[modulId] = (syncSeqRef.current[modulId] || 0) + 1;
    delete inFlightSyncRef.current[modulId];
    setUpdatingIds((prev) => {
      const next = { ...prev };
      delete next[modulId];
      return next;
    });

    setIsMutating(true);
    try {
      const res = await apiRequest(`/api/keranjang/${modulId}`, {
        method: 'DELETE',
      });
      if (Array.isArray(res?.data)) {
        setCartItems((prev) => mergeWithCheckedState(res.data, prev));
      } else {
        setCartItems((prev) => prev.filter((item) => item.id !== modulId));
      }
      showToast(res?.message || 'Modul berhasil dihapus dari keranjang');
    } catch (err) {
      showToast(err.message || 'Gagal menghapus modul dari keranjang.', 'error');
    } finally {
      setIsMutating(false);
    }
  };

  // Hapus item terpilih
  const handleRemoveSelected = async () => {
    if (checkedItems.length === 0 || isMutating) return;
    const modulIds = checkedItems.map((it) => it.id);
    modulIds.forEach((id) => {
      clearQtyDebounce(id);
      syncSeqRef.current[id] = (syncSeqRef.current[id] || 0) + 1;
      delete inFlightSyncRef.current[id];
    });
    setUpdatingIds((prev) => {
      const next = { ...prev };
      modulIds.forEach((id) => delete next[id]);
      return next;
    });

    setIsMutating(true);
    try {
      const res = await apiRequest('/api/keranjang/hapus-massal', {
        method: 'POST',
        body: JSON.stringify({ modul_ids: modulIds }),
      });
      if (Array.isArray(res?.data)) {
        setCartItems((prev) => mergeWithCheckedState(res.data, prev));
      } else {
        setCartItems((prev) => prev.filter((item) => !item.checked));
      }
      showToast(res?.message || `${checkedItems.length} modul terpilih dihapus dari keranjang`);
    } catch (err) {
      showToast(err.message || 'Gagal menghapus modul terpilih.', 'error');
    } finally {
      setIsMutating(false);
    }
  };

  // Buka checkout (pastikan perubahan qty tersimpan ke server & tidak campur Ready + PO)
  const handleProceedToCheckout = async () => {
    if (checkedItems.length === 0) {
      showToast('Pilih setidaknya 1 modul untuk checkout', 'error');
      return;
    }

    if (isMutating) return;

    const hasReady = checkedItems.some((it) => !isPoItem(it));
    const hasPo = checkedItems.some((it) => isPoItem(it));
    if (hasReady && hasPo) {
      showToast('Modul Ready Stock dan Pre-Order (PO) harus di-checkout secara terpisah.', 'error');
      return;
    }

    Object.keys(qtyDebounceTimersRef.current).forEach(clearQtyDebounce);

    let latestServerCart = null;
    let hasSyncFailure = false;
    const pendingEntries = Object.entries(inFlightSyncRef.current);
    const pendingPromises = pendingEntries.map(([, p]) => p);
    if (pendingPromises.length > 0) {
      setIsMutating(true);
      try {
        const results = await Promise.all(pendingPromises);
        results.forEach((resArr, idx) => {
          if (Array.isArray(resArr)) {
            latestServerCart = resArr;
          } else {
            const failedId = Number(pendingEntries[idx][0]);
            if (checkedItems.some((it) => Number(it.id) === failedId)) {
              hasSyncFailure = true;
            }
          }
        });
      } finally {
        setIsMutating(false);
      }
    }

    if (hasSyncFailure) {
      return;
    }

    let itemsForCheckout = checkedItems.map((it) => {
      const maxQty = getMaxQty(it);
      const safeQty = Math.max(1, Math.min(Number(it.qty) || 1, maxQty));
      return { ...it, qty: safeQty };
    });

    const dirtyItems = itemsForCheckout.filter(
      (it) => Number(serverQtyRef.current[it.id]) !== Number(it.qty)
    );

    if (dirtyItems.length > 0) {
      setIsMutating(true);
      try {
        for (const dirty of dirtyItems) {
          const updated = await syncCartQtyToServer(dirty.id, dirty.qty);
          if (Array.isArray(updated)) {
            latestServerCart = updated;
          } else {
            hasSyncFailure = true;
          }
        }
      } finally {
        setIsMutating(false);
      }
    }

    if (hasSyncFailure) {
      return;
    }

    if (Array.isArray(latestServerCart)) {
      const checkedSet = new Set(itemsForCheckout.map((it) => it.id));
      itemsForCheckout = latestServerCart.filter((it) => checkedSet.has(it.id));
    }

    navigate('/checkout', {
      state: {
        items: itemsForCheckout,
        canEditQty: false,
        from: 'keranjang'
      }
    });
  };


  return (
    <div style={styles.layoutContainer}>
      <Sidebar
        role="santri"
        activeMenu=""
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />

      <div style={styles.mainWrapper}>
        <Navbar
          title="Keranjang Belanja"
          onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        />

        <main className="cart-content-body" style={styles.contentBody}>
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

          {/* Navigasi kembali */}
          <div style={styles.topBar}>
            <button
              type="button"
              onClick={() => navigate('/katalog-modul')}
              className="btn-secondary-outline"
              style={styles.btnKembaliKatalog}
            >
              <ArrowBackOutlinedIcon sx={{ fontSize: 18 }} />
              <span>Kembali ke Katalog Modul</span>
            </button>
          </div>

          {isLoading ? (
            <div style={styles.emptyCartBox}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#475569' }}>
                Memuat keranjang belanja...
              </p>
            </div>
          ) : fetchError ? (
            <div style={styles.emptyCartBox}>
              <div style={{ ...styles.emptyCartIconWrap, backgroundColor: '#fef2f2' }}>
                <ErrorOutlineOutlinedIcon sx={{ fontSize: 48, color: '#dc2626' }} />
              </div>
              <h3 style={{ ...styles.emptyCartTitle, color: '#dc2626' }}>Gagal Memuat Keranjang</h3>
              <p style={styles.emptyCartDesc}>{fetchError}</p>
              <button
                type="button"
                onClick={loadCart}
                className="btn-primary-green"
                style={styles.btnMulaiBelanja}
              >
                Coba Lagi
              </button>
            </div>
          ) : cartItems.length === 0 ? (
            /* Keranjang kosong */
            <div style={styles.emptyCartBox}>
              <div style={styles.emptyCartIconWrap}>
                <RemoveShoppingCartOutlinedIcon sx={{ fontSize: 56, color: '#94a3b8' }} />
              </div>
              <h3 style={styles.emptyCartTitle}>Keranjang Belanja Anda Kosong</h3>
              <p style={styles.emptyCartDesc}>
                Yuk, temukan modul pembelajaran di katalog modul kami.
              </p>
              <button
                type="button"
                onClick={() => navigate('/katalog-modul')}
                className="btn-primary-green"
                style={styles.btnMulaiBelanja}
              >
                Jelajahi Katalog Modul
              </button>
            </div>
          ) : (
            /* Tabel keranjang */
            <div className="cart-table-card" style={styles.cartTableCard}>
              <div className="cart-table-scroll-container">
                <div className="cart-table-inner">
                  {/* Header tabel */}
                  <div className="cart-table-header" style={styles.tableHeaderRow}>
                    <div className="cart-col-checkbox" style={styles.colCheckbox}>
                      <Checkbox
                        size="small"
                        checked={isAllChecked}
                        indeterminate={isSomeChecked}
                        onChange={(e) => handleToggleSelectAll(e.target.checked)}
                        sx={{
                          color: '#23573c',
                          '&.Mui-checked': { color: '#23573c' },
                          '&.MuiCheckbox-indeterminate': { color: '#23573c' },
                          padding: '4px'
                        }}
                      />
                    </div>
                    <div className="cart-col-modul" style={{ ...styles.colModul, ...styles.headerColText }}>
                      Produk Modul ({cartItems.length})
                    </div>
                    <div className="cart-col-price" style={{ ...styles.colPrice, ...styles.headerColText }}>
                      Harga Satuan
                    </div>
                    <div className="cart-col-qty" style={{ ...styles.colQty, ...styles.headerColText }}>
                      Jumlah
                    </div>
                    <div className="cart-col-subtotal" style={{ ...styles.colSubtotal, ...styles.headerColText }}>
                      Total Harga
                    </div>
                    <div className="cart-col-action" style={{ ...styles.colAction, ...styles.headerColText }}>
                      Aksi
                    </div>
                  </div>

                  {/* Daftar item */}
                  <div className="cart-table-body" style={styles.tableBody}>
                    {cartItems.map((item) => {
                      const inactive = isInactiveItem(item);
                      return (
                      <div
                        key={item.id}
                        className="cart-item-row"
                        style={{
                          ...styles.tableItemRow,
                          backgroundColor: inactive ? '#f8fafc' : (item.checked ? '#ffffff' : '#fcfdfd'),
                          opacity: inactive ? 0.72 : 1
                        }}
                      >
                        {/* Checkbox */}
                        <div className="cart-col-checkbox" style={styles.colCheckbox}>
                          <span
                            style={{
                              display: 'inline-flex',
                              cursor: inactive ? 'not-allowed' : 'pointer'
                            }}
                          >
                            <Checkbox
                              size="small"
                              disabled={inactive}
                              checked={!inactive && !!item.checked}
                              onChange={(e) => handleToggleItemCheck(item.id, e.target.checked)}
                              sx={{
                                color: '#23573c',
                                '&.Mui-checked': { color: '#23573c' },
                                padding: '4px',
                                pointerEvents: inactive ? 'none' : 'auto'
                              }}
                            />
                          </span>
                        </div>

                        {/* Info modul */}
                        <div className="cart-col-modul" style={styles.colModul}>
                          {item.cover && !failedCovers[item.id] ? (
                            <img
                              src={item.cover}
                              alt={item.nama}
                              className="cart-item-thumb"
                              style={styles.itemThumb}
                              onError={() =>
                                setFailedCovers((prev) => ({ ...prev, [item.id]: true }))
                              }
                            />
                          ) : (
                            <div className="cart-item-thumb" style={styles.itemThumbFallback}>
                              Belum ada foto
                            </div>
                          )}
                          <div style={styles.itemDetailWrap}>
                            <span style={styles.itemKategori}>{item.kategori}</span>
                            <h4 style={styles.itemTitle}>{item.nama}</h4>
                            {inactive ? (
                              <span style={{ fontSize: '11px', fontWeight: '700', color: '#dc2626', backgroundColor: '#fef2f2', border: '1px solid #fecaca', padding: '2px 7px', borderRadius: '4px', display: 'inline-block', width: 'fit-content', marginTop: '3px' }}>
                                Modul tidak tersedia
                              </span>
                            ) : item.isPo || (item.stok !== undefined && item.stok <= 0) ? (
                              <span style={{ fontSize: '11px', fontWeight: '700', color: '#b45309', backgroundColor: '#fef3c7', border: '1px solid #fde68a', padding: '2px 7px', borderRadius: '4px', display: 'inline-block', width: 'fit-content', marginTop: '3px' }}>
                                Pre-Order (PO)
                              </span>
                            ) : (
                              <span style={styles.itemStokInfo}>Sisa stok: {item.stok}</span>
                            )}
                          </div>
                        </div>

                        {/* Harga satuan */}
                        <div className="cart-col-price" style={styles.colPrice}>
                          <span style={styles.itemUnitPrice}>{formatRupiah(item.hargaJual)}</span>
                        </div>

                        {/* Stepper qty */}
                        <div className="cart-col-qty" style={styles.colQty}>
                          <div style={styles.stepperContainer}>
                            <button
                              type="button"
                              disabled={inactive || !!updatingIds[item.id] || Number(item.qty) <= 1}
                              onClick={() =>
                                handleUpdateCartQty(item.id, (Number(item.qty) || 1) - 1)
                              }
                              className="btn-stepper-qty"
                              style={{
                                ...styles.btnStepper,
                                opacity: (inactive || !!updatingIds[item.id] || Number(item.qty) <= 1) ? 0.35 : 1,
                                cursor: (inactive || !!updatingIds[item.id] || Number(item.qty) <= 1) ? 'not-allowed' : 'pointer'
                              }}
                              aria-label="Kurangi"
                            >
                              -
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              disabled={inactive}
                              value={item.qty}
                              onChange={(e) => {
                                if (inactive) return;
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                handleUpdateCartQty(
                                  item.id,
                                  val === '' ? '' : parseInt(val, 10),
                                  false
                                );
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.currentTarget.blur();
                                }
                              }}
                              onBlur={() => {
                                if (inactive) return;
                                clearQtyDebounce(item.id);
                                const target = !item.qty || Number(item.qty) < 1 ? 1 : Number(item.qty);
                                const clampedTarget = Math.max(1, Math.min(target, getMaxQty(item)));
                                if (Number(serverQtyRef.current[item.id]) === clampedTarget && item.qty === clampedTarget) {
                                  return;
                                }
                                handleUpdateCartQty(item.id, clampedTarget, true);
                              }}
                              style={{
                                ...styles.stepperInput,
                                ...(inactive ? { cursor: 'not-allowed', color: '#94a3b8' } : {})
                              }}
                              aria-label="Jumlah"
                            />
                            <button
                              type="button"
                              disabled={inactive || !!updatingIds[item.id]}
                              onClick={() => {
                                if (inactive) return;
                                const po = isPoItem(item);
                                const maxQty = getMaxQty(item);
                                if (Number(item.qty) >= maxQty) {
                                  showToast(
                                    po
                                      ? `Maksimal pemesanan Pre-Order adalah ${MAX_PO_QTY} per modul.`
                                      : 'Jumlah melebihi sisa stok',
                                    'error'
                                  );
                                  return;
                                }
                                handleUpdateCartQty(item.id, (Number(item.qty) || 0) + 1);
                              }}
                              className="btn-stepper-qty"
                              style={{
                                ...styles.btnStepper,
                                opacity: (inactive || !!updatingIds[item.id] || Number(item.qty) >= getMaxQty(item)) ? 0.35 : 1,
                                cursor: (inactive || !!updatingIds[item.id] || Number(item.qty) >= getMaxQty(item)) ? 'not-allowed' : 'pointer'
                              }}
                              aria-label="Tambah"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Subtotal */}
                        <div className="cart-col-subtotal" style={styles.colSubtotal}>
                          <span style={styles.itemSubtotalPrice}>
                            {formatRupiah(item.hargaJual * (Number(item.qty) || 0))}
                          </span>
                        </div>

                        {/* Aksi */}
                        <div className="cart-col-action" style={styles.colAction}>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromCart(item.id)}
                            className="btn-action-delete"
                            style={styles.btnRowDelete}
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer bar */}
              <div className="cart-sticky-footer" style={styles.stickyFooterBar}>
                <div className="cart-footer-left" style={styles.footerLeft}>
                  {checkedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRemoveSelected}
                      className="btn-delete-selected"
                      style={styles.btnDeleteSelected}
                    >
                      Hapus yang dipilih ({checkedItems.length})
                    </button>
                  )}
                </div>

                <div className="cart-footer-right" style={styles.footerRight}>
                  <div className="cart-total-summary-wrap" style={styles.totalSummaryWrap}>
                    <span className="cart-total-summary-label" style={styles.totalSummaryLabel}>Total</span>
                    <span className="cart-total-summary-price" style={styles.totalSummaryPrice}>
                      {formatRupiah(checkedTotalHarga)}
                    </span>
                  </div>

                  <button
                    id="btn-checkout-page"
                    type="button"
                    disabled={isMutating}
                    onClick={handleProceedToCheckout}
                    className="btn-checkout"
                    style={{
                      ...styles.btnCheckout,
                      opacity: isMutating ? 0.6 : 1,
                      cursor: isMutating ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <span>Checkout ({checkedCount})</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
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
    width: '100%',
    overflowX: 'clip',
    backgroundColor: '#f8faf9'
  },
  contentBody: {
    padding: '24px 32px 40px',
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
    minWidth: 0,
    width: '100%',
    boxSizing: 'border-box'
  },
  topBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '12px'
  },
  btnKembaliKatalog: {
    display: 'flex',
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
    transition: 'all 0.15s ease'
  },
  cartTableCard: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
    overflow: 'clip',
    minWidth: 0,
    width: '100%',
    boxSizing: 'border-box'
  },
  tableHeaderRow: {
    display: 'flex',
    alignItems: 'center',
    padding: '16px 20px',
    backgroundColor: '#ebf2ed',
    borderBottom: '1px solid #dce4de'
  },
  colCheckbox: {
    width: '56px',
    minWidth: '56px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  colModul: {
    flex: 2,
    minWidth: '220px',
    display: 'flex',
    alignItems: 'center',
    gap: '14px'
  },
  colPrice: {
    flex: 1,
    minWidth: '120px',
    textAlign: 'center'
  },
  colQty: {
    flex: 1,
    minWidth: '130px',
    display: 'flex',
    justifyContent: 'center'
  },
  colSubtotal: {
    flex: 1,
    minWidth: '120px',
    textAlign: 'center'
  },
  colAction: {
    width: '80px',
    textAlign: 'center',
    flexShrink: 0
  },
  headerColText: {
    fontSize: '12px',
    fontWeight: '700',
    color: '#1d4632',
    letterSpacing: '0.5px',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap'
  },
  selectAllLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    cursor: 'pointer',
    userSelect: 'none'
  },
  selectAllText: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#162a20'
  },
  tableBody: {
    display: 'flex',
    flexDirection: 'column'
  },
  tableItemRow: {
    display: 'flex',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid #f1f5f9',
    transition: 'background-color 0.15s ease'
  },
  itemThumb: {
    width: '52px',
    height: '72px',
    borderRadius: '6px',
    objectFit: 'cover',
    boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
    flexShrink: 0
  },
  itemThumbFallback: {
    width: '52px',
    height: '72px',
    borderRadius: '6px',
    backgroundColor: '#f1f5f9',
    border: '1px solid #e2e8f0',
    color: '#64748b',
    fontSize: '9.5px',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: '4px',
    boxSizing: 'border-box',
    flexShrink: 0
  },
  itemDetailWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    minWidth: 0
  },
  itemKategori: {
    display: 'inline-block',
    alignSelf: 'flex-start',
    fontSize: '10.5px',
    fontWeight: '700',
    color: '#23573c',
    backgroundColor: '#eaf7ef',
    padding: '1px 6px',
    borderRadius: '4px'
  },
  itemTitle: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#0f172a',
    margin: 0
  },
  itemStokInfo: {
    fontSize: '11.5px',
    color: '#64748b'
  },
  itemUnitPrice: {
    fontSize: '14.5px',
    color: '#0f172a',
    fontWeight: '700'
  },
  stepperContainer: {
    display: 'flex',
    alignItems: 'center',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    overflow: 'hidden',
    backgroundColor: '#f8fafc'
  },
  btnStepper: {
    width: '28px',
    height: '28px',
    backgroundColor: '#ffffff',
    border: 'none',
    color: '#0f172a',
    fontSize: '15px',
    fontWeight: '700',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background-color 0.15s ease'
  },
  stepperInput: {
    width: '40px',
    height: '28px',
    border: 'none',
    borderLeft: '1px solid #cbd5e1',
    borderRight: '1px solid #cbd5e1',
    textAlign: 'center',
    fontSize: '13px',
    fontWeight: '700',
    color: '#0f172a',
    backgroundColor: '#ffffff',
    outline: 'none',
    fontFamily: 'inherit'
  },
  itemSubtotalPrice: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#0f172a'
  },
  btnRowDelete: {
    backgroundColor: '#fef2f2',
    color: '#ef4444',
    border: 'none',
    padding: '7px',
    borderRadius: '6px',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.15s ease'
  },
  stickyFooterBar: {
    padding: '16px 24px',
    backgroundColor: '#ffffff',
    borderTop: '2px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '16px',
    boxShadow: '0 -4px 16px rgba(0,0,0,0.03)'
  },
  footerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px'
  },
  btnDeleteSelected: {
    border: 'none',
    backgroundColor: 'transparent',
    color: '#dc2626',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    padding: '4px'
  },
  footerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '24px',
    marginLeft: 'auto'
  },
  totalSummaryWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  totalSummaryLabel: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#0f172a'
  },
  totalSummaryPrice: {
    fontSize: '14.5px',
    fontWeight: '700',
    color: '#0f172a'
  },
  btnCheckout: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '12px 28px',
    borderRadius: '10px',
    border: 'none',
    backgroundColor: '#23573c',
    color: '#ffffff',
    fontSize: '14.5px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 14px rgba(35, 87, 60, 0.28)',
    transition: 'all 0.15s ease'
  },
  emptyCartBox: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    padding: '70px 20px',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '14px'
  },
  emptyCartIconWrap: {
    width: '90px',
    height: '90px',
    borderRadius: '50%',
    backgroundColor: '#f1f5f9',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '6px'
  },
  emptyCartTitle: {
    fontSize: '19px',
    fontWeight: '700',
    color: '#0f172a',
    margin: 0
  },
  emptyCartDesc: {
    fontSize: '13.5px',
    color: '#64748b',
    margin: 0,
    maxWidth: '380px'
  },
  btnMulaiBelanja: {
    marginTop: '10px',
    padding: '11px 26px',
    borderRadius: '10px',
    backgroundColor: '#23573c',
    color: '#ffffff',
    border: 'none',
    fontSize: '14px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(35, 87, 60, 0.22)'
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
