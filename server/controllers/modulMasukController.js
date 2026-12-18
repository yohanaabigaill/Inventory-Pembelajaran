import pool from '../config/database.js';
import { computeModulStatus } from './modulController.js';
import { getShippingLockStatus } from './stokOpnameController.js';

const MAX_INT_VALUE = 2147483647;

const parsePositiveId = (rawId) => {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const isValidIsoDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const getTodayLocalIsoDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const validateModulMasukPayload = (body = {}) => {
  const tanggalMasuk = String(body.tanggal_masuk ?? body.tanggalMasuk ?? '').trim();
  if (!tanggalMasuk) {
    return { field: 'tanggal_masuk', message: 'Tanggal masuk wajib diisi' };
  }
  if (!isValidIsoDate(tanggalMasuk)) {
    return { field: 'tanggal_masuk', message: 'Format tanggal masuk tidak valid.' };
  }
  if (tanggalMasuk > getTodayLocalIsoDate()) {
    return { field: 'tanggal_masuk', message: 'Tanggal masuk maksimal hari ini.' };
  }

  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { field: 'items', message: 'Minimal harus ada 1 modul masuk.' };
  }

  const seenModulIds = new Set();
  const normalizedItems = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const row = rawItems[i] || {};
    const modulId = parsePositiveId(row.modul_id ?? row.modulId);
    if (!modulId) {
      return {
        field: 'items',
        index: i,
        itemField: 'judulModul',
        message: 'Judul modul wajib dipilih',
      };
    }
    if (seenModulIds.has(modulId)) {
      return {
        field: 'items',
        index: i,
        itemField: 'judulModul',
        message: 'Judul modul tidak boleh duplikat dalam satu transaksi.',
      };
    }
    seenModulIds.add(modulId);

    const rawJumlah = row.jumlah_masuk ?? row.jumlahDiterima ?? row.jumlah;
    if (rawJumlah === undefined || rawJumlah === null || String(rawJumlah).trim() === '') {
      return {
        field: 'items',
        index: i,
        itemField: 'jumlahDiterima',
        message: 'Jumlah diterima wajib diisi',
      };
    }

    const jumlahMasuk = Number(rawJumlah);
    if (!Number.isInteger(jumlahMasuk) || jumlahMasuk < 1 || jumlahMasuk > MAX_INT_VALUE) {
      return {
        field: 'items',
        index: i,
        itemField: 'jumlahDiterima',
        message: 'Jumlah diterima harus berupa bilangan bulat antara 1 hingga 2.147.483.647.',
      };
    }

    normalizedItems.push({ modulId, jumlahMasuk });
  }

  return {
    data: {
      tanggalMasuk,
      items: normalizedItems,
    },
  };
};

const fetchDetailsByModulMasukIds = async (executor, ids) => {
  if (!ids.length) return new Map();

  const [detailRows] = await executor.query(
    `SELECT d.id, d.modul_masuk_id, d.modul_id, d.jumlah_masuk,
            m.judul_modul, jm.nama_jenis
     FROM detail_modul_masuk d
     INNER JOIN modul m ON d.modul_id = m.id
     INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
     WHERE d.modul_masuk_id IN (?)
     ORDER BY d.id ASC`,
    [ids]
  );

  const grouped = new Map();
  detailRows.forEach((row) => {
    const list = grouped.get(row.modul_masuk_id) || [];
    list.push({
      id: row.id,
      modul_id: row.modul_id,
      judul_modul: row.judul_modul,
      nama_jenis: row.nama_jenis,
      jumlah_masuk: Number(row.jumlah_masuk),
    });
    grouped.set(row.modul_masuk_id, list);
  });

  return grouped;
};

const formatModulMasukHeader = (row, items = []) => ({
  id: row.id,
  tanggal_masuk: row.tanggal_masuk,
  created_at: row.created_at,
  total_item: items.length,
  total_jumlah: items.reduce((sum, it) => sum + Number(it.jumlah_masuk || 0), 0),
  items,
});

// Ambil seluruh riwayat modul masuk beserta detail item
export const getAllModulMasuk = async (req, res) => {
  try {
    const startDate = String(req.query.start_date ?? '').trim();
    const endDate = String(req.query.end_date ?? '').trim();

    let query = `
      SELECT id, DATE_FORMAT(tanggal_masuk, '%Y-%m-%d') AS tanggal_masuk, created_at
      FROM modul_masuk
      WHERE 1=1
    `;
    const params = [];

    if (startDate) {
      if (!isValidIsoDate(startDate)) {
        return res.status(400).json({
          status: 'error',
          message: 'Format start_date tidak valid (gunakan YYYY-MM-DD).',
        });
      }
      query += ' AND tanggal_masuk >= ?';
      params.push(startDate);
    }

    if (endDate) {
      if (!isValidIsoDate(endDate)) {
        return res.status(400).json({
          status: 'error',
          message: 'Format end_date tidak valid (gunakan YYYY-MM-DD).',
        });
      }
      query += ' AND tanggal_masuk <= ?';
      params.push(endDate);
    }

    query += ' ORDER BY tanggal_masuk DESC, id DESC';

    const [headers] = await pool.query(query, params);
    const groupedDetails = await fetchDetailsByModulMasukIds(
      pool,
      headers.map((h) => h.id)
    );

    const data = headers.map((h) =>
      formatModulMasukHeader(h, groupedDetails.get(h.id) || [])
    );

    return res.json({
      status: 'success',
      data,
    });
  } catch (error) {
    console.error('Get all modul masuk error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data riwayat modul masuk.',
    });
  }
};

// Ambil detail satu transaksi modul masuk
export const getModulMasukById = async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID modul masuk tidak valid.',
      });
    }

    const [headers] = await pool.query(
      `SELECT id, DATE_FORMAT(tanggal_masuk, '%Y-%m-%d') AS tanggal_masuk, created_at
       FROM modul_masuk
       WHERE id = ? LIMIT 1`,
      [id]
    );

    if (headers.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Data modul masuk tidak ditemukan.',
      });
    }

    const groupedDetails = await fetchDetailsByModulMasukIds(pool, [id]);
    return res.json({
      status: 'success',
      data: formatModulMasukHeader(headers[0], groupedDetails.get(id) || []),
    });
  } catch (error) {
    console.error('Get modul masuk by id error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil detail modul masuk.',
    });
  }
};

// Catat transaksi modul masuk dan tambah stok fisik modul secara atomik
export const createModulMasuk = async (req, res) => {
  const validation = validateModulMasukPayload(req.body);
  if (validation.message) {
    return res.status(400).json({
      status: 'error',
      field: validation.field,
      index: validation.index,
      itemField: validation.itemField,
      message: validation.message,
    });
  }

  const { tanggalMasuk, items } = validation.data;
  const modulIds = items.map((it) => it.modulId);

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const opnameLock = await getShippingLockStatus(connection);
    if (opnameLock.locked) {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        message: `Modul masuk ditahan karena stok opname periode ${opnameLock.periode} masih ${opnameLock.statusPeriode}. Selesaikan verifikasi terlebih dahulu.`,
      });
    }

    const [modulRows] = await connection.query(
      'SELECT id, judul_modul, stok_fisik, stok_reserved, is_active FROM modul WHERE id IN (?) FOR UPDATE',
      [modulIds]
    );

    const modulMap = new Map(modulRows.map((m) => [m.id, m]));
    const missingItem = items.find((it) => !modulMap.has(it.modulId));
    if (missingItem) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        field: 'items',
        message: `Modul dengan ID ${missingItem.modulId} tidak ditemukan.`,
      });
    }

    const inactiveItem = items.find((it) => Number(modulMap.get(it.modulId)?.is_active ?? 1) === 0);
    if (inactiveItem) {
      const inactiveModul = modulMap.get(inactiveItem.modulId);
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        field: 'items',
        message: `Modul "${inactiveModul.judul_modul}" sedang nonaktif dan tidak dapat diinput pada Modul Masuk.`,
      });
    }

    const overflowItem = items.find(
      (it) => Number(modulMap.get(it.modulId)?.stok_fisik || 0) + it.jumlahMasuk > MAX_INT_VALUE
    );
    if (overflowItem) {
      const overflowModul = modulMap.get(overflowItem.modulId);
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        field: 'items',
        message: `Total stok fisik modul "${overflowModul.judul_modul}" melebihi batas maksimal (${MAX_INT_VALUE}).`,
      });
    }

    const [insertHeader] = await connection.query(
      'INSERT INTO modul_masuk (tanggal_masuk) VALUES (?)',
      [tanggalMasuk]
    );
    const modulMasukId = insertHeader.insertId;

    const detailValues = items.map((it) => [modulMasukId, it.modulId, it.jumlahMasuk]);
    await connection.query(
      'INSERT INTO detail_modul_masuk (modul_masuk_id, modul_id, jumlah_masuk) VALUES ?',
      [detailValues]
    );

    for (const it of items) {
      const targetModul = modulMap.get(it.modulId);
      const nextStokFisik = Number(targetModul.stok_fisik || 0) + it.jumlahMasuk;
      const nextStatus = computeModulStatus(nextStokFisik, targetModul.stok_reserved);

      await connection.query(
        'UPDATE modul SET stok_fisik = ?, status = ? WHERE id = ?',
        [nextStokFisik, nextStatus, it.modulId]
      );
    }

    await connection.commit();

    const [createdHeaders] = await connection.query(
      `SELECT id, DATE_FORMAT(tanggal_masuk, '%Y-%m-%d') AS tanggal_masuk, created_at
       FROM modul_masuk
       WHERE id = ? LIMIT 1`,
      [modulMasukId]
    );
    const groupedDetails = await fetchDetailsByModulMasukIds(connection, [modulMasukId]);

    return res.status(201).json({
      status: 'success',
      message: 'Berhasil menyimpan. Stok fisik telah diperbarui.',
      data: formatModulMasukHeader(
        createdHeaders[0],
        groupedDetails.get(modulMasukId) || []
      ),
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        // ignore rollback error
      }
    }
    console.error('Create modul masuk error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat menyimpan data modul masuk.',
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};
