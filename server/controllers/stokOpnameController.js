import pool from '../config/database.js';
import { computeModulStatus } from './modulController.js';

const PERIODE_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// Ambil bulan & tahun sekarang (YYYY-MM)
const getCurrentPeriode = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

// Ambil tanggal hari ini untuk database (YYYY-MM-DD)
const getTodayIsoDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Ubah tanggal verifikasi ke format untuk tampilan
const formatVerificationDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

// Validasi dan rapikan data input dari frontend
const buildInputMap = (rawItems) => {
  if (!Array.isArray(rawItems)) return { error: 'Format daftar item stok opname tidak valid.' };

  const inputMap = new Map();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const modulId = Number(raw.modul_id ?? raw.id);
    if (!Number.isInteger(modulId) || modulId <= 0) continue;

    const rawFisik = raw.inputFisik ?? raw.stok_fisik ?? '';
    const isBlank = rawFisik === '' || rawFisik === null || rawFisik === undefined;

    if (!isBlank) {
      const numeric = Number(rawFisik);
      if (!Number.isInteger(numeric) || numeric < 0) {
        return { error: 'Input stok fisik harus berupa angka bulat minimal 0.' };
      }
      inputMap.set(modulId, {
        inputFisik: numeric,
        catatan: raw.catatan ? String(raw.catatan).trim().slice(0, 255) : null,
      });
    } else {
      inputMap.set(modulId, {
        inputFisik: null,
        catatan: raw.catatan ? String(raw.catatan).trim().slice(0, 255) : null,
      });
    }
  }

  return { inputMap };
};

// Ambil data stok opname untuk 1 periode
const loadPeriodData = async (executor, periode) => {
  const [headerRows] = await executor.query(
    `SELECT id, periode, tanggal_opname, status_periode, catatan_penolakan, tanggal_verifikasi
     FROM stok_opname
     WHERE periode = ?
     LIMIT 1`,
    [periode]
  );

  // Jika belum ada stok opname, ambil semua modul dari Data Modul
  if (headerRows.length === 0) {
    const [modulRows] = await executor.query(
      `SELECT m.id AS modul_id, m.judul_modul, m.jenis_id, jm.nama_jenis, m.stok_fisik, m.stok_reserved
       FROM modul m
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       ORDER BY m.id ASC`
    );

    return {
      periode,
      statusPeriode: 'Belum Diinput',
      catatanPenolakan: '',
      tanggalVerifikasi: null,
      items: modulRows.map((row) => ({
        id: row.modul_id,
        modul_id: row.modul_id,
        nama: row.judul_modul,
        kategori: row.nama_jenis,
        jenis_id: row.jenis_id,
        stokSistem: Number(row.stok_fisik ?? 0),
        stokReserved: Number(row.stok_reserved ?? 0),
        inputFisik: '',
        catatan: '',
        status: 'Belum Diinput',
        isLocked: false,
      })),
    };
  }

  const header = headerRows[0];
  const isFinalOrWaiting =
    header.status_periode === 'Menunggu Verifikasi' || header.status_periode === 'Disetujui';

  let itemRows = [];
  if (isFinalOrWaiting) {
    const [rows] = await executor.query(
      `SELECT d.modul_id, m.judul_modul, m.jenis_id, jm.nama_jenis,
              d.stok_sistem, m.stok_reserved, d.stok_fisik, d.status_item, d.catatan
       FROM detail_stok_opname d
       INNER JOIN modul m ON d.modul_id = m.id
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       WHERE d.stok_opname_id = ?
       ORDER BY m.id ASC`,
      [header.id]
    );
    itemRows = rows;
  } else {
    // Saat Draf/Ditolak, ikutkan juga modul baru dari Data Modul
    const [rows] = await executor.query(
      `SELECT m.id AS modul_id, m.judul_modul, m.jenis_id, jm.nama_jenis,
              COALESCE(d.stok_sistem, m.stok_fisik) AS stok_sistem,
              m.stok_reserved,
              d.stok_fisik,
              COALESCE(d.status_item, 'Belum Diinput') AS status_item,
              d.catatan
       FROM modul m
       INNER JOIN jenis_modul jm ON m.jenis_id = jm.id
       LEFT JOIN detail_stok_opname d
         ON d.modul_id = m.id AND d.stok_opname_id = ?
       ORDER BY m.id ASC`,
      [header.id]
    );
    itemRows = rows;
  }

  return {
    periode: header.periode,
    statusPeriode: header.status_periode,
    catatanPenolakan: header.catatan_penolakan || '',
    tanggalVerifikasi: formatVerificationDate(header.tanggal_verifikasi),
    items: itemRows.map((row) => ({
      id: row.modul_id,
      modul_id: row.modul_id,
      nama: row.judul_modul,
      kategori: row.nama_jenis,
      jenis_id: row.jenis_id,
      stokSistem: Number(row.stok_sistem ?? 0),
      stokReserved: Number(row.stok_reserved ?? 0),
      inputFisik: row.stok_fisik !== null && row.stok_fisik !== undefined ? Number(row.stok_fisik) : '',
      catatan: row.catatan || '',
      status: row.status_item || 'Belum Diinput',
      isLocked: row.status_item === 'Disetujui' || header.status_periode === 'Disetujui',
    })),
  };
};

// Ambil data stok opname per periode
export const getStokOpname = async (req, res) => {
  try {
    const rawPeriode = String(req.query.periode ?? '').trim();
    const periode = rawPeriode || getCurrentPeriode();

    if (!PERIODE_REGEX.test(periode)) {
      return res.status(400).json({
        status: 'error',
        message: 'Format periode tidak valid. Gunakan format YYYY-MM.',
      });
    }

    const data = await loadPeriodData(pool, periode);
    return res.json({
      status: 'success',
      data,
    });
  } catch (error) {
    console.error('Get stok opname error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data stok opname.',
    });
  }
};

// Proses simpan draf atau ajukan verifikasi
const processStokOpnameSave = async (req, res, mode) => {
  const periode = String(req.body?.periode ?? '').trim() || getCurrentPeriode();

  if (!PERIODE_REGEX.test(periode)) {
    return res.status(400).json({
      status: 'error',
      message: 'Format periode tidak valid. Gunakan format YYYY-MM.',
    });
  }

  if (periode > getCurrentPeriode()) {
    return res.status(400).json({
      status: 'error',
      message: 'Stok opname tidak dapat dilakukan untuk periode bulan mendatang.',
    });
  }

  const parsed = buildInputMap(req.body?.items);
  if (parsed.error) {
    return res.status(400).json({
      status: 'error',
      message: parsed.error,
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [modulRows] = await connection.query(
      'SELECT id, stok_fisik FROM modul ORDER BY id ASC'
    );
    if (modulRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Belum ada data modul untuk dilakukan stok opname.',
      });
    }

    const [headerRows] = await connection.query(
      'SELECT id, status_periode, catatan_penolakan FROM stok_opname WHERE periode = ? FOR UPDATE',
      [periode]
    );
    const existingHeader = headerRows[0] || null;

    if (
      existingHeader &&
      (existingHeader.status_periode === 'Menunggu Verifikasi' ||
        existingHeader.status_periode === 'Disetujui')
    ) {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        message: 'Stok opname untuk periode ini sudah diajukan atau disetujui.',
      });
    }

    const existingDetailsMap = new Map();
    if (existingHeader) {
      const [detailRows] = await connection.query(
        'SELECT id, modul_id, stok_sistem, stok_fisik, status_item, catatan FROM detail_stok_opname WHERE stok_opname_id = ?',
        [existingHeader.id]
      );
      detailRows.forEach((row) => existingDetailsMap.set(row.modul_id, row));
    }

    // Hitung jumlah modul yang terisi dan modul kosong
    let filledCount = 0;
    let emptyUnlockedCount = 0;

    for (const m of modulRows) {
      const existingDetail = existingDetailsMap.get(m.id);
      if (existingDetail?.status_item === 'Disetujui') {
        filledCount += 1;
        continue;
      }

      const incoming = parsed.inputMap.get(m.id);
      const hasInput = incoming && incoming.inputFisik !== null && incoming.inputFisik !== undefined;
      if (hasInput) {
        filledCount += 1;
      } else {
        emptyUnlockedCount += 1;
      }
    }

    if (mode === 'draft' && filledCount === 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Belum ada stok fisik modul yang diisi untuk disimpan sebagai draf.',
      });
    }

    if (mode === 'submit' && emptyUnlockedCount > 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Semua modul wajib diisi sebelum mengajukan verifikasi.',
      });
    }

    const wasDitolak = existingHeader?.status_periode === 'Ditolak';
    const nextStatusPeriode =
      mode === 'submit'
        ? 'Menunggu Verifikasi'
        : wasDitolak
          ? 'Ditolak'
          : 'Draf';
    const nextCatatanPenolakan =
      mode === 'submit' ? null : (existingHeader?.catatan_penolakan || null);

    let stokOpnameId;
    if (existingHeader) {
      stokOpnameId = existingHeader.id;
      await connection.query(
        `UPDATE stok_opname
         SET tanggal_opname = ?, status_periode = ?, catatan_penolakan = ?, dibuat_oleh = ?
         WHERE id = ?`,
        [getTodayIsoDate(), nextStatusPeriode, nextCatatanPenolakan, req.user.id, stokOpnameId]
      );
    } else {
      const [insertHeader] = await connection.query(
        `INSERT INTO stok_opname (periode, tanggal_opname, status_periode, catatan_penolakan, dibuat_oleh)
         VALUES (?, ?, ?, ?, ?)`,
        [periode, getTodayIsoDate(), nextStatusPeriode, nextCatatanPenolakan, req.user.id]
      );
      stokOpnameId = insertHeader.insertId;
    }

    for (const m of modulRows) {
      const existingDetail = existingDetailsMap.get(m.id);
      // Lewati modul yang sudah disetujui
      if (existingDetail?.status_item === 'Disetujui') {
        continue;
      }

      const incoming = parsed.inputMap.get(m.id);
      const hasInput = incoming && incoming.inputFisik !== null && incoming.inputFisik !== undefined;
      const nextFisik = hasInput ? incoming.inputFisik : null;
      const nextCatatan = incoming?.catatan ?? existingDetail?.catatan ?? null;
      const nextItemStatus =
        mode === 'submit'
          ? 'Menunggu Verifikasi'
          : hasInput
            ? 'Draf'
            : 'Belum Diinput';
      const stokSistem = existingDetail ? Number(existingDetail.stok_sistem) : Number(m.stok_fisik ?? 0);

      if (existingDetail) {
        await connection.query(
          `UPDATE detail_stok_opname
           SET stok_fisik = ?, status_item = ?, catatan = ?
           WHERE id = ?`,
          [nextFisik, nextItemStatus, nextCatatan, existingDetail.id]
        );
      } else {
        await connection.query(
          `INSERT INTO detail_stok_opname (stok_opname_id, modul_id, stok_sistem, stok_fisik, status_item, catatan)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [stokOpnameId, m.id, stokSistem, nextFisik, nextItemStatus, nextCatatan]
        );
      }
    }

    await connection.commit();

    const updatedPeriod = await loadPeriodData(pool, periode);
    const successMessage =
      mode === 'submit'
        ? wasDitolak
          ? 'Revisi stok opname berhasil diajukan ulang!'
          : 'Stok opname berhasil diajukan!'
        : 'Draf berhasil disimpan';

    return res.json({
      status: 'success',
      message: successMessage,
      data: updatedPeriod,
    });
  } catch (error) {
    await connection.rollback();
    console.error(`Stok opname ${mode} error:`, error);
    return res.status(500).json({
      status: 'error',
      message:
        mode === 'submit'
          ? 'Terjadi kesalahan saat mengajukan verifikasi stok opname.'
          : 'Terjadi kesalahan saat menyimpan draf stok opname.',
    });
  } finally {
    connection.release();
  }
};

// Simpan draf stok opname
export const saveStokOpnameDraft = (req, res) => processStokOpnameSave(req, res, 'draft');

// Ajukan verifikasi ke Super Admin
export const submitStokOpname = (req, res) => processStokOpnameSave(req, res, 'submit');

// Verifikasi (Setujui / Tolak) stok opname oleh Super Admin
export const verifyStokOpname = async (req, res) => {
  const periode = String(req.body?.periode ?? '').trim() || getCurrentPeriode();

  if (!PERIODE_REGEX.test(periode)) {
    return res.status(400).json({
      status: 'error',
      message: 'Format periode tidak valid. Gunakan format YYYY-MM.',
    });
  }

  if (periode > getCurrentPeriode()) {
    return res.status(400).json({
      status: 'error',
      message: 'Verifikasi tidak dapat dilakukan untuk periode bulan mendatang.',
    });
  }

  const rawDecisions = req.body?.decisions ?? req.body?.items;
  if (!Array.isArray(rawDecisions) || rawDecisions.length === 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Keputusan verifikasi modul wajib diisi.',
    });
  }

  const decisionMap = new Map();
  for (const entry of rawDecisions) {
    if (!entry || typeof entry !== 'object') continue;
    const modulId = Number(entry.modul_id ?? entry.id);
    const status = String(entry.status ?? '').trim();
    if (!Number.isInteger(modulId) || modulId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'ID modul pada keputusan verifikasi tidak valid.',
      });
    }
    if (status !== 'Disetujui' && status !== 'Ditolak') {
      return res.status(400).json({
        status: 'error',
        message: 'Status verifikasi modul harus Disetujui atau Ditolak.',
      });
    }
    decisionMap.set(modulId, status);
  }

  const catatanPenolakan = String(
    req.body?.catatan_penolakan ?? req.body?.catatanPenolakan ?? ''
  ).trim();

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [headerRows] = await connection.query(
      'SELECT id, status_periode FROM stok_opname WHERE periode = ? FOR UPDATE',
      [periode]
    );
    const header = headerRows[0];

    if (!header || header.status_periode !== 'Menunggu Verifikasi') {
      await connection.rollback();
      return res.status(409).json({
        status: 'error',
        message: 'Stok opname periode ini belum diajukan atau sudah diverifikasi.',
      });
    }

    const [detailRows] = await connection.query(
      `SELECT id, modul_id, stok_sistem, stok_fisik, status_item
       FROM detail_stok_opname
       WHERE stok_opname_id = ?
       FOR UPDATE`,
      [header.id]
    );

    if (detailRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: 'Data detail stok opname untuk periode ini tidak ditemukan.',
      });
    }

    let ditolakCount = 0;
    let belumCount = 0;
    const resolvedItems = [];

    for (const row of detailRows) {
      // Pertahankan item yang sudah Disetujui dari putaran verifikasi sebelumnya
      let nextStatus = row.status_item === 'Disetujui' ? 'Disetujui' : decisionMap.get(row.modul_id);
      if (nextStatus !== 'Disetujui' && nextStatus !== 'Ditolak') {
        belumCount += 1;
        continue;
      }
      if (nextStatus === 'Ditolak') {
        ditolakCount += 1;
      }
      resolvedItems.push({ detail: row, nextStatus });
    }

    if (belumCount > 0) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        message: `Masih ada ${belumCount} modul yang belum diverifikasi.`,
      });
    }

    if (ditolakCount > 0 && !catatanPenolakan) {
      await connection.rollback();
      return res.status(400).json({
        status: 'error',
        field: 'catatan_penolakan',
        message: 'Catatan wajib diisi jika ada modul yang ditolak.',
      });
    }

    for (const item of resolvedItems) {
      await connection.query(
        'UPDATE detail_stok_opname SET status_item = ? WHERE id = ?',
        [item.nextStatus, item.detail.id]
      );
    }

    const nextStatusPeriode = ditolakCount > 0 ? 'Ditolak' : 'Disetujui';
    await connection.query(
      `UPDATE stok_opname
       SET status_periode = ?, catatan_penolakan = ?, diverifikasi_oleh = ?, tanggal_verifikasi = NOW()
       WHERE id = ?`,
      [
        nextStatusPeriode,
        ditolakCount > 0 ? catatanPenolakan.slice(0, 1000) : null,
        req.user.id,
        header.id,
      ]
    );

    // Saat seluruh periode disetujui, sinkronkan stok_fisik dan status pada tabel modul
    if (nextStatusPeriode === 'Disetujui') {
      const modulIds = resolvedItems.map((it) => it.detail.modul_id);
      const [modulRows] = await connection.query(
        'SELECT id, stok_reserved FROM modul WHERE id IN (?) FOR UPDATE',
        [modulIds]
      );
      const modulMap = new Map(modulRows.map((m) => [m.id, m]));

      for (const item of resolvedItems) {
        const targetModul = modulMap.get(item.detail.modul_id);
        if (!targetModul) continue;
        if (item.detail.stok_fisik === null || item.detail.stok_fisik === undefined) continue;

        const nextStokFisik = Math.max(0, Number(item.detail.stok_fisik));
        const nextModulStatus = computeModulStatus(nextStokFisik, targetModul.stok_reserved);
        await connection.query(
          'UPDATE modul SET stok_fisik = ?, status = ? WHERE id = ?',
          [nextStokFisik, nextModulStatus, item.detail.modul_id]
        );
      }
    }

    await connection.commit();

    const updatedPeriod = await loadPeriodData(pool, periode);
    return res.json({
      status: 'success',
      message:
        nextStatusPeriode === 'Disetujui'
          ? 'Hasil stok opname berhasil disetujui dan stok modul telah diperbarui!'
          : 'Hasil verifikasi penolakan berhasil dikirim ke Admin.',
      data: updatedPeriod,
    });
  } catch (error) {
    await connection.rollback();
    console.error('Verify stok opname error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat menyimpan hasil verifikasi stok opname.',
    });
  } finally {
    connection.release();
  }
};

// Cek status pengiriman tidak bisa diubah karena stok opname belum disetujui
export const getShippingLockStatus = async (executor = pool) => {
  const [rows] = await executor.query(
    `SELECT periode, status_periode
     FROM stok_opname
     WHERE status_periode IN ('Draf', 'Menunggu Verifikasi', 'Ditolak')
     ORDER BY periode DESC
     LIMIT 1`
  );

  if (rows.length === 0) {
    return {
      locked: false,
      periode: getCurrentPeriode(),
      statusPeriode: null,
      message: '',
    };
  }

  const active = rows[0];
  let message = `Pengiriman ditahan sementara karena stok opname periode ${active.periode} sedang diproses.`;
  if (active.status_periode === 'Draf') {
    message = `Pengiriman ditahan sementara karena stok opname periode ${active.periode} masih berstatus Draf. Ajukan dan tunggu verifikasi Super Admin terlebih dahulu.`;
  } else if (active.status_periode === 'Menunggu Verifikasi') {
    message = `Pengiriman ditahan sementara karena stok opname periode ${active.periode} sedang Menunggu Verifikasi Super Admin.`;
  } else if (active.status_periode === 'Ditolak') {
    message = `Pengiriman ditahan sementara karena stok opname periode ${active.periode} Ditolak. Admin wajib revisi dan menunggu persetujuan Super Admin sebelum mengirim.`;
  }

  return {
    locked: true,
    periode: active.periode,
    statusPeriode: active.status_periode,
    message,
  };
};

// Cek status tahan pengiriman
export const getShippingLock = async (_req, res) => {
  try {
    const data = await getShippingLockStatus(pool);
    return res.json({
      status: 'success',
      data,
    });
  } catch (error) {
    console.error('Get shipping lock error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memeriksa status stok opname untuk pengiriman.',
    });
  }
};
