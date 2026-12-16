import pool from '../config/database.js';
import { computeModulStatus } from './modulController.js';

const STOK_MENIPIS_THRESHOLD = 5;

const formatLowStockRow = (row) => {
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
    stokFisik,
    stok_fisik: stokFisik,
    stokReserved,
    stok_reserved: stokReserved,
    stok: stokTersedia,
    stokTersedia,
    stok_tersedia: stokTersedia,
    status: row.status || computeModulStatus(stokFisik, stokReserved),
  };
};

// Ambil ringkasan statistik dan daftar modul stok menipis untuk Dashboard
export const getDashboardSummary = async (req, res) => {
  try {
    const [[modulStatsRows], [santriRows], [lowStockRows]] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS total_judul_modul,
                COALESCE(SUM(stok_fisik), 0) AS total_stok_fisik
         FROM modul
         WHERE is_active = 1`
      ),
      pool.query(
        `SELECT COUNT(*) AS total_santri
         FROM users
         WHERE role = 'santri'`
      ),
      pool.query(
        `SELECT m.id, m.judul_modul, m.jenis_id, jm.nama_jenis,
                m.stok_fisik, m.stok_reserved, m.stok_tersedia, m.status
         FROM modul m
         INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
         WHERE m.is_active = 1 AND m.stok_tersedia <= ?
         ORDER BY m.stok_tersedia ASC, m.id ASC`,
        [STOK_MENIPIS_THRESHOLD]
      ),
    ]);

    const modulStats = modulStatsRows[0] || {};
    const santriStats = santriRows[0] || {};

    return res.json({
      status: 'success',
      data: {
        stats: {
          total_judul_modul: Number(modulStats.total_judul_modul ?? 0),
          total_stok_fisik: Number(modulStats.total_stok_fisik ?? 0),
          total_santri: Number(santriStats.total_santri ?? 0),
        },
        low_stock_moduls: lowStockRows.map(formatLowStockRow),
      },
    });
  } catch (error) {
    console.error('Get dashboard summary error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data dashboard.',
    });
  }
};
