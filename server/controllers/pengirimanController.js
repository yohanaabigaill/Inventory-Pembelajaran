import fs from 'fs';
import pool from '../config/database.js';
import {
  ensurePesananSchema,
  expireOverdueOrders,
  buildOrderWhereByParam,
  formatOrderRows,
} from './pesananController.js';
import { computeModulStatus } from './modulController.js';
import { getShippingLockStatus } from './stokOpnameController.js';

const ALLOWED_SHIPPING_STATUSES = new Set(['Perlu Dikirim', 'Dikirim', 'Selesai']);
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isValidIsoCalendarDate = (value) => {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};

// Hapus file upload sementara jika proses gagal atau dibatalkan
const removeUploadedFile = (file) => {
  if (!file?.path) return;
  try {
    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  } catch {
  }
};

// Ubah nilai tanggal menjadi format YYYY-MM-DD
const formatLocalIsoDate = (value) => {
  if (!value) return '';
  if (typeof value === 'string' && ISO_DATE_REGEX.test(value.trim())) {
    return value.trim();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// Cek pesanan memenuhi masuk ke menu pengiriman
const isOrderEligibleForShipping = (row) => {
  if (!row) return false;
  if (['Dibatalkan', 'Ditolak', 'Kedaluwarsa', 'Belum Bayar'].includes(row.status_pembayaran)) {
    return false;
  }
  if (row.status_pembayaran === 'Disetujui') return true;
  return (
    row.metode_pengiriman === 'Titip ke Ustazah' &&
    row.metode_pembayaran === 'Tunai' &&
    row.status_pembayaran === 'Menunggu Verifikasi' &&
    row.status_pengiriman !== null
  );
};

// Format data pesanan untuk halaman Pengiriman
const formatAdminPengirimanOrder = (order, rawTanggalKirim = null) => {
  const tanggalKirimIso = formatLocalIsoDate(rawTanggalKirim);
  const statusPengiriman = order.statusPengiriman || 'Perlu Dikirim';

  return {
    db_id: order.db_id,
    id: order.id,
    idPesanan: order.nomor_pesanan,
    nomor_pesanan: order.nomor_pesanan,
    nomor_invoice: order.nomor_invoice,
    nomor_kwitansi: order.nomor_kwitansi,
    namaPembeli: order.namaPenerima,
    namaPenerima: order.namaPenerima,
    noHp: order.noHp,
    alamat: order.alamat,
    metode: order.metodePengiriman,
    metodePengiriman: order.metodePengiriman,
    ustazahNama: order.ustazahNama || '',
    lokasiAmbil: order.metodePengiriman === 'Ambil di RSQ Pusat' ? 'Kantor RSQ Pusat' : '',
    ongkirFlat: order.ongkir,
    ongkir: order.ongkir,
    totalHarga: order.totalHarga,
    tanggalKirim: tanggalKirimIso,
    tanggal_kirim: tanggalKirimIso || null,
    tanggalSampai: order.tanggalSampai || '',
    created_at: order.created_at,
    status: statusPengiriman,
    statusPengiriman,
    status_pengiriman: statusPengiriman,
    statusPembayaran: order.statusPembayaran,
    status_pembayaran: order.statusPembayaran,
    metodeBayar: order.metodeBayar,
    metode_pembayaran: order.metodeBayar,
    itemModul: (order.items || []).map((it) => {
      const qty = Number(it.qty ?? 0);
      const stokFisik = Number(it.stokFisik ?? 0);
      const isKurangStok = statusPengiriman === 'Perlu Dikirim' && stokFisik < qty;
      const kekuranganStok = isKurangStok ? Math.max(0, qty - stokFisik) : 0;
      return {
        id: it.modul_id,
        modul_id: it.modul_id,
        nama: it.nama,
        qty,
        harga: it.hargaJual,
        subtotal: it.subtotal,
        isPo: it.isPo,
        is_po: it.isPo,
        stokFisik,
        is_kurang_stok: isKurangStok,
        kekurangan_stok: kekuranganStok,
      };
    }),
    has_kurang_stok:
      statusPengiriman === 'Perlu Dikirim' &&
      (order.items || []).some((it) => Number(it.stokFisik ?? 0) < Number(it.qty ?? 0)),
    total_kekurangan_stok:
      statusPengiriman === 'Perlu Dikirim'
        ? (order.items || []).reduce(
            (sum, it) => sum + Math.max(0, Number(it.qty ?? 0) - Number(it.stokFisik ?? 0)),
            0
          )
        : 0,
    buktiSampai: order.buktiSampai,
  };
};

// Ambil dan format satu data pesanan
const loadSingleShippingOrder = async (executor, orderParam) => {
  const { clause, value } = buildOrderWhereByParam(orderParam);
  const [rows] = await executor.query(
    `SELECT p.* FROM pesanan p WHERE ${clause} LIMIT 1`,
    [value]
  );
  if (rows.length === 0) return null;
  const rawRow = rows[0];
  if (!isOrderEligibleForShipping(rawRow)) return null;
  const formatted = await formatOrderRows(executor, rows);
  return formatted[0] ? formatAdminPengirimanOrder(formatted[0], rawRow.tanggal_kirim) : null;
};

// Ambil daftar pesanan
export const getDaftarPengiriman = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const search = String(req.query.search ?? '').trim().toLowerCase();
    const statusFilter = String(req.query.status ?? '').trim().toLowerCase();
    const metodeFilter = String(req.query.metode ?? '').trim().toLowerCase();

    const [rows] = await pool.query(
      `SELECT p.*
       FROM pesanan p
       WHERE (
         p.status_pembayaran = 'Disetujui'
         OR (
           p.metode_pengiriman = 'Titip ke Ustazah'
           AND p.metode_pembayaran = 'Tunai'
           AND p.status_pembayaran = 'Menunggu Verifikasi'
           AND p.status_pengiriman IS NOT NULL
         )
       )
         AND p.status_pembayaran NOT IN ('Dibatalkan', 'Ditolak', 'Kedaluwarsa', 'Belum Bayar')
       ORDER BY p.created_at DESC, p.id DESC`
    );

    const rawDateById = new Map(rows.map((r) => [r.id, r.tanggal_kirim]));
    const formatted = await formatOrderRows(pool, rows);
    let orders = formatted.map((order) =>
      formatAdminPengirimanOrder(order, rawDateById.get(order.db_id))
    );

    if (search) {
      orders = orders.filter(
        (o) =>
          (o.namaPembeli || '').toLowerCase().includes(search) ||
          (o.idPesanan || '').toLowerCase().includes(search)
      );
    }

    if (statusFilter && statusFilter !== 'semua status') {
      orders = orders.filter((o) => (o.status || '').toLowerCase() === statusFilter);
    }

    if (metodeFilter && metodeFilter !== 'semua metode') {
      orders = orders.filter((o) => (o.metode || '').toLowerCase() === metodeFilter);
    }

    return res.json({
      status: 'success',
      data: orders,
    });
  } catch (error) {
    console.error('Get daftar pengiriman error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memuat data pengiriman.',
    });
  }
};

// Ambil detail satu pesanan pengiriman
export const getDetailPengiriman = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const order = await loadSingleShippingOrder(pool, req.params.id);
    if (!order) {
      return res.status(404).json({
        status: 'error',
        message: 'Data pengiriman tidak ditemukan.',
      });
    }

    return res.json({
      status: 'success',
      data: order,
    });
  } catch (error) {
    console.error('Get detail pengiriman error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memuat detail pengiriman.',
    });
  }
};

// Ubah status pengiriman & potong stok fisik + reserved saat dikirim/diambil
export const updateStatusPengiriman = async (req, res) => {
  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const rawNextStatus = String(req.body.status_pengiriman ?? req.body.status ?? '').trim();
    if (!ALLOWED_SHIPPING_STATUSES.has(rawNextStatus)) {
      removeUploadedFile(req.file);
      return res.status(400).json({
        status: 'error',
        message: 'Status pengiriman tidak valid. Gunakan Perlu Dikirim, Dikirim, atau Selesai.',
      });
    }

    const hasTanggalField =
      Object.prototype.hasOwnProperty.call(req.body, 'tanggal_kirim') ||
      Object.prototype.hasOwnProperty.call(req.body, 'tanggalKirim');
    const rawTanggalKirim = req.body.tanggal_kirim ?? req.body.tanggalKirim;
    const requestedTanggalKirim =
      rawTanggalKirim !== undefined && rawTanggalKirim !== null
        ? String(rawTanggalKirim).trim()
        : null;

    if (requestedTanggalKirim && !isValidIsoCalendarDate(requestedTanggalKirim)) {
      removeUploadedFile(req.file);
      return res.status(400).json({
        status: 'error',
        message: 'Tanggal pengiriman tidak valid. Gunakan format kalender YYYY-MM-DD.',
      });
    }

    const { clause, value } = buildOrderWhereByParam(req.params.id);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Kunci baris pesanan selama transaksi
    const [rows] = await connection.query(
      `SELECT p.* FROM pesanan p WHERE ${clause} LIMIT 1 FOR UPDATE`,
      [value]
    );

    if (rows.length === 0) {
      await connection.rollback();
      removeUploadedFile(req.file);
      return res.status(404).json({
        status: 'error',
        message: 'Pesanan tidak ditemukan.',
      });
    }

    const pesanan = rows[0];
    if (!isOrderEligibleForShipping(pesanan)) {
      await connection.rollback();
      removeUploadedFile(req.file);
      return res.status(400).json({
        status: 'error',
        message: 'Pesanan belum memenuhi syarat untuk diproses di pengiriman.',
      });
    }

    const currentStatus = pesanan.status_pengiriman || 'Perlu Dikirim';
    if (currentStatus === 'Selesai') {
      await connection.rollback();
      removeUploadedFile(req.file);
      return res.status(400).json({
        status: 'error',
        message: 'Status pengiriman sudah Selesai dan tidak dapat diubah lagi.',
      });
    }

    // Validasi alur transisi status sesuai metode pengiriman
    if (rawNextStatus !== currentStatus) {
      if (pesanan.metode_pengiriman === 'Ambil di RSQ Pusat') {
        if (!(currentStatus === 'Perlu Dikirim' && rawNextStatus === 'Selesai')) {
          await connection.rollback();
          removeUploadedFile(req.file);
          return res.status(400).json({
            status: 'error',
            message: 'Untuk metode Ambil di RSQ Pusat, status hanya dapat diubah dari Perlu Dikirim langsung ke Selesai.',
          });
        }
      } else {
        const validStep =
          (currentStatus === 'Perlu Dikirim' && rawNextStatus === 'Dikirim') ||
          (currentStatus === 'Dikirim' && rawNextStatus === 'Selesai');
        if (!validStep) {
          await connection.rollback();
          removeUploadedFile(req.file);
          return res.status(400).json({
            status: 'error',
            message: `Transisi status dari ${currentStatus} ke ${rawNextStatus} tidak valid untuk metode ${pesanan.metode_pengiriman}.`,
          });
        }
      }
    }

    const isShippingNow =
      currentStatus === 'Perlu Dikirim' &&
      (rawNextStatus === 'Dikirim' || rawNextStatus === 'Selesai');

    if (isShippingNow) {
      // Tahan pengiriman jika ada stok opname yang belum disetujui Super Admin
      const lockStatus = await getShippingLockStatus(connection);
      if (lockStatus.locked) {
        await connection.rollback();
        removeUploadedFile(req.file);
        return res.status(409).json({
          status: 'error',
          message: lockStatus.message,
        });
      }

      const [detailRows] = await connection.query(
        `SELECT dp.modul_id, dp.jumlah, dp.is_po, m.judul_modul
         FROM detail_pesanan dp
         INNER JOIN modul m ON dp.modul_id = m.id
         WHERE dp.pesanan_id = ?`,
        [pesanan.id]
      );

      if (detailRows.length > 0) {
        const qtyByModul = new Map();
        for (const item of detailRows) {
          const prev = qtyByModul.get(item.modul_id) || {
            judul: item.judul_modul,
            totalQty: 0,
            hasPo: false,
          };
          const qty = Number(item.jumlah || 0);
          prev.totalQty += qty;
          if (Number(item.is_po) === 1) {
            prev.hasPo = true;
          }
          qtyByModul.set(item.modul_id, prev);
        }

        const modulIds = Array.from(qtyByModul.keys());
        // Kunci baris modul lalu cek stok fisik (Ready Stock maupun PO) dan potong stok saat dikirim
        const [modulRows] = await connection.query(
          'SELECT id, judul_modul, stok_fisik, stok_reserved FROM modul WHERE id IN (?) ORDER BY id ASC FOR UPDATE',
          [modulIds]
        );
        const modulMap = new Map(modulRows.map((m) => [m.id, m]));

        for (const [modulId, reqInfo] of qtyByModul.entries()) {
          const modul = modulMap.get(modulId);
          if (!modul) continue;

          const stokFisik = Number(modul.stok_fisik ?? 0);
          if (stokFisik < reqInfo.totalQty) {
            await connection.rollback();
            removeUploadedFile(req.file);
            return res.status(409).json({
              status: 'error',
              message: reqInfo.hasPo
                ? `Tidak dapat mengirim pesanan PO: stok fisik modul "${modul.judul_modul}" saat ini ${stokFisik}, sedangkan pesanan membutuhkan ${reqInfo.totalQty}. Silakan input Modul Masuk terlebih dahulu.`
                : `Tidak dapat mengirim: stok fisik modul "${modul.judul_modul}" saat ini ${stokFisik}, sedangkan pesanan membutuhkan ${reqInfo.totalQty}.`,
            });
          }

          // Potong stok fisik dan stok reserved, lalu perbarui status modul
          const nextFisik = Math.max(0, stokFisik - reqInfo.totalQty);
          const nextReserved = Math.max(0, Number(modul.stok_reserved ?? 0) - reqInfo.totalQty);
          const nextModulStatus = computeModulStatus(nextFisik, nextReserved);

          await connection.query(
            'UPDATE modul SET stok_fisik = ?, stok_reserved = ?, status = ? WHERE id = ?',
            [nextFisik, nextReserved, nextModulStatus, modulId]
          );
        }
      }
    }

    // Cek admin dapat mengunggah foto bukti sampai untuk metode & status ini
    const isAdminAllowedProofMethod =
      pesanan.metode_pengiriman === 'Ambil di RSQ Pusat' ||
      pesanan.metode_pengiriman === 'Titip ke Ustazah';

    if (req.file && (rawNextStatus !== 'Selesai' || !isAdminAllowedProofMethod)) {
      await connection.rollback();
      removeUploadedFile(req.file);
      return res.status(400).json({
        status: 'error',
        message:
          'Upload foto bukti sampai oleh Admin hanya diperbolehkan untuk metode Ambil di RSQ Pusat atau Titip ke Ustazah saat status diubah menjadi Selesai.',
      });
    }

    const isShippedStatus = rawNextStatus === 'Dikirim' || rawNextStatus === 'Selesai';
    if (hasTanggalField && !requestedTanggalKirim && isShippedStatus) {
      await connection.rollback();
      removeUploadedFile(req.file);
      return res.status(400).json({
        status: 'error',
        message: 'Tanggal pengiriman tidak boleh dikosongkan untuk status Dikirim atau Selesai.',
      });
    }

    const existingTanggalKirim = formatLocalIsoDate(pesanan.tanggal_kirim);
    const nextTanggalKirim = hasTanggalField
      ? (requestedTanggalKirim || (isShippedStatus ? (existingTanggalKirim || formatLocalIsoDate(new Date())) : null))
      : (existingTanggalKirim || (isShippedStatus ? formatLocalIsoDate(new Date()) : null));

    const nextBuktiSampai = req.file
      ? `/uploads/bukti-sampai/${req.file.filename}`
      : pesanan.bukti_sampai;

    // Untuk pesanan COD (Titip ke Ustazah + Tunai), status_pembayaran & nomor_kuitansi tidak diubah
    await connection.query(
      `UPDATE pesanan
       SET status_pengiriman = ?,
           tanggal_kirim = ?,
           tanggal_sampai = CASE WHEN ? = 'Selesai' THEN COALESCE(tanggal_sampai, NOW()) ELSE tanggal_sampai END,
           bukti_sampai = ?
       WHERE id = ?`,
      [rawNextStatus, nextTanggalKirim || null, rawNextStatus, nextBuktiSampai || null, pesanan.id]
    );

    await connection.commit();

    const updated = await loadSingleShippingOrder(pool, pesanan.id);
    return res.json({
      status: 'success',
      message: 'Status pengiriman berhasil diperbarui!',
      data: updated,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    removeUploadedFile(req.file);
    console.error('Update status pengiriman error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memperbarui status pengiriman.',
    });
  } finally {
    if (connection) connection.release();
  }
};
