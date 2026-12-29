import pool from '../config/database.js';
import { computeModulStatus } from './modulController.js';
import { removeLocalUploadFile } from '../middlewares/uploadMiddleware.js';

const MAX_PO_QTY = 100;
const ONGKIR_KURIR = 10000;
const KANTOR_PUSAT_RSQ_ALAMAT =
  'Kantor Pusat RSQ - Tiban Bukit Asri B no.20 RT 1 RW X, Kel. Tiban Baru, Kec. Sekupang, 29424';

const ALLOWED_SHIPPING_METHODS = new Set([
  'Via Kurir',
  'Ambil di RSQ Pusat',
  'Titip ke Ustazah',
]);
const ALLOWED_PAYMENT_METHODS = new Set(['Transfer Bank', 'Tunai']);

let schemaReadyPromise = null;

// Pastikan kolom tambahan & tabel riwayat_bukti_pembayaran tersedia pada database
export const ensurePesananSchema = () => {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS riwayat_bukti_pembayaran (
          id INT AUTO_INCREMENT PRIMARY KEY,
          pesanan_id INT NOT NULL,
          file_path VARCHAR(255) NOT NULL,
          status ENUM('Menunggu Verifikasi', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Menunggu Verifikasi',
          jenis_penolakan ENUM('bukti_tidak_valid', 'nominal_kurang') DEFAULT NULL,
          catatan TEXT DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (pesanan_id) REFERENCES pesanan(id) ON DELETE CASCADE
        )
      `);

      const [proofColRows] = await pool.query(
        `SELECT COLUMN_NAME
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'riwayat_bukti_pembayaran'`
      );
      const existingProofCols = new Set(proofColRows.map((c) => c.COLUMN_NAME));
      if (!existingProofCols.has('jenis_penolakan')) {
        await pool.query(
          "ALTER TABLE riwayat_bukti_pembayaran ADD COLUMN jenis_penolakan ENUM('bukti_tidak_valid', 'nominal_kurang') DEFAULT NULL AFTER status"
        );
      }

      const [colRows] = await pool.query(
        `SELECT COLUMN_NAME
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pesanan'`
      );
      const existingCols = new Set(colRows.map((c) => c.COLUMN_NAME));
      const alterClauses = [];

      if (existingCols.has('jenis_penolakan')) {
        alterClauses.push('DROP COLUMN jenis_penolakan');
      }
      if (!existingCols.has('tanggal_pembayaran')) {
        alterClauses.push(
          'ADD COLUMN tanggal_pembayaran DATETIME DEFAULT NULL AFTER tanggal_kirim'
        );
      }
      if (!existingCols.has('tanggal_verifikasi')) {
        alterClauses.push(
          'ADD COLUMN tanggal_verifikasi DATETIME DEFAULT NULL AFTER tanggal_pembayaran'
        );
      }
      if (!existingCols.has('tanggal_sampai')) {
        alterClauses.push(
          'ADD COLUMN tanggal_sampai DATETIME DEFAULT NULL AFTER tanggal_verifikasi'
        );
      }
      if (existingCols.has('tanggal_pesanan')) {
        alterClauses.push('DROP COLUMN tanggal_pesanan');
      }
      if (existingCols.has('bukti_pembayaran')) {
        await pool.query(
          `INSERT INTO riwayat_bukti_pembayaran (pesanan_id, file_path, status, catatan, created_at)
           SELECT p.id, p.bukti_pembayaran,
                  CASE
                    WHEN p.status_pembayaran = 'Ditolak' THEN 'Ditolak'
                    WHEN p.status_pembayaran = 'Disetujui' THEN 'Disetujui'
                    ELSE 'Menunggu Verifikasi'
                  END,
                  CASE WHEN p.status_pembayaran = 'Ditolak' THEN p.alasan_penolakan ELSE NULL END,
                  COALESCE(p.tanggal_pembayaran, p.created_at)
           FROM pesanan p
           LEFT JOIN riwayat_bukti_pembayaran r ON r.pesanan_id = p.id
           WHERE p.bukti_pembayaran IS NOT NULL AND r.id IS NULL`
        );
        alterClauses.push('DROP COLUMN bukti_pembayaran');
      }

      if (alterClauses.length > 0) {
        await pool.query(`ALTER TABLE pesanan ${alterClauses.join(', ')}`);
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
};

const parsePositiveId = (rawId) => {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const formatDisplayDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const formatDisplayDateTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
};

const formatReceiptDateTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} ${hh}:${min}`;
};

const computeDisplayStatus = (row) => {
  const bayar = row.status_pembayaran;
  const kirim = row.status_pengiriman;
  if (['Dibatalkan', 'Kedaluwarsa', 'Ditolak', 'Belum Bayar'].includes(bayar)) {
    return bayar;
  }
  if (kirim === 'Selesai') return 'Selesai';
  if (kirim === 'Dikirim') return 'Dikirim';
  if (bayar === 'Disetujui') return 'Perlu Dikirim';
  return bayar || 'Menunggu Verifikasi';
};

const getStatusColors = (status) => {
  switch (status) {
    case 'Belum Bayar':
      return { statusColor: '#2563eb', statusBg: '#dbeafe' };
    case 'Menunggu Verifikasi':
    case 'Perlu Dikirim':
      return { statusColor: '#d97706', statusBg: '#fef3c7' };
    case 'Dikirim':
      return { statusColor: '#2563eb', statusBg: '#dbeafe' };
    case 'Ditolak':
      return { statusColor: '#dc2626', statusBg: '#fee2e2' };
    case 'Dibatalkan':
      return { statusColor: '#64748b', statusBg: '#f1f5f9' };
    case 'Kedaluwarsa':
      return { statusColor: '#c2410c', statusBg: '#ffedd5' };
    case 'Disetujui':
    case 'Selesai':
    default:
      return { statusColor: '#16a34a', statusBg: '#dcfce7' };
  }
};

export const buildOrderWhereByParam = (rawParam) => {
  const raw = String(rawParam ?? '').trim();
  const numericId = parsePositiveId(raw);
  if (numericId) {
    return { clause: 'p.id = ?', value: numericId };
  }
  return { clause: 'p.nomor_pesanan = ?', value: raw };
};

// Otomatis kedaluwarsakan pesanan Transfer Bank yang melewati batas 24 jam dan lepas cadangan stoknya
export const expireOverdueOrders = async (userId = null) => {
  const userFilter = userId ? 'AND p.user_id = ?' : '';
  const checkParams = userId ? [userId] : [];

  const [candidates] = await pool.query(
    `SELECT p.id
     FROM pesanan p
     WHERE p.metode_pembayaran = 'Transfer Bank'
       AND p.batas_pembayaran IS NOT NULL
       AND p.batas_pembayaran < NOW()
       AND (
         p.status_pembayaran = 'Belum Bayar'
         OR (
           p.status_pembayaran = 'Ditolak'
           AND NOT EXISTS (
             SELECT 1 FROM riwayat_bukti_pembayaran r
             WHERE r.pesanan_id = p.id
               AND r.status = 'Ditolak'
               AND r.jenis_penolakan = 'nominal_kurang'
           )
         )
       )
       ${userFilter}
     LIMIT 1`,
    checkParams
  );

  if (candidates.length === 0) return;

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [overdueRows] = await connection.query(
      `SELECT p.id
       FROM pesanan p
       WHERE p.metode_pembayaran = 'Transfer Bank'
         AND p.batas_pembayaran IS NOT NULL
         AND p.batas_pembayaran < NOW()
         AND (
           p.status_pembayaran = 'Belum Bayar'
           OR (
             p.status_pembayaran = 'Ditolak'
             AND NOT EXISTS (
               SELECT 1 FROM riwayat_bukti_pembayaran r
               WHERE r.pesanan_id = p.id
                 AND r.status = 'Ditolak'
                 AND r.jenis_penolakan = 'nominal_kurang'
             )
           )
         )
         ${userFilter}
       FOR UPDATE`,
      checkParams
    );

    if (overdueRows.length === 0) {
      await connection.commit();
      return;
    }

    const overdueIds = overdueRows.map((r) => r.id);
    await connection.query(
      "UPDATE pesanan SET status_pembayaran = 'Kedaluwarsa' WHERE id IN (?)",
      [overdueIds]
    );

    const [detailRows] = await connection.query(
      'SELECT modul_id, SUM(jumlah) AS total_qty FROM detail_pesanan WHERE pesanan_id IN (?) GROUP BY modul_id',
      [overdueIds]
    );

    if (detailRows.length > 0) {
      const modulIds = detailRows.map((d) => d.modul_id);
      const [modulRows] = await connection.query(
        'SELECT id, stok_fisik, stok_reserved FROM modul WHERE id IN (?) ORDER BY id ASC FOR UPDATE',
        [modulIds]
      );
      const modulMap = new Map(modulRows.map((m) => [m.id, m]));

      for (const detail of detailRows) {
        const modul = modulMap.get(detail.modul_id);
        if (!modul) continue;
        const nextReserved = Math.max(0, Number(modul.stok_reserved || 0) - Number(detail.total_qty || 0));
        const nextStatus = computeModulStatus(modul.stok_fisik, nextReserved);
        await connection.query(
          'UPDATE modul SET stok_reserved = ?, status = ? WHERE id = ?',
          [nextReserved, nextStatus, detail.modul_id]
        );
      }
    }

    await connection.commit();
  } catch (err) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    throw err;
  } finally {
    if (connection) connection.release();
  }
};

export const formatOrderRows = async (executor, orderRows) => {
  if (!orderRows || orderRows.length === 0) return [];

  const orderIds = orderRows.map((o) => o.id);
  const [detailRows] = await executor.query(
    `SELECT dp.id, dp.pesanan_id, dp.modul_id, dp.jumlah, dp.harga_satuan, dp.subtotal, dp.is_po,
            m.judul_modul, m.cover, m.stok_fisik, jm.nama_jenis
     FROM detail_pesanan dp
     INNER JOIN modul m ON dp.modul_id = m.id
     INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
     WHERE dp.pesanan_id IN (?)
     ORDER BY dp.id ASC`,
    [orderIds]
  );

  const [proofRows] = await executor.query(
    `SELECT id, pesanan_id, file_path, status, jenis_penolakan, catatan, created_at
     FROM riwayat_bukti_pembayaran
     WHERE pesanan_id IN (?)
     ORDER BY id ASC`,
    [orderIds]
  );

  const detailsByOrder = new Map();
  for (const row of detailRows) {
    if (!detailsByOrder.has(row.pesanan_id)) {
      detailsByOrder.set(row.pesanan_id, []);
    }
    detailsByOrder.get(row.pesanan_id).push({
      detail_id: row.id,
      id: row.modul_id,
      modul_id: row.modul_id,
      nama: row.judul_modul,
      judul_modul: row.judul_modul,
      kategori: row.nama_jenis || '',
      nama_jenis: row.nama_jenis || '',
      hargaJual: Number(row.harga_satuan ?? 0),
      harga_satuan: Number(row.harga_satuan ?? 0),
      qty: Number(row.jumlah ?? 1),
      jumlah: Number(row.jumlah ?? 1),
      subtotal: Number(row.subtotal ?? 0),
      cover: row.cover || null,
      stokFisik: Number(row.stok_fisik ?? 0),
      isPo: Boolean(row.is_po),
      is_po: Boolean(row.is_po),
    });
  }

  const proofsByOrder = new Map();
  for (const row of proofRows) {
    if (!proofsByOrder.has(row.pesanan_id)) {
      proofsByOrder.set(row.pesanan_id, []);
    }
    proofsByOrder.get(row.pesanan_id).push({
      id: `proof-${row.id}`,
      db_id: row.id,
      url: row.file_path,
      uploadedAt: formatDisplayDateTime(row.created_at),
      status: row.status,
      jenisPenolakan: row.jenis_penolakan || null,
      catatan: row.catatan || '',
    });
  }

  return orderRows.map((row) => {
    const rawItems = detailsByOrder.get(row.id) || [];
    const isUnshippedActive =
      ['Belum Bayar', 'Menunggu Verifikasi', 'Disetujui'].includes(row.status_pembayaran) &&
      (!row.status_pengiriman || row.status_pengiriman === 'Perlu Dikirim');

    const items = rawItems.map((it) => {
      const isKurangStok = isUnshippedActive && !it.isPo && it.stokFisik < it.qty;
      const kekuranganStok = isKurangStok ? Math.max(0, it.qty - it.stokFisik) : 0;
      return {
        ...it,
        is_kurang_stok: isKurangStok,
        kekurangan_stok: kekuranganStok,
      };
    });

    const hasKurangStok = items.some((it) => it.is_kurang_stok);
    const totalKekuranganStok = items.reduce((sum, it) => sum + (it.kekurangan_stok || 0), 0);

    const proofHistory = proofsByOrder.get(row.id) || [];
    const latestProof = proofHistory[proofHistory.length - 1] || null;
    const latestRejectedProof = [...proofHistory].reverse().find((pr) => pr.status === 'Ditolak') || null;
    const isTransfer = row.metode_pembayaran === 'Transfer Bank';

    const displayStatus = computeDisplayStatus(row);
    const { statusColor, statusBg } = getStatusColors(displayStatus);
    const ongkir = Number(row.ongkir ?? 0);
    const totalHarga = Number(row.total_harga ?? 0);
    const subtotalModul = Math.max(0, totalHarga - ongkir);
    const hasPoItem = row.tipe_pesanan === 'Pre-Order' || items.some((it) => it.isPo);

    const buktiSampaiObj =
      displayStatus === 'Selesai' || row.bukti_sampai
        ? {
            fotoUrl: row.bukti_sampai || null,
            tanggal: formatReceiptDateTime(row.tanggal_sampai),
          }
        : null;

    return {
      db_id: row.id,
      id: row.nomor_pesanan,
      nomor_pesanan: row.nomor_pesanan,
      nomor_invoice: row.nomor_invoice || `INV/${row.nomor_pesanan.replace(/^ORD-/, '')}`,
      nomor_kwitansi: row.nomor_kwitansi || `KWT/${row.nomor_pesanan.replace(/^ORD-/, '')}`,
      user_id: row.user_id,
      tanggal: formatDisplayDateTime(row.created_at),
      created_at: row.created_at,
      batasPembayaran: row.batas_pembayaran ? new Date(row.batas_pembayaran).toISOString() : null,
      batas_pembayaran: row.batas_pembayaran,
      tipePesanan: row.tipe_pesanan,
      tipe_pesanan: row.tipe_pesanan,
      hasPoItem,
      has_kurang_stok: hasKurangStok,
      total_kekurangan_stok: totalKekuranganStok,
      estimasiKirim: hasPoItem ? '7-14 Hari Kerja (Pre-Order)' : '1-3 Hari Kerja',
      status: displayStatus,
      statusPembayaran: row.status_pembayaran,
      status_pembayaran: row.status_pembayaran,
      statusPengiriman: row.status_pengiriman || null,
      status_pengiriman: row.status_pengiriman || null,
      statusColor,
      statusBg,
      jenisPenolakan:
        isTransfer && row.status_pembayaran === 'Ditolak'
          ? (latestRejectedProof?.jenisPenolakan || null)
          : null,
      alasanPenolakan: isTransfer
        ? (latestRejectedProof?.catatan || row.alasan_penolakan || '')
        : (row.alasan_penolakan || ''),
      namaPenerima: row.nama_penerima,
      noHp: row.no_hp_penerima,
      metodePengiriman: row.metode_pengiriman,
      alamat: row.alamat_pengiriman || '',
      ustazahNama: row.nama_ustazah || '',
      metodeBayar: row.metode_pembayaran,
      bankTujuan: row.metode_pembayaran === 'Transfer Bank' ? 'BSI' : '',
      buktiTf: latestProof ? latestProof.url : null,
      buktiTfList: proofHistory,
      buktiSampai: buktiSampaiObj,
      tanggalPembayaran: formatDisplayDateTime(row.tanggal_pembayaran),
      tanggalVerifikasi: formatDisplayDateTime(row.tanggal_verifikasi),
      tanggalSampai: formatDisplayDateTime(row.tanggal_sampai),
      tanggalKirim: formatDisplayDate(row.tanggal_kirim),
      biayaKirim: ongkir,
      ongkir,
      subtotalModul,
      totalHarga,
      items,
    };
  });
};

const loadSingleOrderForUser = async (executor, orderParam, userId) => {
  const { clause, value } = buildOrderWhereByParam(orderParam);
  const [rows] = await executor.query(
    `SELECT p.*
     FROM pesanan p
     WHERE ${clause} AND p.user_id = ?
     LIMIT 1`,
    [value, userId]
  );
  if (rows.length === 0) return null;
  const formatted = await formatOrderRows(executor, rows);
  return formatted[0] || null;
};

const generateNomorPesanan = () => {
  const tsPart = Date.now().toString().slice(-6);
  const randPart = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  return `ORD-${tsPart}${randPart}`;
};

// Buat pesanan baru (Checkout dari Keranjang atau Beli Langsung dari Katalog)
export const createPesanan = async (req, res) => {
  const uploadedProofPath = req.file ? `/uploads/bukti-pembayaran/${req.file.filename}` : null;

  const cleanupUploadedFile = () => {
    if (uploadedProofPath) removeLocalUploadFile(uploadedProofPath);
  };

  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();

    const namaPenerima = String(req.body?.nama_penerima ?? req.body?.nama ?? '').trim();
    const noHpRaw = String(req.body?.no_hp_penerima ?? req.body?.noHp ?? '').replace(/[^0-9]/g, '');
    const metodePengiriman = String(req.body?.metode_pengiriman ?? req.body?.metodePengiriman ?? '').trim();
    const metodePembayaran = String(req.body?.metode_pembayaran ?? req.body?.metodeBayar ?? '').trim();
    const alamatInput = String(req.body?.alamat_pengiriman ?? req.body?.alamat ?? '').trim();
    const namaUstazah = String(req.body?.nama_ustazah ?? req.body?.ustazahNama ?? '').trim();
    const fromSource = String(req.body?.from ?? 'keranjang').trim().toLowerCase();
    const expectedTipeRaw = String(req.body?.expected_tipe_pesanan ?? req.body?.expectedTipePesanan ?? '').trim();

    let rawItems = req.body?.items;
    if (typeof rawItems === 'string') {
      try {
        rawItems = JSON.parse(rawItems);
      } catch {
        rawItems = null;
      }
    }

    if (!namaPenerima) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', field: 'nama', message: 'Nama santri wajib diisi' });
    }
    if (namaPenerima.length > 100) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', field: 'nama', message: 'Nama santri maksimal 100 karakter' });
    }
    if (!noHpRaw) {
      cleanupUploadedFile();
      return res.status(400).json({
        status: 'error',
        field: 'noHp',
        message: 'Nomor WhatsApp / Hp wajib diisi',
      });
    }
    if (!noHpRaw.startsWith('08')) {
      cleanupUploadedFile();
      return res.status(400).json({
        status: 'error',
        field: 'noHp',
        message: 'Nomor WhatsApp / Hp harus diawali dengan 08',
      });
    }
    if (noHpRaw.length < 10 || noHpRaw.length > 13) {
      cleanupUploadedFile();
      return res.status(400).json({
        status: 'error',
        field: 'noHp',
        message: 'Nomor WhatsApp / Hp harus 10 - 13 digit angka',
      });
    }
    if (!ALLOWED_SHIPPING_METHODS.has(metodePengiriman)) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', message: 'Metode pengiriman tidak valid.' });
    }
    if (!ALLOWED_PAYMENT_METHODS.has(metodePembayaran)) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', message: 'Metode pembayaran tidak valid.' });
    }
    if (metodePengiriman === 'Via Kurir' && !alamatInput) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', field: 'alamat', message: 'Alamat pengiriman wajib diisi' });
    }
    if (metodePengiriman === 'Titip ke Ustazah' && !namaUstazah) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', field: 'namaUstazah', message: 'Nama ustazah wajib diisi' });
    }
    if (metodePengiriman === 'Via Kurir' && metodePembayaran === 'Tunai') {
      cleanupUploadedFile();
      return res.status(400).json({
        status: 'error',
        message: 'Pembayaran tunai tidak tersedia untuk pengiriman via kurir',
      });
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      cleanupUploadedFile();
      return res.status(400).json({ status: 'error', message: 'Tidak ada item modul yang dipesan.' });
    }

    const qtyByModulId = new Map();
    for (const item of rawItems) {
      const modulId = parsePositiveId(item?.modul_id ?? item?.id);
      const qty = Number(item?.jumlah ?? item?.qty);
      if (!modulId || !Number.isInteger(qty) || qty < 1) {
        cleanupUploadedFile();
        return res.status(400).json({ status: 'error', message: 'Item pesanan atau jumlah tidak valid.' });
      }
      qtyByModulId.set(modulId, (qtyByModulId.get(modulId) || 0) + qty);
    }

    const modulIds = Array.from(qtyByModulId.keys());
    const ongkir = metodePengiriman === 'Via Kurir' ? ONGKIR_KURIR : 0;
    const storedAlamat =
      metodePengiriman === 'Via Kurir'
        ? alamatInput
        : metodePengiriman === 'Ambil di RSQ Pusat'
          ? KANTOR_PUSAT_RSQ_ALAMAT
          : `Titip ke ${namaUstazah}`;
    const storedUstazah = metodePengiriman === 'Titip ke Ustazah' ? namaUstazah : null;

    if (metodePembayaran === 'Tunai' && uploadedProofPath) {
      cleanupUploadedFile();
    }
    const proofForDb = metodePembayaran === 'Transfer Bank' ? uploadedProofPath : null;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [modulRows] = await connection.query(
      'SELECT id, judul_modul, harga_jual, stok_fisik, stok_reserved, stok_tersedia, is_active FROM modul WHERE id IN (?) ORDER BY id ASC FOR UPDATE',
      [modulIds]
    );

    const modulMap = new Map(modulRows.map((m) => [m.id, m]));
    for (const modulId of modulIds) {
      if (!modulMap.has(modulId)) {
        await connection.rollback();
        cleanupUploadedFile();
        return res.status(404).json({
          status: 'error',
          message: `Modul dengan ID ${modulId} tidak ditemukan.`,
        });
      }
      const targetModul = modulMap.get(modulId);
      if (targetModul.is_active !== undefined && Number(targetModul.is_active) === 0) {
        await connection.rollback();
        cleanupUploadedFile();
        return res.status(400).json({
          status: 'error',
          message: `Modul "${targetModul.judul_modul}" sedang nonaktif dan tidak dapat dipesan.`,
        });
      }
    }

    let hasReady = false;
    let hasPo = false;
    let subtotalModul = 0;
    const preparedDetails = [];

    for (const modulId of modulIds) {
      const modul = modulMap.get(modulId);
      const qty = qtyByModulId.get(modulId);
      const stokFisik = Number(modul.stok_fisik ?? 0);
      const stokReserved = Number(modul.stok_reserved ?? 0);
      const stokTersedia = Math.max(0, Number(modul.stok_tersedia ?? (stokFisik - stokReserved)));
      const isPo = stokTersedia === 0;

      if (isPo) {
        hasPo = true;
        if (qty > MAX_PO_QTY) {
          await connection.rollback();
          cleanupUploadedFile();
          return res.status(400).json({
            status: 'error',
            message: `Maksimal pemesanan Pre-Order untuk ${modul.judul_modul} adalah ${MAX_PO_QTY}.`,
          });
        }
      } else {
        hasReady = true;
        if (qty > stokTersedia) {
          await connection.rollback();
          cleanupUploadedFile();
          return res.status(400).json({
            status: 'error',
            message: `Stok modul ${modul.judul_modul} tidak mencukupi (tersedia: ${stokTersedia}).`,
          });
        }
      }

      const hargaSatuan = Number(modul.harga_jual ?? 0);
      const itemSubtotal = hargaSatuan * qty;
      subtotalModul += itemSubtotal;

      preparedDetails.push({
        modulId,
        qty,
        hargaSatuan,
        itemSubtotal,
        isPo: isPo ? 1 : 0,
        stokFisik,
        stokReserved,
      });
    }

    if (hasReady && hasPo) {
      await connection.rollback();
      cleanupUploadedFile();
      return res.status(400).json({
        status: 'error',
        message: 'Modul Ready Stock dan Pre-Order (PO) harus di-checkout secara terpisah.',
      });
    }

    const tipePesanan = hasPo ? 'Pre-Order' : 'Ready Stock';
    if (
      (expectedTipeRaw === 'Ready Stock' || expectedTipeRaw === 'Pre-Order') &&
      tipePesanan !== expectedTipeRaw
    ) {
      await connection.rollback();
      cleanupUploadedFile();
      return res.status(409).json({
        status: 'error',
        code: 'ORDER_TYPE_CHANGED',
        message:
          tipePesanan === 'Pre-Order'
            ? 'Stok modul baru saja habis sehingga pesanan berubah menjadi Pre-Order (7-14 hari kerja). Silakan periksa kembali pesanan Anda di halaman Checkout.'
            : 'Stok modul Ready Stock baru saja tersedia. Silakan muat ulang halaman Checkout untuk melanjutkan sebagai Ready Stock.',
      });
    }
    const totalHarga = subtotalModul + ongkir;
    const isCodUstazah = metodePengiriman === 'Titip ke Ustazah' && metodePembayaran === 'Tunai';
    const initialStatusPembayaran =
      metodePembayaran === 'Tunai'
        ? 'Menunggu Verifikasi'
        : proofForDb
          ? 'Menunggu Verifikasi'
          : 'Belum Bayar';
    const initialStatusPengiriman = isCodUstazah ? 'Perlu Dikirim' : null;

    let pesananId = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const nomorPesanan = generateNomorPesanan();
      const suffix = nomorPesanan.replace(/^ORD-/, '');
      const nomorInvoice = `INV/${suffix}`;

      try {
        const [insertRes] = await connection.query(
          `INSERT INTO pesanan (
             nomor_pesanan, nomor_invoice, user_id, nama_penerima, no_hp_penerima,
             batas_pembayaran, tipe_pesanan, ongkir, total_harga,
             metode_pembayaran, metode_pengiriman, alamat_pengiriman, nama_ustazah,
             status_pembayaran, status_pengiriman, tanggal_pembayaran
           ) VALUES (
             ?, ?, ?, ?, ?,
             ${metodePembayaran === 'Transfer Bank' ? 'DATE_ADD(NOW(), INTERVAL 24 HOUR)' : 'NULL'}, ?, ?, ?,
             ?, ?, ?, ?,
             ?, ?, ${proofForDb ? 'NOW()' : 'NULL'}
           )`,
          [
            nomorPesanan,
            nomorInvoice,
            req.user.id,
            namaPenerima,
            noHpRaw,
            tipePesanan,
            ongkir,
            totalHarga,
            metodePembayaran,
            metodePengiriman,
            storedAlamat,
            storedUstazah,
            initialStatusPembayaran,
            initialStatusPengiriman,
          ]
        );
        pesananId = insertRes.insertId;
        break;
      } catch (insertErr) {
        const isDuplicateOrderNo =
          insertErr?.code === 'ER_DUP_ENTRY' &&
          String(insertErr?.message || '').includes('nomor_pesanan');
        if (!isDuplicateOrderNo || attempt === 4) {
          throw insertErr;
        }
      }
    }

    const detailValues = preparedDetails.map((d) => [
      pesananId,
      d.modulId,
      d.qty,
      d.hargaSatuan,
      d.itemSubtotal,
      d.isPo,
    ]);
    await connection.query(
      'INSERT INTO detail_pesanan (pesanan_id, modul_id, jumlah, harga_satuan, subtotal, is_po) VALUES ?',
      [detailValues]
    );

    if (proofForDb) {
      await connection.query(
        "INSERT INTO riwayat_bukti_pembayaran (pesanan_id, file_path, status) VALUES (?, ?, 'Menunggu Verifikasi')",
        [pesananId, proofForDb]
      );
    }

    for (const d of preparedDetails) {
      const nextReserved = d.stokReserved + d.qty;
      const nextModulStatus = computeModulStatus(d.stokFisik, nextReserved);
      await connection.query(
        'UPDATE modul SET stok_reserved = ?, status = ? WHERE id = ?',
        [nextReserved, nextModulStatus, d.modulId]
      );
    }

    if (fromSource === 'keranjang') {
      await connection.query(
        'DELETE FROM keranjang WHERE user_id = ? AND modul_id IN (?)',
        [req.user.id, modulIds]
      );
    }

    await connection.commit();

    const createdOrder = await loadSingleOrderForUser(pool, pesananId, req.user.id);
    return res.status(201).json({
      status: 'success',
      message: 'Pesanan berhasil dibuat',
      data: createdOrder,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    cleanupUploadedFile();
    console.error('Create pesanan error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal membuat pesanan.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Ambil daftar Pesanan Saya & Riwayat Pesanan milik santri yang login
export const getPesananSaya = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders(req.user.id);

    const search = String(req.query.search ?? '').trim().toLowerCase();
    const statusBayarFilter = String(req.query.status_pembayaran ?? '').trim().toLowerCase();
    const statusKirimFilter = String(req.query.status_pengiriman ?? '').trim().toLowerCase();
    const isRiwayat = String(req.query.riwayat ?? '').toLowerCase() === 'true';

    const [rows] = await pool.query(
      `SELECT p.*
       FROM pesanan p
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC, p.id DESC`,
      [req.user.id]
    );

    let orders = await formatOrderRows(pool, rows);

    if (isRiwayat) {
      orders = orders.filter((o) =>
        ['Selesai', 'Dibatalkan', 'Kedaluwarsa'].includes(o.status)
      );
    }

    if (search) {
      orders = orders.filter(
        (o) =>
          o.id.toLowerCase().includes(search) ||
          (o.namaPenerima || '').toLowerCase().includes(search) ||
          o.items.some((it) => (it.nama || '').toLowerCase().includes(search))
      );
    }

    if (statusBayarFilter && statusBayarFilter !== 'semua status') {
      orders = orders.filter(
        (o) => (o.statusPembayaran || '').toLowerCase() === statusBayarFilter
      );
    }

    if (statusKirimFilter && statusKirimFilter !== 'semua status') {
      orders = orders.filter(
        (o) => (o.statusPengiriman || '').toLowerCase() === statusKirimFilter
      );
    }

    return res.json({
      status: 'success',
      data: orders,
    });
  } catch (error) {
    console.error('Get pesanan saya error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil daftar pesanan.',
    });
  }
};

// Ambil detail satu pesanan milik santri
export const getPesananDetail = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders(req.user.id);

    const order = await loadSingleOrderForUser(pool, req.params.id, req.user.id);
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
    console.error('Get pesanan detail error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil detail pesanan.',
    });
  }
};

// Unggah / Unggah Ulang bukti transfer (hanya saat Belum Bayar atau Ditolak)
export const uploadBuktiPesanan = async (req, res) => {
  const uploadedPath = req.file ? `/uploads/bukti-pembayaran/${req.file.filename}` : null;
  if (!uploadedPath) {
    return res.status(400).json({
      status: 'error',
      field: 'bukti_pembayaran',
      message: 'File bukti pembayaran wajib diunggah.',
    });
  }

  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders(req.user.id);

    const { clause, value } = buildOrderWhereByParam(req.params.id);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT p.* FROM pesanan p WHERE ${clause} AND p.user_id = ? LIMIT 1 FOR UPDATE`,
      [value, req.user.id]
    );
    if (rows.length === 0) {
      await connection.rollback();
      removeLocalUploadFile(uploadedPath);
      return res.status(404).json({ status: 'error', message: 'Pesanan tidak ditemukan.' });
    }

    const pesanan = rows[0];
    if (pesanan.metode_pembayaran !== 'Transfer Bank') {
      await connection.rollback();
      removeLocalUploadFile(uploadedPath);
      return res.status(400).json({
        status: 'error',
        message: 'Bukti transfer hanya untuk metode pembayaran Transfer Bank.',
      });
    }

    if (pesanan.status_pembayaran === 'Menunggu Verifikasi') {
      await connection.rollback();
      removeLocalUploadFile(uploadedPath);
      return res.status(400).json({
        status: 'error',
        message: 'Bukti pembayaran sedang menunggu verifikasi Admin dan tidak dapat diubah.',
      });
    }

    if (!['Belum Bayar', 'Ditolak'].includes(pesanan.status_pembayaran)) {
      await connection.rollback();
      removeLocalUploadFile(uploadedPath);
      return res.status(400).json({
        status: 'error',
        message: `Bukti pembayaran tidak dapat diubah pada status ${pesanan.status_pembayaran}.`,
      });
    }

    await connection.query(
      "INSERT INTO riwayat_bukti_pembayaran (pesanan_id, file_path, status) VALUES (?, ?, 'Menunggu Verifikasi')",
      [pesanan.id, uploadedPath]
    );

    await connection.query(
      `UPDATE pesanan
       SET status_pembayaran = 'Menunggu Verifikasi',
           tanggal_pembayaran = NOW()
       WHERE id = ?`,
      [pesanan.id]
    );

    await connection.commit();

    const updatedOrder = await loadSingleOrderForUser(pool, pesanan.id, req.user.id);
    return res.json({
      status: 'success',
      message: 'Bukti transfer berhasil disimpan dan menunggu verifikasi Admin',
      data: updatedOrder,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    removeLocalUploadFile(uploadedPath);
    console.error('Upload bukti pesanan error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menyimpan bukti pembayaran.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Tolak penghapusan bukti transfer saat sedang menunggu verifikasi Admin
export const deleteBuktiPesanan = async (req, res) => {
  return res.status(400).json({
    status: 'error',
    message: 'Bukti pembayaran yang sedang menunggu verifikasi Admin tidak dapat dihapus.',
  });
};

export const releaseOrderStockReservation = async (connection, pesananId) => {
  const [detailRows] = await connection.query(
    'SELECT modul_id, SUM(jumlah) AS total_qty FROM detail_pesanan WHERE pesanan_id = ? GROUP BY modul_id',
    [pesananId]
  );
  if (detailRows.length === 0) return;

  const modulIds = detailRows.map((d) => d.modul_id);
  const [modulRows] = await connection.query(
    'SELECT id, stok_fisik, stok_reserved FROM modul WHERE id IN (?) ORDER BY id ASC FOR UPDATE',
    [modulIds]
  );
  const modulMap = new Map(modulRows.map((m) => [m.id, m]));

  for (const detail of detailRows) {
    const modul = modulMap.get(detail.modul_id);
    if (!modul) continue;
    const nextReserved = Math.max(0, Number(modul.stok_reserved || 0) - Number(detail.total_qty || 0));
    const nextStatus = computeModulStatus(modul.stok_fisik, nextReserved);
    await connection.query(
      'UPDATE modul SET stok_reserved = ?, status = ? WHERE id = ?',
      [nextReserved, nextStatus, detail.modul_id]
    );
  }
};

// Batalkan pesanan (hanya saat Belum Bayar atau Ditolak bukan karena nominal kurang)
export const batalkanPesanan = async (req, res) => {
  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders(req.user.id);

    const { clause, value } = buildOrderWhereByParam(req.params.id);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT p.* FROM pesanan p WHERE ${clause} AND p.user_id = ? LIMIT 1 FOR UPDATE`,
      [value, req.user.id]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ status: 'error', message: 'Pesanan tidak ditemukan.' });
    }

    const pesanan = rows[0];
    if (pesanan.status_pengiriman && pesanan.status_pengiriman !== 'Perlu Dikirim') {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Pesanan yang sudah dikirim atau diterima tidak dapat dibatalkan.',
      });
    }

    const isCodUstazahPending =
      pesanan.metode_pengiriman === 'Titip ke Ustazah' &&
      pesanan.metode_pembayaran === 'Tunai' &&
      pesanan.status_pembayaran === 'Menunggu Verifikasi';

    let canCancel = pesanan.status_pembayaran === 'Belum Bayar' || isCodUstazahPending;
    if (!canCancel && pesanan.status_pembayaran === 'Ditolak') {
      if (pesanan.metode_pembayaran === 'Transfer Bank') {
        const [partialRows] = await connection.query(
          "SELECT 1 FROM riwayat_bukti_pembayaran WHERE pesanan_id = ? AND status = 'Ditolak' AND jenis_penolakan = 'nominal_kurang' LIMIT 1",
          [pesanan.id]
        );
        canCancel = partialRows.length === 0;
      } else {
        // Pembayaran Tunai yang ditolak sudah langsung melepas stok_reserved saat ditolak Admin
        canCancel = false;
      }
    }

    if (!canCancel) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Pesanan pada status saat ini tidak dapat dibatalkan.',
      });
    }

    await connection.query(
      "UPDATE pesanan SET status_pembayaran = 'Dibatalkan', status_pengiriman = NULL WHERE id = ?",
      [pesanan.id]
    );
    await releaseOrderStockReservation(connection, pesanan.id);

    await connection.commit();

    const updatedOrder = await loadSingleOrderForUser(pool, pesanan.id, req.user.id);
    return res.json({
      status: 'success',
      message: 'Pesanan berhasil dibatalkan',
      data: updatedOrder,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    console.error('Batalkan pesanan error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal membatalkan pesanan.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Konfirmasi pesanan diterima oleh santri (saat status_pengiriman = Dikirim)
export const selesaikanPesanan = async (req, res) => {
  const uploadedPath = req.file ? `/uploads/bukti-sampai/${req.file.filename}` : null;

  let connection;
  try {
    await ensurePesananSchema();

    const { clause, value } = buildOrderWhereByParam(req.params.id);
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT p.* FROM pesanan p WHERE ${clause} AND p.user_id = ? LIMIT 1 FOR UPDATE`,
      [value, req.user.id]
    );
    if (rows.length === 0) {
      await connection.rollback();
      removeLocalUploadFile(uploadedPath);
      return res.status(404).json({ status: 'error', message: 'Pesanan tidak ditemukan.' });
    }

    const pesanan = rows[0];
    const isCodUstazahPending =
      pesanan.metode_pengiriman === 'Titip ke Ustazah' &&
      pesanan.metode_pembayaran === 'Tunai' &&
      pesanan.status_pembayaran === 'Menunggu Verifikasi';

    if (
      pesanan.status_pengiriman !== 'Dikirim' ||
      (pesanan.status_pembayaran !== 'Disetujui' && !isCodUstazahPending)
    ) {
      await connection.rollback();
      removeLocalUploadFile(uploadedPath);
      return res.status(400).json({
        status: 'error',
        message: 'Pesanan hanya dapat dikonfirmasi diterima saat berstatus Dikirim.',
      });
    }

    await connection.query(
      `UPDATE pesanan
       SET status_pengiriman = 'Selesai',
           bukti_sampai = COALESCE(?, bukti_sampai),
           tanggal_sampai = NOW()
       WHERE id = ?`,
      [uploadedPath, pesanan.id]
    );

    await connection.commit();

    const updatedOrder = await loadSingleOrderForUser(pool, pesanan.id, req.user.id);
    return res.json({
      status: 'success',
      message: 'Pesanan berhasil diterima',
      data: updatedOrder,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    removeLocalUploadFile(uploadedPath);
    console.error('Selesaikan pesanan error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengonfirmasi pesanan diterima.',
    });
  } finally {
    if (connection) connection.release();
  }
};
