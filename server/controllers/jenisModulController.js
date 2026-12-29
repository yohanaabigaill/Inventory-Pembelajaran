import pool from '../config/database.js';

const MAX_NAMA_LENGTH = 100;

// Mengubah input ID menjadi angka dan memastikan nilainya bilangan bulat positif
const parsePositiveId = (rawId) => {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const extractNamaJenis = (body = {}) => {
  const raw = body.nama_jenis ?? body.nama ?? '';
  return String(raw).trim();
};

const formatJenisRow = (row) => ({
  id: row.id,
  nama: row.nama_jenis,
  nama_jenis: row.nama_jenis,
  created_at: row.created_at,
});

// Validasi nama jenis modul tidak boleh kosong dan tidak melebihi batas karakter
const validateNamaJenis = (namaJenis) => {
  if (!namaJenis) {
    return 'Nama jenis modul wajib diisi';
  }
  if (namaJenis.length > MAX_NAMA_LENGTH) {
    return `Nama jenis modul maksimal ${MAX_NAMA_LENGTH} karakter.`;
  }
  return null;
};

// Ambil semua data jenis modul
export const getAllJenisModul = async (req, res) => {
  try {
    const search = String(req.query.search ?? '').trim();

    let query = 'SELECT id, nama_jenis, created_at FROM jenis_modul';
    const params = [];

    if (search) {
      query += ' WHERE nama_jenis LIKE ?';
      params.push(`%${search}%`);
    }

    query += ' ORDER BY id ASC';
    const [rows] = await pool.query(query, params);
    return res.json({
      status: 'success',
      data: rows.map(formatJenisRow),
    });
  } catch (error) {
    console.error('Get all jenis modul error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data jenis modul.',
    });
  }
};

// Ambil detail satu jenis modul berdasarkan ID
export const getJenisModulById = async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID jenis modul tidak valid.',
      });
    }

    const [rows] = await pool.query(
      'SELECT id, nama_jenis, created_at FROM jenis_modul WHERE id = ? LIMIT 1',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Jenis modul tidak ditemukan.',
      });
    }

    return res.json({
      status: 'success',
      data: formatJenisRow(rows[0]),
    });
  } catch (error) {
    console.error('Get jenis modul by id error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil detail jenis modul.',
    });
  }
};

// Tambah jenis modul baru
export const createJenisModul = async (req, res) => {
  try {
    const namaJenis = extractNamaJenis(req.body);
    const validationError = validateNamaJenis(namaJenis);
    if (validationError) {
      return res.status(400).json({
        status: 'error',
        field: 'nama',
        message: validationError,
      });
    }

    // Validasi jenis modul sudah digunakan
    const [existing] = await pool.query(
      'SELECT id FROM jenis_modul WHERE LOWER(nama_jenis) = LOWER(?) LIMIT 1',
      [namaJenis]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        status: 'error',
        field: 'nama',
        message: 'Nama jenis modul sudah digunakan.',
      });
    }

    // Simpan jenis modul baru ke database
    const [result] = await pool.query(
      'INSERT INTO jenis_modul (nama_jenis) VALUES (?)',
      [namaJenis]
    );

    const [createdRows] = await pool.query(
      'SELECT id, nama_jenis, created_at FROM jenis_modul WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    return res.status(201).json({
      status: 'success',
      message: 'Jenis modul berhasil ditambahkan!',
      data: formatJenisRow(createdRows[0]),
    });
  } catch (error) {
    console.error('Create jenis modul error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        status: 'error',
        field: 'nama',
        message: 'Nama jenis modul sudah digunakan.',
      });
    }
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat menambahkan jenis modul.',
    });
  }
};

// Ubah nama jenis modul
export const updateJenisModul = async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID jenis modul tidak valid.',
      });
    }

    const namaJenis = extractNamaJenis(req.body);
    const validationError = validateNamaJenis(namaJenis);
    if (validationError) {
      return res.status(400).json({
        status: 'error',
        field: 'nama',
        message: validationError,
      });
    }

    // Pastikan data yang akan diubah ada di database
    const [targetRows] = await pool.query(
      'SELECT id FROM jenis_modul WHERE id = ? LIMIT 1',
      [id]
    );

    if (targetRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Jenis modul tidak ditemukan.',
      });
    }

    // Validasi jenis modul sudah digunakan
    const [duplicateRows] = await pool.query(
      'SELECT id FROM jenis_modul WHERE LOWER(nama_jenis) = LOWER(?) AND id != ? LIMIT 1',
      [namaJenis, id]
    );

    if (duplicateRows.length > 0) {
      return res.status(409).json({
        status: 'error',
        field: 'nama',
        message: 'Nama jenis modul sudah digunakan.',
      });
    }

    // Simpan perubahan nama jenis modul ke database
    await pool.query('UPDATE jenis_modul SET nama_jenis = ? WHERE id = ?', [namaJenis, id]);

    const [updatedRows] = await pool.query(
      'SELECT id, nama_jenis, created_at FROM jenis_modul WHERE id = ? LIMIT 1',
      [id]
    );

    return res.json({
      status: 'success',
      message: 'Jenis modul berhasil diperbarui!',
      data: formatJenisRow(updatedRows[0]),
    });
  } catch (error) {
    console.error('Update jenis modul error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        status: 'error',
        field: 'nama',
        message: 'Nama jenis modul sudah digunakan.',
      });
    }
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memperbarui jenis modul.',
    });
  }
};

// Hapus jenis modul
export const deleteJenisModul = async (req, res) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      return res.status(400).json({
        status: 'error',
        message: 'ID jenis modul tidak valid.',
      });
    }

    // Pastikan data yang akan dihapus ada di database
    const [targetRows] = await pool.query(
      'SELECT id FROM jenis_modul WHERE id = ? LIMIT 1',
      [id]
    );

    if (targetRows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Jenis modul tidak ditemukan.',
      });
    }

    // Validasi hapus jenis modul belum dipakai di tabel modul
    const [usedRows] = await pool.query(
      'SELECT COUNT(*) AS total FROM modul WHERE jenis_id = ?',
      [id]
    );

    if (usedRows[0].total > 0) {
      return res.status(409).json({
        status: 'error',
        message: 'Jenis modul tidak dapat dihapus karena masih digunakan oleh data modul.',
      });
    }

    // Hapus data jenis modul dari database
    await pool.query('DELETE FROM jenis_modul WHERE id = ?', [id]);

    return res.json({
      status: 'success',
      message: 'Jenis modul berhasil dihapus!',
    });
  } catch (error) {
    console.error('Delete jenis modul error:', error);
    if (error.errno === 1451 || error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({
        status: 'error',
        message: 'Jenis modul tidak dapat dihapus karena masih digunakan oleh data modul.',
      });
    }
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat menghapus jenis modul.',
    });
  }
};
