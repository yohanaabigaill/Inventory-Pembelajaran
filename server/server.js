import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pool from './config/database.js';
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

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Folder static untuk file upload (gambar)
app.use('/uploads', express.static('uploads'));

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

// Jalankan server
app.listen(PORT, () => {
  console.log(`Server Backend berjalan di http://localhost:${PORT}`);
});
