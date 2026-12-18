import pool from '../config/database.js';
import { ensurePesananSchema, expireOverdueOrders } from './pesananController.js';

const MAX_PO_QTY = 100;
const MAX_MYSQL_INT = 2147483647;

const parsePositiveId = (rawId) => {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const formatCartRow = (row) => {
  const stokFisik = Number(row.stok_fisik ?? 0);
  const stokReserved = Number(row.stok_reserved ?? 0);
  const stokTersedia =
    row.stok_tersedia !== undefined && row.stok_tersedia !== null
      ? Math.max(0, Number(row.stok_tersedia))
      : Math.max(0, stokFisik - stokReserved);
  const hargaJual = Number(row.harga_jual ?? 0);
  const jumlah = Number(row.jumlah ?? 1);
  const isActive = row.is_active === undefined || row.is_active === null ? true : Boolean(Number(row.is_active));
  const isPo = isActive && stokTersedia === 0;

  return {
    keranjang_id: row.keranjang_id,
    id: row.modul_id,
    modul_id: row.modul_id,
    nama: row.judul_modul,
    judul_modul: row.judul_modul,
    kategori: row.nama_jenis || '',
    nama_jenis: row.nama_jenis || '',
    hargaJual,
    harga_jual: hargaJual,
    cover: row.cover || null,
    stokFisik,
    stokReserved,
    stok: stokTersedia,
    stokTersedia,
    stok_tersedia: stokTersedia,
    isActive,
    is_active: isActive,
    isPo,
    qty: jumlah,
    jumlah,
    subtotal: hargaJual * jumlah,
  };
};

const loadUserCart = async (executor, userId, { lock = false } = {}) => {
  if (lock) {
    await executor.query(
      `SELECT m.id
       FROM modul m
       INNER JOIN keranjang k ON k.modul_id = m.id
       WHERE k.user_id = ?
       ORDER BY m.id ASC
       FOR UPDATE`,
      [userId]
    );
  }
  const [rows] = await executor.query(
    `SELECT k.id AS keranjang_id, k.modul_id, k.jumlah, k.subtotal,
            m.judul_modul, m.harga_jual, m.stok_fisik, m.stok_reserved, m.stok_tersedia, m.cover, m.is_active,
            jm.nama_jenis
     FROM keranjang k
     INNER JOIN modul m ON k.modul_id = m.id
     INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
     WHERE k.user_id = ?
     ORDER BY k.created_at ASC, k.id ASC${lock ? ' FOR UPDATE' : ''}`,
    [userId]
  );

  for (const row of rows) {
    const stokFisik = Number(row.stok_fisik ?? 0);
    const stokReserved = Number(row.stok_reserved ?? 0);
    const stokTersedia =
      row.stok_tersedia !== undefined && row.stok_tersedia !== null
        ? Math.max(0, Number(row.stok_tersedia))
        : Math.max(0, stokFisik - stokReserved);
    const hargaJual = Number(row.harga_jual ?? 0);
    const rawQty = Math.max(1, Number(row.jumlah ?? 1));
    const maxAllowed = stokTersedia === 0 ? MAX_PO_QTY : stokTersedia;
    const adjustedQty = Math.max(1, Math.min(rawQty, maxAllowed));
    const adjustedSubtotal = Math.min(MAX_MYSQL_INT, hargaJual * adjustedQty);

    if (adjustedQty !== Number(row.jumlah) || adjustedSubtotal !== Number(row.subtotal)) {
      await executor.query(
        'UPDATE keranjang SET jumlah = ?, subtotal = ? WHERE id = ?',
        [adjustedQty, adjustedSubtotal, row.keranjang_id]
      );
      row.jumlah = adjustedQty;
      row.subtotal = adjustedSubtotal;
    }
  }

  return rows.map(formatCartRow);
};

const loadUserCartInTx = async (userId) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const items = await loadUserCart(connection, userId, { lock: true });
    await connection.commit();
    return items;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

// Ambil seluruh item keranjang milik santri yang sedang login
export const getKeranjang = async (req, res) => {
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();
    const items = await loadUserCartInTx(req.user.id);
    return res.json({
      status: 'success',
      data: items,
    });
  } catch (error) {
    console.error('Get keranjang error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data keranjang.',
    });
  }
};

// Tambah modul ke keranjang (atau tambah jumlah jika sudah ada)
export const addToKeranjang = async (req, res) => {
  const modulId = parsePositiveId(req.body?.modul_id ?? req.body?.modulId ?? req.body?.id);
  const rawJumlah = req.body?.jumlah ?? req.body?.qty ?? 1;
  const jumlah = Number(rawJumlah);

  if (!modulId) {
    return res.status(400).json({
      status: 'error',
      message: 'ID modul tidak valid.',
    });
  }

  if (!Number.isInteger(jumlah) || jumlah < 1) {
    return res.status(400).json({
      status: 'error',
      message: 'Jumlah modul minimal 1.',
    });
  }

  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [modulRows] = await connection.query(
      'SELECT id, harga_jual, stok_fisik, stok_reserved, stok_tersedia, is_active FROM modul WHERE id = ? LIMIT 1 FOR UPDATE',
      [modulId]
    );
    if (modulRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: 'Modul tidak ditemukan.',
      });
    }

    const modul = modulRows[0];
    if (modul.is_active !== undefined && Number(modul.is_active) === 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Modul sedang nonaktif dan tidak dapat dipesan.',
      });
    }
    const stokTersedia = Math.max(
      0,
      Number(modul.stok_tersedia ?? (Number(modul.stok_fisik ?? 0) - Number(modul.stok_reserved ?? 0)))
    );
    const isPo = stokTersedia === 0;

    const [existingRows] = await connection.query(
      'SELECT id, jumlah FROM keranjang WHERE user_id = ? AND modul_id = ? LIMIT 1 FOR UPDATE',
      [req.user.id, modulId]
    );
    const existing = existingRows[0];
    const nextJumlah = existing ? Number(existing.jumlah) + jumlah : jumlah;

    if (!isPo && nextJumlah > stokTersedia) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Jumlah melebihi sisa stok',
        available_stock: stokTersedia,
      });
    }

    if (isPo && nextJumlah > MAX_PO_QTY) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: `Maksimal pemesanan Pre-Order adalah ${MAX_PO_QTY} per modul.`,
        max_po_qty: MAX_PO_QTY,
      });
    }

    const nextSubtotal = Math.min(MAX_MYSQL_INT, Number(modul.harga_jual ?? 0) * nextJumlah);
    if (existing) {
      await connection.query(
        'UPDATE keranjang SET jumlah = ?, subtotal = ? WHERE id = ?',
        [nextJumlah, nextSubtotal, existing.id]
      );
    } else {
      await connection.query(
        'INSERT INTO keranjang (user_id, modul_id, jumlah, subtotal) VALUES (?, ?, ?, ?)',
        [req.user.id, modulId, nextJumlah, nextSubtotal]
      );
    }

    await connection.commit();

    const items = await loadUserCartInTx(req.user.id);
    return res.status(existing ? 200 : 201).json({
      status: 'success',
      message: isPo
        ? 'Modul Pre-Order ditambahkan ke keranjang'
        : 'Berhasil ditambahkan ke keranjang',
      data: items,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    console.error('Add to keranjang error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menambahkan modul ke keranjang.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Ubah jumlah item modul di keranjang
export const updateKeranjangItem = async (req, res) => {
  const modulId = parsePositiveId(req.params.modulId);
  const rawJumlah = req.body?.jumlah ?? req.body?.qty;
  const jumlah = Number(rawJumlah);

  if (!modulId) {
    return res.status(400).json({
      status: 'error',
      message: 'ID modul tidak valid.',
    });
  }

  if (!Number.isInteger(jumlah) || jumlah < 1) {
    return res.status(400).json({
      status: 'error',
      message: 'Jumlah modul minimal 1.',
    });
  }

  let connection;
  try {
    await ensurePesananSchema();
    await expireOverdueOrders();
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existingRows] = await connection.query(
      'SELECT id FROM keranjang WHERE user_id = ? AND modul_id = ? LIMIT 1 FOR UPDATE',
      [req.user.id, modulId]
    );
    if (existingRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: 'Item keranjang tidak ditemukan.',
      });
    }

    const [modulRows] = await connection.query(
      'SELECT id, harga_jual, stok_fisik, stok_reserved, stok_tersedia, is_active FROM modul WHERE id = ? LIMIT 1 FOR UPDATE',
      [modulId]
    );
    if (modulRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        status: 'error',
        message: 'Modul tidak ditemukan.',
      });
    }

    const modul = modulRows[0];
    if (modul.is_active !== undefined && Number(modul.is_active) === 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Modul sedang nonaktif dan tidak dapat dipesan.',
      });
    }
    const stokTersedia = Math.max(
      0,
      Number(modul.stok_tersedia ?? (Number(modul.stok_fisik ?? 0) - Number(modul.stok_reserved ?? 0)))
    );
    const isPo = stokTersedia === 0;

    if (!isPo && jumlah > stokTersedia) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Jumlah melebihi sisa stok',
        available_stock: stokTersedia,
      });
    }

    if (isPo && jumlah > MAX_PO_QTY) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: `Maksimal pemesanan Pre-Order adalah ${MAX_PO_QTY} per modul.`,
        max_po_qty: MAX_PO_QTY,
      });
    }

    const nextSubtotal = Math.min(MAX_MYSQL_INT, Number(modul.harga_jual ?? 0) * jumlah);
    await connection.query(
      'UPDATE keranjang SET jumlah = ?, subtotal = ? WHERE id = ?',
      [jumlah, nextSubtotal, existingRows[0].id]
    );

    await connection.commit();

    const items = await loadUserCartInTx(req.user.id);
    return res.json({
      status: 'success',
      message: 'Jumlah keranjang diperbarui.',
      data: items,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
      }
    }
    console.error('Update keranjang error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memperbarui jumlah keranjang.',
    });
  } finally {
    if (connection) connection.release();
  }
};

// Hapus satu modul dari keranjang
export const removeKeranjangItem = async (req, res) => {
  const modulId = parsePositiveId(req.params.modulId);
  if (!modulId) {
    return res.status(400).json({
      status: 'error',
      message: 'ID modul tidak valid.',
    });
  }

  try {
    const [result] = await pool.query(
      'DELETE FROM keranjang WHERE user_id = ? AND modul_id = ?',
      [req.user.id, modulId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Item keranjang tidak ditemukan.',
      });
    }

    const items = await loadUserCartInTx(req.user.id);
    return res.json({
      status: 'success',
      message: 'Modul berhasil dihapus dari keranjang',
      data: items,
    });
  } catch (error) {
    console.error('Remove keranjang item error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menghapus modul dari keranjang.',
    });
  }
};

// Hapus item terpilih (atau kosongkan keranjang jika clear_all === true)
export const removeKeranjangBulk = async (req, res) => {
  const rawIds = req.body?.modul_ids ?? req.body?.modulIds;
  const clearAll = req.body?.clear_all === true;

  try {
    if (Array.isArray(rawIds)) {
      const modulIds = rawIds.map(parsePositiveId).filter(Boolean);
      if (modulIds.length === 0) {
        return res.status(400).json({
          status: 'error',
          message: 'Pilih minimal 1 modul yang ingin dihapus.',
        });
      }

      const [result] = await pool.query(
        'DELETE FROM keranjang WHERE user_id = ? AND modul_id IN (?)',
        [req.user.id, modulIds]
      );

      const items = await loadUserCartInTx(req.user.id);
      return res.json({
        status: 'success',
        message: `${result.affectedRows} modul terpilih dihapus dari keranjang`,
        data: items,
      });
    }

    if (!clearAll) {
      return res.status(400).json({
        status: 'error',
        message: 'Pilih minimal 1 modul yang ingin dihapus.',
      });
    }

    await pool.query('DELETE FROM keranjang WHERE user_id = ?', [req.user.id]);
    return res.json({
      status: 'success',
      message: 'Keranjang berhasil dikosongkan.',
      data: [],
    });
  } catch (error) {
    console.error('Remove keranjang bulk error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal menghapus item keranjang.',
    });
  }
};
