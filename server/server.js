import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pool from './config/database.js';
import { UPLOADS_ROOT_DIR } from './middlewares/uploadMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import jenisModulRoutes from './routes/jenisModulRoutes.js';
import modulRoutes from './routes/modulRoutes.js';
import modulMasukRoutes from './routes/modulMasukRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import stokOpnameRoutes from './routes/stokOpnameRoutes.js';
import keranjangRoutes from './routes/keranjangRoutes.js';
import pesananRoutes from './routes/pesananRoutes.js';
import verifikasiPembayaranRoutes from './routes/verifikasiPembayaranRoutes.js';
import laporanRoutes from './routes/laporanRoutes.js';
import pengirimanRoutes from './routes/pengirimanRoutes.js';

dotenv.config({ path: new URL('./.env', import.meta.url) });

const app = express();
const PORT = process.env.PORT || 5000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../client/dist');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Folder static untuk file upload (gambar)
app.use('/uploads', express.static(UPLOADS_ROOT_DIR));

// Rute Autentikasi
app.use('/api/auth', authRoutes);

// Rute Master Data & Logistik
app.use('/api/jenis-modul', jenisModulRoutes);
app.use('/api/modul', modulRoutes);
app.use('/api/modul-masuk', modulMasukRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/stok-opname', stokOpnameRoutes);
app.use('/api/keranjang', keranjangRoutes);
app.use('/api/pesanan', pesananRoutes);
app.use('/api/verifikasi-pembayaran', verifikasiPembayaranRoutes);
app.use('/api/laporan', laporanRoutes);
app.use('/api/pengiriman', pengirimanRoutes);

// Rute tes backend
app.get('/api/health', async (req, res) => {
  try {
    // Tes koneksi database
    const [rows] = await pool.query('SELECT 1 + 1 AS result');
    res.json({
      status: 'success',
      message: 'Server Backend Inventory RSQ berjalan dengan baik!',
      database: 'Terhubung ke MySQL',
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Server berjalan, tetapi gagal koneksi ke database.',
      error: error.message,
    });
  }
});

// Layani hasil build React jika tersedia (untuk hosting satu atap seperti Railway)
if (fs.existsSync(CLIENT_DIST_DIR)) {
  app.use(express.static(CLIENT_DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    return res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
  });
}

// Jalankan server
app.listen(PORT, () => {
  console.log(`Server Backend berjalan di http://localhost:${PORT}`);
});
