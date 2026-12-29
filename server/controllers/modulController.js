import pool from '../config/database.js';
import { removeLocalUploadFile } from '../middlewares/uploadMiddleware.js';
import { ensurePesananSchema, expireOverdueOrders } from './pesananController.js';

const MAX_JUDUL_LENGTH = 150;
const MIN_PRICE_RUPIAH = 1000;
const MAX_INT_VALUE = 2147483647;
const STOK_MENIPIS_THRESHOLD = 5;

// Pastikan kolom is_active tersedia di tabel modul
let modulActiveColumnChecked = false;
const ensureModulActiveColumn = async () => {
  if (modulActiveColumnChecked) return;
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'modul' AND COLUMN_NAME = 'is_active'`
    );
    if (cols.length === 0) {
      await pool.query(
        'ALTER TABLE modul ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER cover'
      );
    }
    modulActiveColumnChecked = true;
  } catch (err) {
    console.error('Ensure modul.is_active column error:', err);
  }
};

const parsePositiveId = (rawId) => {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Mengubah status stok modul
export const computeModulStatus = (stokFisik, stokReserved = 0) => {
  const tersedia = Math.max(0, Number(stokFisik || 0) - Number(stokReserved || 0));
  if (tersedia === 0) return 'Habis';
  if (tersedia <= STOK_MENIPIS_THRESHOLD) return 'Stok Menipis';
  return 'Tersedia';
};

// Merapikan satu baris data modul dari database untuk respons API
const formatModulRow = (row) => {
  const stokFisik = Number(row.stok_fisik ?? 0);
  const stokReserved = Number(row.stok_reserved ?? 0);
  const stokTersedia = row.stok_tersedia !== undefined && row.stok_tersedia !== null
    ? Number(row.stok_tersedia)
    : Math.max(0, stokFisik - stokReserved);

  return {
    id: row.id,
    nama: row.judul_modul,
    judul_modul: row.judul_modul,
    jenis_id: row.jenis_id,
    kategori: row.nama_jenis || '',
    nama_jenis: row.nama_jenis || '',
    hpp: Number(row.hpp ?? 0),
    hargaJual: Number(row.harga_jual ?? 0),
    harga_jual: Number(row.harga_jual ?? 0),
    stokFisik,
    stok_fisik: stokFisik,
    stokReserved,
    stok_reserved: stokReserved,
    stok: stokFisik,
    stokTersedia,
    stok_tersedia: stokTersedia,
    status: row.status,
    cover: row.cover || null,
    isActive: row.is_active === undefined || row.is_active === null ? true : Boolean(Number(row.is_active)),
    is_active: row.is_active === undefined || row.is_active === null ? true : Boolean(Number(row.is_active)),
    created_at: row.created_at,
  };
};

// Validasi seluruh field modul
const validateModulPayload = (body = {}, { requireStok = true } = {}) => {
  const judulModul = String(body.judul_modul ?? body.nama ?? '').trim();
  const jenisId = parsePositiveId(body.jenis_id ?? body.jenisId);
  const rawHpp = body.hpp;
  const rawHargaJual = body.harga_jual ?? body.hargaJual;
  const rawStok = body.stok_fisik ?? body.stok;

  if (!judulModul) {
    return { field: 'nama', message: 'Judul modul wajib diisi' };
  }
  if (judulModul.length > MAX_JUDUL_LENGTH) {
    return { field: 'nama', message: `Judul modul maksimal ${MAX_JUDUL_LENGTH} karakter.` };
  }
  if (!jenisId) {
    return { field: 'kategori', message: 'Jenis modul wajib dipilih.' };
  }

  const hpp = Number(rawHpp);
  if (rawHpp === undefined || rawHpp === null || String(rawHpp).trim() === '') {
    return { field: 'hpp', message: 'HPP wajib diisi' };
  }
  if (!Number.isInteger(hpp) || hpp < MIN_PRICE_RUPIAH || hpp > MAX_INT_VALUE) {
    return { field: 'hpp', message: 'Nominal rupiah tidak valid atau melebihi batas maksimal (2.147.483.647).' };
  }

  const hargaJual = Number(rawHargaJual);
  if (rawHargaJual === undefined || rawHargaJual === null || String(rawHargaJual).trim() === '') {
    return { field: 'hargaJual', message: 'Harga jual wajib diisi' };
  }
  if (!Number.isInteger(hargaJual) || hargaJual < MIN_PRICE_RUPIAH || hargaJual > MAX_INT_VALUE) {
    return { field: 'hargaJual', message: 'Nominal rupiah tidak valid atau melebihi batas maksimal (2.147.483.647).' };
  }

  let stokFisik = 0;
  if (requireStok) {
    stokFisik = Number(rawStok);
    if (rawStok === undefined || rawStok === null || String(rawStok).trim() === '') {
      return { field: 'stok', message: 'Stok modul wajib diisi' };
    }
    if (!Number.isInteger(stokFisik) || stokFisik < 0 || stokFisik > MAX_INT_VALUE) {
      return { field: 'stok', message: 'Stok modul harus berupa bilangan bulat antara 0 hingga 2.147.483.647.' };
    }
  }

  return {
    data: {
      judulModul,
      jenisId,
      hpp,
      hargaJual,
      stokFisik,
    },
  };
};

// Ambil semua data modul
export const getAllModul = async (req, res) => {
  try {
    await ensureModulActiveColumn();
    await ensurePesananSchema();
    await expireOverdueOrders();
    const search = String(req.query.search ?? '').trim();
    const jenisId = parsePositiveId(req.query.jenis_id);
    const status = String(req.query.status ?? '').trim();
    const onlyActive =
      req.user?.role === 'santri' ||
      String(req.query.only_active ?? '').toLowerCase() === 'true';

    let query = `
      SELECT m.id, m.judul_modul, m.jenis_id, jm.nama_jenis,
             m.hpp, m.harga_jual, m.stok_fisik, m.stok_reserved,
             m.stok_tersedia, m.status, m.cover, m.is_active, m.created_at
      FROM modul m
      INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
      WHERE 1=1
    `;
    const params = [];

    if (onlyActive) {
      query += ' AND m.is_active = 1';
    }
    if (search) {
      query += ' AND m.judul_modul LIKE ?';
      params.push(`%${search}%`);
    }
    if (jenisId) {
      query += ' AND m.jenis_id = ?';
      params.push(jenisId);
    }
    if (status === 'Nonaktif') {
      query += ' AND m.is_active = 0';
    } else if (status && ['Tersedia', 'Stok Menipis', 'Habis'].includes(status)) {
      query += ' AND m.is_active = 1 AND m.status = ?';
      params.push(status);
    }

    query += ' ORDER BY m.id ASC';

    const [rows] = await pool.query(query, params);
    return res.json({
      status: 'success',
      data: rows.map(formatModulRow),
    });
  } catch (error) {
    console.error('Get all modul error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data modul.',
    });
  }
};

// Ambil detail satu modul berdasarkan ID
export const getModulById = async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID modul tidak valid.',
      });
    }

    await ensureModulActiveColumn();
    await ensurePesananSchema();
    await expireOverdueOrders();
    const isSantri = req.user?.role === 'santri';
    const [rows] = await pool.query(
      `SELECT m.id, m.judul_modul, m.jenis_id, jm.nama_jenis,
              m.hpp, m.harga_jual, m.stok_fisik, m.stok_reserved,
              m.stok_tersedia, m.status, m.cover, m.is_active, m.created_at
       FROM modul m
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       WHERE m.id = ?${isSantri ? ' AND m.is_active = 1' : ''} LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Data modul tidak ditemukan.',
      });
    }

    return res.json({
      status: 'success',
      data: formatModulRow(rows[0]),
    });
  } catch (error) {
    console.error('Get modul by id error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil detail modul.',
    });
  }
};

// Tambah data modul
export const createModul = async (req, res) => {
  const uploadedCoverPath = req.file ? `/uploads/modul/${req.file.filename}` : null;

  try {
    const validation = validateModulPayload(req.body);
    if (validation.message) {
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(400).json({
        status: 'error',
        field: validation.field,
        message: validation.message,
      });
    }

    const coverPath = uploadedCoverPath || (req.body.cover ? String(req.body.cover).trim() : null);
    if (!coverPath) {
      return res.status(400).json({
        status: 'error',
        field: 'cover',
        message: 'Foto modul wajib diunggah',
      });
    }

    const { judulModul, jenisId, hpp, hargaJual, stokFisik } = validation.data;

    const [jenisRows] = await pool.query('SELECT id FROM jenis_modul WHERE id = ? LIMIT 1', [jenisId]);
    if (jenisRows.length === 0) {
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(400).json({
        status: 'error',
        field: 'kategori',
        message: 'Jenis modul yang dipilih tidak ditemukan.',
      });
    }

    // Validasi judul modul yang sudah digunakan
    const [existing] = await pool.query(
      'SELECT id FROM modul WHERE LOWER(judul_modul) = LOWER(?) LIMIT 1',
      [judulModul]
    );
    if (existing.length > 0) {
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(409).json({
        status: 'error',
        field: 'nama',
        message: 'Judul modul sudah digunakan.',
      });
    }

    const status = computeModulStatus(stokFisik, 0);

    // Simpan data modul baru ke database
    const [result] = await pool.query(
      `INSERT INTO modul (judul_modul, jenis_id, hpp, harga_jual, stok_fisik, stok_reserved, status, cover)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      [judulModul, jenisId, hpp, hargaJual, stokFisik, status, coverPath]
    );

    const [createdRows] = await pool.query(
      `SELECT m.id, m.judul_modul, m.jenis_id, jm.nama_jenis,
              m.hpp, m.harga_jual, m.stok_fisik, m.stok_reserved,
              m.stok_tersedia, m.status, m.cover, m.is_active, m.created_at
       FROM modul m
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       WHERE m.id = ? LIMIT 1`,
      [result.insertId]
    );

    return res.status(201).json({
      status: 'success',
      message: 'Modul berhasil ditambahkan!',
      data: formatModulRow(createdRows[0]),
    });
  } catch (error) {
    removeLocalUploadFile(uploadedCoverPath);
    console.error('Create modul error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat menambahkan modul.',
    });
  }
};

// Ubah data modul
export const updateModul = async (req, res) => {
  const uploadedCoverPath = req.file ? `/uploads/modul/${req.file.filename}` : null;

  let connection;
  try {
    await ensureModulActiveColumn();
    const id = parsePositiveId(req.params.id);
    if (!id) {
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(400).json({
        status: 'error',
        message: 'ID modul tidak valid.',
      });
    }

    const validation = validateModulPayload(req.body, { requireStok: false });
    if (validation.message) {
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(400).json({
        status: 'error',
        field: validation.field,
        message: validation.message,
      });
    }

    const { judulModul, jenisId, hpp, hargaJual } = validation.data;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Kunci baris modul selama transaksi agar aman dari bentrok proses lain
    const [targetRows] = await connection.query(
      'SELECT id, stok_fisik, stok_reserved, cover FROM modul WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (targetRows.length === 0) {
      await connection.rollback();
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(404).json({
        status: 'error',
        message: 'Data modul tidak ditemukan.',
      });
    }

    const existingModul = targetRows[0];
    const stokFisik = Number(existingModul.stok_fisik ?? 0);
    const stokReserved = Number(existingModul.stok_reserved || 0);

    const [jenisRows] = await connection.query('SELECT id FROM jenis_modul WHERE id = ? LIMIT 1', [jenisId]);
    if (jenisRows.length === 0) {
      await connection.rollback();
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(400).json({
        status: 'error',
        field: 'kategori',
        message: 'Jenis modul yang dipilih tidak ditemukan.',
      });
    }

    const [duplicateRows] = await connection.query(
      'SELECT id FROM modul WHERE LOWER(judul_modul) = LOWER(?) AND id != ? LIMIT 1',
      [judulModul, id]
    );
    if (duplicateRows.length > 0) {
      await connection.rollback();
      removeLocalUploadFile(uploadedCoverPath);
      return res.status(409).json({
        status: 'error',
        field: 'nama',
        message: 'Judul modul sudah digunakan.',
      });
    }

    const nextCover = uploadedCoverPath || existingModul.cover;
    if (!nextCover) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        field: 'cover',
        message: 'Foto modul wajib diunggah',
      });
    }

    const status = computeModulStatus(stokFisik, stokReserved);

    // Stok fisik tidak diubah dari form Edit Modul
    await connection.query(
      `UPDATE modul
       SET judul_modul = ?, jenis_id = ?, hpp = ?, harga_jual = ?, status = ?, cover = ?
       WHERE id = ?`,
      [judulModul, jenisId, hpp, hargaJual, status, nextCover, id]
    );

    // Sinkronkan subtotal di keranjang santri dengan harga jual terbaru
    await connection.query(
      `UPDATE keranjang
       SET subtotal = LEAST(2147483647, CAST(jumlah AS UNSIGNED) * CAST(? AS UNSIGNED))
       WHERE modul_id = ?`,
      [hargaJual, id]
    );

    await connection.commit();

    // Hapus file cover lama jika diganti dengan gambar baru
    if (uploadedCoverPath && existingModul.cover && existingModul.cover !== uploadedCoverPath) {
      removeLocalUploadFile(existingModul.cover);
    }

    const [updatedRows] = await pool.query(
      `SELECT m.id, m.judul_modul, m.jenis_id, jm.nama_jenis,
              m.hpp, m.harga_jual, m.stok_fisik, m.stok_reserved,
              m.stok_tersedia, m.status, m.cover, m.is_active, m.created_at
       FROM modul m
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       WHERE m.id = ? LIMIT 1`,
      [id]
    );

    return res.json({
      status: 'success',
      message: 'Modul berhasil diperbarui!',
      data: formatModulRow(updatedRows[0]),
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    removeLocalUploadFile(uploadedCoverPath);
    console.error('Update modul error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memperbarui modul.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Hapus modul
export const deleteModul = async (req, res) => {
  let connection;
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID modul tidak valid.',
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Kunci baris modul selama transaksi agar aman dari bentrok proses lain
    const [targetRows] = await connection.query(
      'SELECT id, cover FROM modul WHERE id = ? LIMIT 1 FOR UPDATE',
      [id]
    );
    if (targetRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: 'Data modul tidak ditemukan.',
      });
    }

    // Validasi modul dihapus belum ada di detail pesanan
    const [orderRefRows] = await connection.query(
      'SELECT COUNT(*) AS total FROM detail_pesanan WHERE modul_id = ?',
      [id]
    );
    if (orderRefRows[0].total > 0) {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        message: 'Modul tidak dapat dihapus karena sudah tercatat dalam riwayat pesanan.',
      });
    }

    // Validasi modul belum tercatat dalam riwayat stok opname
    const [opnameRefRows] = await connection.query(
      'SELECT COUNT(*) AS total FROM detail_stok_opname WHERE modul_id = ?',
      [id]
    );
    if (opnameRefRows[0].total > 0) {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        message: 'Modul tidak dapat dihapus karena sudah tercatat dalam riwayat stok opname.',
      });
    }

    // Validasi modul belum tercatat dalam riwayat modul masuk
    const [modulMasukRefRows] = await connection.query(
      'SELECT COUNT(*) AS total FROM detail_modul_masuk WHERE modul_id = ?',
      [id]
    );
    if (modulMasukRefRows[0].total > 0) {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        message: 'Modul tidak dapat dihapus karena sudah tercatat dalam riwayat modul masuk. Gunakan fitur nonaktifkan modul.',
      });
    }

    await connection.query('DELETE FROM modul WHERE id = ?', [id]);
    await connection.commit();
    removeLocalUploadFile(targetRows[0].cover);

    return res.json({
      status: 'success',
      message: 'Modul berhasil dihapus!',
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    console.error('Delete modul error:', error);
    if (error.errno === 1451 || error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        status: 'error',
        message: 'Modul tidak dapat dihapus karena masih terkait dengan data lain.',
      });
    }
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat menghapus modul.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Nonaktifkan atau aktifkan kembali modul
export const toggleModulStatus = async (req, res) => {
  try {
    await ensureModulActiveColumn();
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID modul tidak valid.',
      });
    }

    const [rows] = await pool.query(
      'SELECT id, is_active FROM modul WHERE id = ? LIMIT 1',
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Data modul tidak ditemukan.',
      });
    }

    const currentActive = Boolean(Number(rows[0].is_active ?? 1));
    const nextActive =
      typeof req.body?.is_active === 'boolean' ? req.body.is_active : !currentActive;

    await pool.query('UPDATE modul SET is_active = ? WHERE id = ?', [nextActive ? 1 : 0, id]);

    const [updatedRows] = await pool.query(
      `SELECT m.id, m.judul_modul, m.jenis_id, jm.nama_jenis,
              m.hpp, m.harga_jual, m.stok_fisik, m.stok_reserved,
              m.stok_tersedia, m.status, m.cover, m.is_active, m.created_at
       FROM modul m
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       WHERE m.id = ? LIMIT 1`,
      [id]
    );

    return res.json({
      status: 'success',
      message: nextActive ? 'Modul berhasil diaktifkan kembali!' : 'Modul berhasil dinonaktifkan!',
      data: formatModulRow(updatedRows[0]),
    });
  } catch (error) {
    console.error('Toggle modul status error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat mengubah status modul.',
    });
  }
};
