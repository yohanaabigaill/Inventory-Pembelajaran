import pool from '../config/database.js';
import {
  ensurePesananSchema,
  expireOverdueOrders,
  buildOrderWhereByParam,
  formatOrderRows,
  releaseOrderStockReservation,
} from './pesananController.js';

const ALLOWED_REJECTION_TYPES = new Set(['bukti_tidak_valid', 'nominal_kurang']);

const formatLocalIsoDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatAdminPaymentOrder = (order) => {
  const isRejected = order.statusPembayaran === 'Ditolak';
  return {
    db_id: order.db_id,
    id: order.id,
    nomor_pesanan: order.nomor_pesanan,
    nomor_invoice: order.nomor_invoice,
    nomor_kwitansi: order.nomor_kwitansi,
    tanggal: formatLocalIsoDate(order.created_at),
    tanggalWaktu: order.tanggal,
    created_at: order.created_at,
    namaPembeli: order.namaPenerima,
    namaPenerima: order.namaPenerima,
    noHp: order.noHp,
    alamat: order.alamat,
    metodePengiriman: order.metodePengiriman,
    ustazahNama: order.ustazahNama || '',
    ongkirFlat: order.ongkir,
    ongkir: order.ongkir,
    itemModul: (order.items || []).map((it) => ({
      id: it.modul_id,
      modul_id: it.modul_id,
      nama: it.nama,
      qty: it.qty,
      harga: it.hargaJual,
      subtotal: it.subtotal,
      isPo: it.isPo,
    })),
    totalBayar: order.totalHarga,
    totalHarga: order.totalHarga,
    metodeBayar: order.metodeBayar,
    status: order.statusPembayaran,
    statusPembayaran: order.statusPembayaran,
    statusPengiriman: order.statusPengiriman,
    jenisPenolakan: isRejected ? order.jenisPenolakan : null,
    alasanPenolakan: isRejected ? order.alasanPenolakan : '',
    batasPembayaran: order.batasPembayaran,
    tanggalPembayaran: order.tanggalPembayaran || '',
    tanggalVerifikasi: order.tanggalVerifikasi || '',
    tanggalSampai: order.tanggalSampai || '',
    buktiTf: order.buktiTf,
    buktiTfList: order.buktiTfList || [],
    has_kurang_stok: Boolean(order.has_kurang_stok),
    total_kekurangan_stok: Number(order.total_kekurangan_stok || 0),
  };
};

const loadSingleOrderAdmin = async (executor, orderParam) => {
  const { clause, value } = buildOrderWhereByParam(orderParam);
  const [rows] = await executor.query(
    `SELECT p.* FROM pesanan p WHERE ${clause} LIMIT 1`,
    [value]
  );
  if (rows.length === 0) return null;
  const formatted = await formatOrderRows(executor, rows);
  return formatted[0] ? formatAdminPaymentOrder(formatted[0]) : null;
};

// Ambil seluruh daftar transaksi untuk halaman Verifikasi Pembayaran Admin/Super Admin
export const getDaftarVerifikasiPembayaran = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const search = String(req.query.search ?? '').trim().toLowerCase();
    const statusFilter = String(req.query.status ?? '').trim().toLowerCase();
    const metodeFilter = String(req.query.metode ?? '').trim().toLowerCase();
    const startDate = String(req.query.startDate ?? '').trim();
    const endDate = String(req.query.endDate ?? '').trim();

    const [rows] = await pool.query(
      `SELECT p.*
       FROM pesanan p
       WHERE p.status_pembayaran NOT IN ('Dibatalkan', 'Kedaluwarsa')
       ORDER BY p.created_at DESC, p.id DESC`
    );

    const formatted = await formatOrderRows(pool, rows);
    let orders = formatted.map(formatAdminPaymentOrder);

    if (search) {
      orders = orders.filter(
        (o) =>
          (o.namaPembeli || '').toLowerCase().includes(search) ||
          (o.id || '').toLowerCase().includes(search)
      );
    }

    if (statusFilter && statusFilter !== 'semua status') {
      orders = orders.filter(
        (o) => (o.status || '').toLowerCase() === statusFilter
      );
    }

    if (metodeFilter && metodeFilter !== 'semua metode') {
      orders = orders.filter(
        (o) => (o.metodeBayar || '').toLowerCase() === metodeFilter
      );
    }

    if (startDate) {
      orders = orders.filter((o) => o.tanggal && o.tanggal >= startDate);
    }

    if (endDate) {
      orders = orders.filter((o) => o.tanggal && o.tanggal <= endDate);
    }

    return res.json({
      status: 'success',
      data: orders,
    });
  } catch (error) {
    console.error('Get daftar verifikasi pembayaran error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memuat data verifikasi pembayaran.',
    });
  }
};

// Ambil detail satu transaksi pembayaran untuk Admin/Super Admin
export const getDetailVerifikasiPembayaran = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const order = await loadSingleOrderAdmin(pool, req.params.id);
    if (!order) {
      return res.status(404).json({
        status: 'error',
        message: 'Pesanan tidak ditemukan.',
      });
    }

    return res.json({
      status: 'success',
      data: order,
    });
  } catch (error) {
    console.error('Get detail verifikasi pembayaran error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memuat detail verifikasi pembayaran.',
    });
  }
};

// Setujui pembayaran santri (Transfer Bank maupun Tunai)
export const setujuiPembayaran = async (req, res) => {
  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const { clause, value } = buildOrderWhereByParam(req.params.id);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT p.* FROM pesanan p WHERE ${clause} LIMIT 1 FOR UPDATE`,
      [value]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: 'Pesanan tidak ditemukan.',
      });
    }

    const pesanan = rows[0];
    if (pesanan.status_pembayaran !== 'Menunggu Verifikasi') {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: `Pembayaran dengan status ${pesanan.status_pembayaran} tidak dapat disetujui.`,
      });
    }

    if (pesanan.metode_pembayaran === 'Transfer Bank') {
      const [proofRows] = await connection.query(
        'SELECT id FROM riwayat_bukti_pembayaran WHERE pesanan_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
        [pesanan.id]
      );
      if (proofRows.length === 0) {
        await connection.rollback();
        return res.status(400).json({
          status: 'error',
          message: 'Bukti transfer belum diunggah oleh santri.',
        });
      }

      await connection.query(
        `UPDATE riwayat_bukti_pembayaran
         SET status = 'Disetujui',
             jenis_penolakan = NULL,
             catatan = NULL
         WHERE id = ?`,
        [proofRows[0].id]
      );
    }

    const suffix = String(pesanan.nomor_pesanan || '').replace(/^ORD-/, '');
    const nomorKwitansi = pesanan.nomor_kwitansi || `KWT/${suffix}`;

    await connection.query(
      `UPDATE pesanan
       SET status_pembayaran = 'Disetujui',
           status_pengiriman = COALESCE(status_pengiriman, 'Perlu Dikirim'),
           alasan_penolakan = NULL,
           batas_pembayaran = NULL,
           tanggal_verifikasi = NOW(),
           tanggal_pembayaran = COALESCE(tanggal_pembayaran, NOW()),
           nomor_kwitansi = ?
       WHERE id = ?`,
      [nomorKwitansi, pesanan.id]
    );

    await connection.commit();

    const updatedOrder = await loadSingleOrderAdmin(pool, pesanan.id);
    return res.json({
      status: 'success',
      message: 'Pembayaran berhasil disetujui!',
      data: updatedOrder,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    console.error('Setujui pembayaran error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menyetujui pembayaran.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Tolak pembayaran santri dengan jenis penolakan dan alasan penolakan
export const tolakPembayaran = async (req, res) => {
  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const jenisPenolakanRaw = String(req.body?.jenis_penolakan ?? req.body?.jenisPenolakan ?? '').trim();
    const alasanPenolakan = String(req.body?.alasan_penolakan ?? req.body?.alasanPenolakan ?? '').trim();

    if (!alasanPenolakan) {
      return res.status(400).json({
        status: 'error',
        field: 'alasan',
        message: 'Alasan penolakan harus diisi',
      });
    }

    const { clause, value } = buildOrderWhereByParam(req.params.id);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT p.* FROM pesanan p WHERE ${clause} LIMIT 1 FOR UPDATE`,
      [value]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: 'Pesanan tidak ditemukan.',
      });
    }

    const pesanan = rows[0];
    if (pesanan.status_pembayaran !== 'Menunggu Verifikasi') {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: `Pembayaran dengan status ${pesanan.status_pembayaran} tidak dapat ditolak.`,
      });
    }

    if (['Dikirim', 'Selesai'].includes(pesanan.status_pengiriman)) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Pembayaran tidak dapat ditolak karena modul sudah dikirim atau diterima santri.',
      });
    }

    let batasSqlExpr = 'NULL';

    if (pesanan.metode_pembayaran === 'Transfer Bank') {
      if (!ALLOWED_REJECTION_TYPES.has(jenisPenolakanRaw)) {
        await connection.rollback();
        return res.status(400).json({
          status: 'error',
          field: 'jenisPenolakan',
          message: 'Jenis penolakan tidak valid.',
        });
      }

      const [proofRows] = await connection.query(
        'SELECT id FROM riwayat_bukti_pembayaran WHERE pesanan_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE',
        [pesanan.id]
      );
      if (proofRows.length === 0) {
        await connection.rollback();
        return res.status(400).json({
          status: 'error',
          message: 'Bukti transfer belum tersedia untuk ditolak.',
        });
      }

      const latestProofId = proofRows[0].id;
      await connection.query(
        `UPDATE riwayat_bukti_pembayaran
         SET status = 'Ditolak',
             jenis_penolakan = ?,
             catatan = ?
         WHERE id = ?`,
        [jenisPenolakanRaw, alasanPenolakan, latestProofId]
      );

      if (jenisPenolakanRaw === 'bukti_tidak_valid') {
        const [priorPartialRows] = await connection.query(
          `SELECT 1
           FROM riwayat_bukti_pembayaran
           WHERE pesanan_id = ? AND status = 'Ditolak' AND jenis_penolakan = 'nominal_kurang'
           LIMIT 1`,
          [pesanan.id]
        );
        if (priorPartialRows.length === 0) {
          batasSqlExpr = 'DATE_ADD(NOW(), INTERVAL 24 HOUR)';
        }
      }
    }

    await connection.query(
      `UPDATE pesanan
       SET status_pembayaran = 'Ditolak',
           status_pengiriman = NULL,
           alasan_penolakan = ?,
           batas_pembayaran = ${batasSqlExpr}
       WHERE id = ?`,
      [alasanPenolakan, pesanan.id]
    );

    // Pembayaran Tunai yang ditolak langsung melepas stok_reserved karena tidak ada alur unggah ulang bukti
    if (pesanan.metode_pembayaran !== 'Transfer Bank') {
      await releaseOrderStockReservation(connection, pesanan.id);
    }

    await connection.commit();

    const updatedOrder = await loadSingleOrderAdmin(pool, pesanan.id);
    return res.json({
      status: 'success',
      message: 'Pembayaran telah ditolak',
      data: updatedOrder,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    console.error('Tolak pembayaran error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menolak pembayaran.',
    });
  } finally {
    if (connection) connection.release();
  }
};
