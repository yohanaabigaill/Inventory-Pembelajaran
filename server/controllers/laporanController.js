import XLSX from 'xlsx-js-style';
import pool from '../config/database.js';

const VALID_REPORT_TYPES = new Set([
  'stok_card',
  'stok_balance',
  'belum_dikirim',
  'sudah_dikirim',
  'modul_masuk',
  'modul_keluar',
]);

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

// Helper format tanggal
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

const formatTanggalIndo = (isoDate) => {
  if (!isoDate || !ISO_DATE_REGEX.test(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${BULAN_INDO[m - 1] || ''} ${y}`;
};

const formatTanggalSingkat = (isoDate) => {
  if (!isoDate || !ISO_DATE_REGEX.test(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
};

// Judul dan subjudul banner laporan
const buildBannerTitle = (type) => {
  switch (type) {
    case 'stok_card':
      return 'Laporan Stok Card';
    case 'stok_balance':
      return 'Laporan Stok Balance';
    case 'belum_dikirim':
      return 'Laporan Customer Belum Dikirim';
    case 'sudah_dikirim':
      return 'Laporan Customer Sudah Dikirim';
    case 'modul_masuk':
      return 'Laporan Modul Masuk';
    case 'modul_keluar':
      return 'Laporan Modul Keluar';
    default:
      return 'Laporan Stok';
  }
};

const buildBannerSubtitle = (type, startDate, endDate, singleDate) => {
  if (type === 'stok_balance') {
    const effectiveDate = singleDate || formatLocalIsoDate(new Date());
    return `Per Tanggal ${formatTanggalIndo(effectiveDate)}`;
  }
  if (!startDate && !endDate) return 'Semua Periode';
  if (startDate && !endDate) return `Mulai ${formatTanggalIndo(startDate)}`;
  if (!startDate && endDate) return `Sampai ${formatTanggalIndo(endDate)}`;
  return `Periode ${formatTanggalIndo(startDate)} - ${formatTanggalIndo(endDate)}`;
};

const parseModulFilter = (raw) => {
  if (!raw) return [];
  const items = Array.isArray(raw)
    ? raw
    : String(raw)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  if (items.includes('ALL')) return [];
  return items;
};

// Ambil seluruh mutasi stok (modul masuk, pesanan dikirim, dan stok opname disetujui)
const fetchAllStockMutations = async () => {
  // Modul masuk dari supplier (dipakai di Stok Card & Laporan Modul Masuk)
  const [masukRows] = await pool.query(
    `SELECT dmm.modul_id,
            mm.id AS detail_id,
            DATE_FORMAT(mm.tanggal_masuk, '%Y-%m-%d') AS tanggal,
            mm.created_at AS sort_time,
            'MASUK' AS tipe,
            'Modul masuk' AS keterangan,
            dmm.jumlah_masuk AS qty_masuk,
            0 AS qty_keluar
     FROM detail_modul_masuk dmm
     INNER JOIN modul_masuk mm ON dmm.modul_masuk_id = mm.id`
  );

  // Modul keluar: pesanan berstatus Dikirim/Selesai
  const [keluarRows] = await pool.query(
    `SELECT dp.modul_id,
            dp.id AS detail_id,
            DATE_FORMAT(COALESCE(p.tanggal_kirim, p.created_at), '%Y-%m-%d') AS tanggal,
            p.created_at AS sort_time,
            'KELUAR' AS tipe,
            CONCAT('Pesanan ', p.nama_penerima) AS keterangan,
            0 AS qty_masuk,
            dp.jumlah AS qty_keluar
     FROM detail_pesanan dp
     INNER JOIN pesanan p ON dp.pesanan_id = p.id
     WHERE p.status_pengiriman IN ('Dikirim', 'Selesai')
       AND p.status_pembayaran NOT IN ('Dibatalkan', 'Ditolak', 'Kedaluwarsa')`
  );

  // Penyesuaian stok opname yang sudah disetujui
  const [opnameRows] = await pool.query(
    `SELECT dso.modul_id,
            dso.id AS detail_id,
            DATE_FORMAT(
              COALESCE(
                LAST_DAY(STR_TO_DATE(CONCAT(so.periode, '-01'), '%Y-%m-%d')),
                so.tanggal_verifikasi,
                so.tanggal_opname
              ),
              '%Y-%m-%d'
            ) AS tanggal,
            COALESCE(so.tanggal_verifikasi, so.created_at) AS sort_time,
            'OPNAME' AS tipe,
            CONCAT('Stok opname (', COALESCE(so.periode, ''), ')') AS keterangan,
            CASE WHEN (COALESCE(dso.stok_fisik, dso.stok_sistem) - dso.stok_sistem) > 0
                 THEN (COALESCE(dso.stok_fisik, dso.stok_sistem) - dso.stok_sistem)
                 ELSE 0 END AS qty_masuk,
            CASE WHEN (COALESCE(dso.stok_fisik, dso.stok_sistem) - dso.stok_sistem) < 0
                 THEN ABS(COALESCE(dso.stok_fisik, dso.stok_sistem) - dso.stok_sistem)
                 ELSE 0 END AS qty_keluar
     FROM detail_stok_opname dso
     INNER JOIN stok_opname so ON dso.stok_opname_id = so.id
     WHERE so.status_periode = 'Disetujui'`
  );

  // Pada hari yang sama, urutkan MASUK lebih dulu sebelum KELUAR, lalu OPNAME
  const TYPE_ORDER = { MASUK: 1, KELUAR: 2, OPNAME: 3 };
  return [...masukRows, ...keluarRows, ...opnameRows].sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal > b.tanggal ? 1 : -1;
    const orderDiff = (TYPE_ORDER[a.tipe] || 9) - (TYPE_ORDER[b.tipe] || 9);
    if (orderDiff !== 0) return orderDiff;
    const timeDiff = new Date(a.sort_time).getTime() - new Date(b.sort_time).getTime();
    if (timeDiff !== 0) return timeDiff;
    return Number(a.detail_id || 0) - Number(b.detail_id || 0);
  });
};

// Data untuk salah satu dari 6 jenis laporan
const buildReportPayload = async ({ type, startDate, endDate, singleDate, modulFilter }) => {
  const [modulRows] = await pool.query(
    `SELECT id, judul_modul, stok_fisik, is_active
     FROM modul
     ORDER BY id ASC`
  );

  const isModulActive = (m) => Number(m.is_active ?? 1) === 1;
  const formatModulName = (m) => (isModulActive(m) ? m.judul_modul : `${m.judul_modul} (Nonaktif)`);

  const modulOptions = modulRows
    .filter(isModulActive)
    .map((m) => ({
      id: m.id,
      nama: m.judul_modul,
    }));

  const targetModuls =
    modulFilter.length > 0
      ? modulRows.filter(
          (m) => modulFilter.includes(m.judul_modul) || modulFilter.includes(String(m.id))
        )
      : modulRows;

  // 1. STOK CARD
  if (type === 'stok_card') {
    const mutations = await fetchAllStockMutations();
    const mutByModul = new Map();
    for (const mut of mutations) {
      if (!mutByModul.has(mut.modul_id)) mutByModul.set(mut.modul_id, []);
      mutByModul.get(mut.modul_id).push(mut);
    }

    const data = targetModuls
      .map((m) => {
        const allMut = mutByModul.get(m.id) || [];
        const currentFisik = Number(m.stok_fisik ?? 0);

        // Hitung stok awal tepat sebelum startDate dari stok_fisik saat ini
        const netFromStart = allMut
          .filter((t) => !startDate || t.tanggal >= startDate)
          .reduce((sum, t) => sum + Number(t.qty_masuk || 0) - Number(t.qty_keluar || 0), 0);
        const stokAwal = currentFisik - netFromStart;
        const periodMut = allMut.filter(
          (t) => (!startDate || t.tanggal >= startDate) && (!endDate || t.tanggal <= endDate)
        );

        let runningSaldo = stokAwal;
        const rows = periodMut.map((t) => {
          const masuk = Number(t.qty_masuk || 0) > 0 ? Number(t.qty_masuk) : null;
          const keluar = Number(t.qty_keluar || 0) > 0 ? Number(t.qty_keluar) : null;
          runningSaldo = runningSaldo + (masuk || 0) - (keluar || 0);
          return {
            tanggal: t.tanggal,
            keterangan: t.keterangan,
            masuk,
            keluar,
            saldo: runningSaldo,
          };
        });

        // Sembunyikan modul nonaktif jika tidak memiliki riwayat mutasi pada periode ini
        if (!isModulActive(m) && rows.length === 0) {
          return null;
        }

        return {
          id: m.id,
          namaModul: formatModulName(m),
          stokAwal,
          rows,
        };
      })
      .filter(Boolean);

    return { data, modulOptions };
  }

  // 2. STOK BALANCE
  if (type === 'stok_balance') {
    const targetDate = singleDate || formatLocalIsoDate(new Date());
    const mutations = await fetchAllStockMutations();
    const netAfterByModul = new Map();

    for (const mut of mutations) {
      if (mut.tanggal > targetDate) {
        const prev = netAfterByModul.get(mut.modul_id) || 0;
        netAfterByModul.set(
          mut.modul_id,
          prev + Number(mut.qty_masuk || 0) - Number(mut.qty_keluar || 0)
        );
      }
    }

    const data = targetModuls
      .map((m) => {
        const currentFisik = Number(m.stok_fisik ?? 0);
        const netAfter = netAfterByModul.get(m.id) || 0;
        // Hitung mundur stok pada tanggal target dari stok fisik saat ini
        const stokAkhir = currentFisik - netAfter;
        // Sembunyikan modul nonaktif jika stok akhirnya sudah 0
        if (!isModulActive(m) && stokAkhir === 0) {
          return null;
        }
        return {
          id: m.id,
          namaModul: formatModulName(m),
          stokAkhir,
        };
      })
      .filter(Boolean)
      .map((row, idx) => ({
        no: idx + 1,
        ...row,
      }));

    return { data, modulOptions };
  }

  // 3 & 4. CUSTOMER BELUM DIKIRIM / SUDAH DIKIRIM
  // Sudah dikirim: status Dikirim/Selesai
  // Belum dikirim: status Perlu Dikirim & pembayaran Disetujui
  if (type === 'belum_dikirim' || type === 'sudah_dikirim') {
    const isSudah = type === 'sudah_dikirim';
    const [orderRows] = await pool.query(
      isSudah
        ? `SELECT p.*
           FROM pesanan p
           WHERE p.status_pengiriman IN ('Dikirim', 'Selesai')
             AND p.status_pembayaran NOT IN ('Dibatalkan', 'Ditolak', 'Kedaluwarsa')
           ORDER BY COALESCE(DATE(p.tanggal_kirim), DATE(p.created_at)) DESC, p.created_at DESC, p.id DESC`
        : `SELECT p.*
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
             AND (p.status_pengiriman IS NULL OR p.status_pengiriman = 'Perlu Dikirim')
             AND p.status_pembayaran NOT IN ('Dibatalkan', 'Ditolak', 'Kedaluwarsa', 'Belum Bayar')
           ORDER BY p.created_at DESC, p.id DESC`
    );

    // Ambil daftar item modul untuk setiap pesanan
    const orderIds = orderRows.map((o) => o.id);
    const itemsByOrder = new Map();
    if (orderIds.length > 0) {
      const [detailRows] = await pool.query(
        `SELECT dp.pesanan_id, m.judul_modul, dp.jumlah
         FROM detail_pesanan dp
         INNER JOIN modul m ON dp.modul_id = m.id
         WHERE dp.pesanan_id IN (?)
         ORDER BY dp.id ASC`,
        [orderIds]
      );
      for (const d of detailRows) {
        if (!itemsByOrder.has(d.pesanan_id)) itemsByOrder.set(d.pesanan_id, []);
        itemsByOrder.get(d.pesanan_id).push({
          nama: d.judul_modul,
          qty: Number(d.jumlah || 0),
        });
      }
    }

    const data = orderRows
      .map((o) => {
        const refDate = isSudah
          ? formatLocalIsoDate(o.tanggal_kirim || o.created_at)
          : formatLocalIsoDate(o.created_at);
        let alamat = o.alamat_pengiriman || '-';
        if (o.metode_pengiriman === 'Ambil di RSQ Pusat') {
          alamat = 'Ambil di RSQ Pusat';
        } else if (o.metode_pengiriman === 'Titip ke Ustazah') {
          alamat = o.nama_ustazah ? `Titip Ustazah: ${o.nama_ustazah}` : 'Titip ke Ustazah';
        }

        return {
          tanggal: refDate,
          noPesanan: o.nomor_pesanan,
          nama: o.nama_penerima,
          metode: o.metode_pengiriman,
          alamat,
          status: isSudah ? 'Sudah dikirim' : 'Belum dikirim',
          items: itemsByOrder.get(o.id) || [],
        };
      })
      .filter((row) => {
        const matchStart = !startDate || row.tanggal >= startDate;
        const matchEnd = !endDate || row.tanggal <= endDate;
        return matchStart && matchEnd;
      });

    return { data, modulOptions };
  }

  // 5 & 6. MODUL MASUK & MODUL KELUAR
  const isMasuk = type === 'modul_masuk';
  const mutations = await fetchAllStockMutations();
  const targetType = isMasuk ? 'MASUK' : 'KELUAR';

  const data = targetModuls
    .map((m) => {
      const records = mutations.filter(
        (t) =>
          t.modul_id === m.id &&
          t.tipe === targetType &&
          (!startDate || t.tanggal >= startDate) &&
          (!endDate || t.tanggal <= endDate)
      );

      const rows = records.map((r) => ({
        tanggal: r.tanggal,
        keterangan: r.keterangan,
        jumlah: isMasuk ? Number(r.qty_masuk || 0) : Number(r.qty_keluar || 0),
      }));

      // Sembunyikan modul nonaktif jika tidak memiliki transaksi pada periode ini
      if (!isModulActive(m) && rows.length === 0) {
        return null;
      }

      const totalJumlah = rows.reduce((sum, r) => sum + r.jumlah, 0);
      return {
        id: m.id,
        namaModul: formatModulName(m),
        rows,
        totalJumlah,
      };
    })
    .filter(Boolean);

  return { data, modulOptions };
};

//  File Excel (.xlsx) untuk salah satu dari 6 jenis laporan
const buildExcelWorkbookBuffer = ({ type, data, startDate, endDate, singleDate }) => {
  const title = buildBannerTitle(type);
  const subtitle = buildBannerSubtitle(type, startDate, endDate, singleDate);

  const baseFont = { name: 'Calibri', sz: 11, color: { rgb: '1E293B' } };
  const borderAll = {
    top: { style: 'thin', color: { rgb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
    left: { style: 'thin', color: { rgb: 'CBD5E1' } },
    right: { style: 'thin', color: { rgb: 'CBD5E1' } },
  };

  const cellTitle = (val) => ({
    v: val,
    t: 's',
    s: {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    },
  });

  const cellSubtitle = (val) => ({
    v: val,
    t: 's',
    s: {
      font: { name: 'Calibri', sz: 10.5, bold: false, color: { rgb: '475569' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    },
  });

  const cellHeader = (val, align = 'left') => ({
    v: val,
    t: 's',
    s: {
      font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '0F172A' } },
      alignment: { horizontal: align, vertical: 'center' },
      border: borderAll,
    },
  });

  const makeCell = (val, align = 'left', bold = false) => ({
    v: val ?? '',
    t: typeof val === 'number' ? 'n' : 's',
    s: {
      font: { ...baseFont, bold },
      alignment: { horizontal: align, vertical: 'center', wrapText: true },
      border: borderAll,
    },
  });

  const cellEmpty = () => ({ v: '', t: 's', s: { border: borderAll } });

  const aoa = [];
  const merges = [];
  let colWidths = [];
  let fileName = '';

  if (type === 'stok_card') {
    fileName = `Laporan_Stok_Card_${startDate || 'all'}_sd_${endDate || 'all'}.xlsx`;
    aoa.push([cellTitle(title), '', '', '', '']);
    aoa.push([cellSubtitle(subtitle), '', '', '', '']);
    aoa.push([]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } });
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 4 } });

    data.forEach((modul) => {
      aoa.push([
        cellHeader('Tanggal', 'center'),
        cellHeader(modul.namaModul, 'left'),
        cellHeader('Masuk', 'center'),
        cellHeader('Keluar', 'center'),
        cellHeader('Saldo', 'center'),
      ]);
      aoa.push([
        makeCell(formatTanggalSingkat(startDate), 'center'),
        makeCell('Stok awal', 'left', true),
        makeCell('', 'center'),
        makeCell('', 'center'),
        makeCell(modul.stokAwal, 'center', true),
      ]);
      modul.rows.forEach((r) => {
        aoa.push([
          makeCell(formatTanggalSingkat(r.tanggal), 'center'),
          makeCell(r.keterangan, 'left'),
          makeCell(r.masuk !== null ? r.masuk : '', 'center'),
          makeCell(r.keluar !== null ? r.keluar : '', 'center'),
          makeCell(r.saldo, 'center'),
        ]);
      });
      aoa.push([]);
    });

    colWidths = [{ wch: 15 }, { wch: 42 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
  } else if (type === 'stok_balance') {
    fileName = `Laporan_Stok_Balance_Per_${singleDate || formatLocalIsoDate(new Date())}.xlsx`;
    aoa.push([cellTitle(title), '', '']);
    aoa.push([cellSubtitle(subtitle), '', '']);
    aoa.push([]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } });
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 2 } });

    aoa.push([cellHeader('No', 'center'), cellHeader('Nama Modul', 'left'), cellHeader('Jumlah', 'center')]);
    data.forEach((r) => {
      aoa.push([makeCell(r.no, 'center'), makeCell(r.namaModul, 'left'), makeCell(r.stokAkhir, 'center')]);
    });
    colWidths = [{ wch: 8 }, { wch: 45 }, { wch: 16 }];
  } else if (type === 'belum_dikirim' || type === 'sudah_dikirim') {
    const isSudah = type === 'sudah_dikirim';
    fileName = isSudah
      ? `Laporan_Customer_Sudah_Dikirim_${startDate || 'all'}_sd_${endDate || 'all'}.xlsx`
      : `Laporan_Customer_Belum_Dikirim_${startDate || 'all'}_sd_${endDate || 'all'}.xlsx`;

    aoa.push([cellTitle(title), '', '', '', '', '', '', '']);
    aoa.push([cellSubtitle(subtitle), '', '', '', '', '', '', '']);
    aoa.push([]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } });
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 7 } });

    aoa.push([
      cellHeader(isSudah ? 'Tanggal Kirim' : 'Tanggal Pesan', 'center'),
      cellHeader('No Pesanan', 'center'),
      cellHeader('Nama', 'left'),
      cellHeader('Metode Pengiriman', 'left'),
      cellHeader('Pesanan', 'left'),
      cellHeader('Jumlah', 'center'),
      cellHeader('Alamat', 'left'),
      cellHeader('Status', 'center'),
    ]);

    data.forEach((order) => {
      const items = order.items.length > 0 ? order.items : [{ nama: '-', qty: 0 }];
      const startRowIdx = aoa.length;

      items.forEach((item, idx) => {
        if (idx === 0) {
          aoa.push([
            makeCell(formatTanggalSingkat(order.tanggal), 'center'),
            makeCell(order.noPesanan, 'center'),
            makeCell(order.nama, 'left'),
            makeCell(order.metode, 'left'),
            makeCell(item.nama, 'left'),
            makeCell(item.qty, 'center'),
            makeCell(order.alamat, 'left'),
            makeCell(order.status, 'center'),
          ]);
        } else {
          aoa.push([
            cellEmpty(),
            cellEmpty(),
            cellEmpty(),
            cellEmpty(),
            makeCell(item.nama, 'left'),
            makeCell(item.qty, 'center'),
            cellEmpty(),
            cellEmpty(),
          ]);
        }
      });

      if (items.length > 1) {
        const endRowIdx = startRowIdx + items.length - 1;
        [0, 1, 2, 3, 6, 7].forEach((colIdx) => {
          merges.push({ s: { r: startRowIdx, c: colIdx }, e: { r: endRowIdx, c: colIdx } });
        });
      }
    });

    colWidths = [
      { wch: 15 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
      { wch: 30 },
      { wch: 10 },
      { wch: 38 },
      { wch: 16 },
    ];
  } else {
    const isMasuk = type === 'modul_masuk';
    fileName = isMasuk
      ? `Laporan_Modul_Masuk_${startDate || 'all'}_sd_${endDate || 'all'}.xlsx`
      : `Laporan_Modul_Keluar_${startDate || 'all'}_sd_${endDate || 'all'}.xlsx`;

    aoa.push([cellTitle(title), '', '']);
    aoa.push([cellSubtitle(subtitle), '', '']);
    aoa.push([]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } });
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 2 } });

    data.forEach((modul) => {
      const modulTitleRowIdx = aoa.length;
      aoa.push([cellHeader(modul.namaModul, 'left'), cellEmpty(), cellEmpty()]);
      merges.push({ s: { r: modulTitleRowIdx, c: 0 }, e: { r: modulTitleRowIdx, c: 2 } });

      aoa.push([cellHeader('Tanggal', 'center'), cellHeader('Keterangan', 'left'), cellHeader('Jumlah', 'center')]);

      if (modul.rows.length === 0) {
        aoa.push([makeCell('-', 'center'), makeCell('-', 'center'), makeCell(0, 'center')]);
      } else {
        modul.rows.forEach((r) => {
          aoa.push([makeCell(formatTanggalSingkat(r.tanggal), 'center'), makeCell(r.keterangan, 'left'), makeCell(r.jumlah, 'center')]);
        });
      }

      const totalRowIdx = aoa.length;
      aoa.push([makeCell('Total', 'right', true), cellEmpty(), makeCell(modul.totalJumlah, 'center', true)]);
      merges.push({ s: { r: totalRowIdx, c: 0 }, e: { r: totalRowIdx, c: 1 } });
      aoa.push([]);
    });

    colWidths = [{ wch: 16 }, { wch: 38 }, { wch: 14 }];
  }

  // Hitung lebar kolom otomatis secukupnya sesuai panjang data (abaikan sel yang di-merge horizontal)
  const horizontalMerges = merges.filter((m) => m.s.c < m.e.c);
  const horizontalMergeStarts = new Set(horizontalMerges.map((m) => `${m.s.r},${m.s.c}`));
  const autoColWidths = colWidths.map((col, colIdx) => {
    let maxLen = 0;
    aoa.forEach((row, rowIdx) => {
      if (horizontalMergeStarts.has(`${rowIdx},${colIdx}`)) return;
      const cell = row?.[colIdx];
      if (!cell || cell.v === undefined || cell.v === null) return;
      const str = String(cell.v);
      str.split('\n').forEach((line) => {
        if (line.length > maxLen) maxLen = line.length;
      });
    });
    const fitted = maxLen > 0 ? Math.min(45, Math.max(8, maxLen + 3)) : col.wch;
    return { wch: fitted };
  });

  // Pastikan total lebar kolom pada format excel rapi
  horizontalMerges.forEach((m) => {
    const cell = aoa[m.s.r]?.[m.s.c];
    if (!cell || cell.v === undefined || cell.v === null) return;
    const needed = String(cell.v).length + 4;
    let currentSum = 0;
    for (let c = m.s.c; c <= m.e.c; c += 1) {
      currentSum += autoColWidths[c]?.wch || 0;
    }
    if (currentSum < needed) {
      const extra = needed - currentSum;
      const span = m.e.c - m.s.c + 1;
      const perCol = Math.ceil(extra / span);
      for (let c = m.s.c; c <= m.e.c; c += 1) {
        if (autoColWidths[c]) autoColWidths[c].wch += perCol;
      }
    }
  });

  // Susun worksheet, merge sel, lebar kolom, dan generate buffer file .xlsx
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  ws['!cols'] = autoColWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, title.substring(0, 31));
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return { buffer, fileName };
};

// Ambil data JSON untuk salah satu dari 6 jenis laporan
export const getLaporan = async (req, res) => {
  try {
    const type = String(req.query.type ?? 'stok_card').trim();
    if (!VALID_REPORT_TYPES.has(type)) {
      return res.status(400).json({
        status: 'error',
        message: 'Jenis laporan tidak valid.',
      });
    }

    const startDate = String(req.query.startDate ?? '').trim();
    const endDate = String(req.query.endDate ?? '').trim();
    const singleDate = String(req.query.singleDate ?? '').trim();
    const modulFilter = parseModulFilter(req.query.moduls);

    const { data, modulOptions } = await buildReportPayload({
      type,
      startDate,
      endDate,
      singleDate,
      modulFilter,
    });

    return res.json({
      status: 'success',
      type,
      data,
      moduls: modulOptions,
    });
  } catch (error) {
    console.error('Get laporan error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memuat data laporan.',
    });
  }
};

// Unduh file Excel (.xlsx) 
export const exportLaporanExcel = async (req, res) => {
  try {
    const type = String(req.query.type ?? 'stok_card').trim();
    if (!VALID_REPORT_TYPES.has(type)) {
      return res.status(400).json({
        status: 'error',
        message: 'Jenis laporan tidak valid.',
      });
    }

    const startDate = String(req.query.startDate ?? '').trim();
    const endDate = String(req.query.endDate ?? '').trim();
    const singleDate = String(req.query.singleDate ?? '').trim();
    const modulFilter = parseModulFilter(req.query.moduls);

    const { data } = await buildReportPayload({
      type,
      startDate,
      endDate,
      singleDate,
      modulFilter,
    });

    const { buffer, fileName } = buildExcelWorkbookBuffer({
      type,
      data,
      startDate,
      endDate,
      singleDate,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(buffer);
  } catch (error) {
    console.error('Export laporan Excel error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengekspor laporan ke Excel.',
    });
  }
};
