CREATE DATABASE IF NOT EXISTS `inventory_rsq`;
USE `inventory_rsq`;

-- 1. TABEL USERS (Super Admin, Admin, Santri)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('super_admin', 'admin', 'santri') NOT NULL DEFAULT 'santri',
  `no_hp` VARCHAR(20) DEFAULT NULL,
  `alamat` TEXT DEFAULT NULL,
  `foto` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 1B. TABEL PASSWORD RESETS (Kode OTP Lupa Kata Sandi)
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `email` VARCHAR(100) NOT NULL,
  `otp_code` VARCHAR(6) NOT NULL,
  `is_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `failed_attempts` INT NOT NULL DEFAULT 0,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_password_resets_email` (`email`)
);

-- 2. TABEL JENIS MODUL
CREATE TABLE IF NOT EXISTS `jenis_modul` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama_jenis` VARCHAR(100) NOT NULL UNIQUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. TABEL MODUL
CREATE TABLE IF NOT EXISTS `modul` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `judul_modul` VARCHAR(150) NOT NULL,
  `jenis_id` INT NOT NULL,
  `hpp` INT NOT NULL DEFAULT 0,
  `harga_jual` INT NOT NULL DEFAULT 0,
  `stok_fisik` INT NOT NULL DEFAULT 0,
  `stok_reserved` INT NOT NULL DEFAULT 0,
  `stok_tersedia` INT GENERATED ALWAYS AS (GREATEST(0, `stok_fisik` - `stok_reserved`)) STORED,
  `status` ENUM('Tersedia', 'Habis', 'Stok Menipis') NOT NULL DEFAULT 'Tersedia',
  `cover` VARCHAR(255) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`jenis_id`) REFERENCES `jenis_modul`(`id`) ON DELETE RESTRICT
);

-- 4. TABEL MODUL MASUK
CREATE TABLE IF NOT EXISTS `modul_masuk` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tanggal_masuk` DATE NOT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. TABEL DETAIL MODUL MASUK
CREATE TABLE IF NOT EXISTS `detail_modul_masuk` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `modul_masuk_id` INT NOT NULL,
  `modul_id` INT NOT NULL,
  `jumlah_masuk` INT NOT NULL,
  FOREIGN KEY (`modul_masuk_id`) REFERENCES `modul_masuk`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`modul_id`) REFERENCES `modul`(`id`) ON DELETE CASCADE
);

-- 6. TABEL KERANJANG
CREATE TABLE IF NOT EXISTS `keranjang` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `modul_id` INT NOT NULL,
  `jumlah` INT NOT NULL DEFAULT 1,
  `subtotal` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_keranjang_user_modul` (`user_id`, `modul_id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`modul_id`) REFERENCES `modul`(`id`) ON DELETE CASCADE
);

-- 7. TABEL STOK OPNAME
CREATE TABLE IF NOT EXISTS `stok_opname` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `periode` VARCHAR(7) DEFAULT NULL,
  `tanggal_opname` DATE NOT NULL,
  `status_periode` ENUM('Belum Diinput', 'Draf', 'Menunggu Verifikasi', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Belum Diinput',
  `catatan_penolakan` TEXT DEFAULT NULL,
  `dibuat_oleh` INT DEFAULT NULL,
  `diverifikasi_oleh` INT DEFAULT NULL,
  `tanggal_verifikasi` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_stok_opname_periode` (`periode`),
  FOREIGN KEY (`dibuat_oleh`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`diverifikasi_oleh`) REFERENCES `users`(`id`) ON DELETE SET NULL
);

-- 8. TABEL DETAIL STOK OPNAME (Hasil Hitung Fisik Per Modul)
CREATE TABLE IF NOT EXISTS `detail_stok_opname` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `stok_opname_id` INT NOT NULL,
  `modul_id` INT NOT NULL,
  `stok_sistem` INT NOT NULL,
  `stok_fisik` INT DEFAULT NULL,
  `selisih` INT GENERATED ALWAYS AS (COALESCE(`stok_fisik`, `stok_sistem`) - `stok_sistem`) STORED,
  `status_item` ENUM('Belum Diinput', 'Draf', 'Sudah Diinput', 'Menunggu Verifikasi', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Belum Diinput',
  `catatan` VARCHAR(255) DEFAULT NULL,
  FOREIGN KEY (`stok_opname_id`) REFERENCES `stok_opname`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`modul_id`) REFERENCES `modul`(`id`) ON DELETE RESTRICT
);

-- 9. TABEL PESANAN (Menampung Data Pembelian, Status, Pengiriman, Invoice & Kwitansi)
CREATE TABLE IF NOT EXISTS `pesanan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nomor_pesanan` VARCHAR(50) NOT NULL UNIQUE,
  `nomor_invoice` VARCHAR(50) DEFAULT NULL,
  `nomor_kwitansi` VARCHAR(50) DEFAULT NULL,
  `user_id` INT NOT NULL,
  `nama_penerima` VARCHAR(100) NOT NULL,
  `no_hp_penerima` VARCHAR(20) NOT NULL,
  `batas_pembayaran` DATETIME DEFAULT NULL,
  `tipe_pesanan` ENUM('Ready Stock', 'Pre-Order') NOT NULL DEFAULT 'Ready Stock',
  `ongkir` INT NOT NULL DEFAULT 0,
  `total_harga` INT NOT NULL DEFAULT 0,
  `metode_pembayaran` ENUM('Transfer Bank', 'Tunai') NOT NULL,
  `metode_pengiriman` ENUM('Ambil di RSQ Pusat', 'Via Kurir', 'Titip ke Ustazah') NOT NULL,
  `alamat_pengiriman` TEXT DEFAULT NULL,
  `nama_ustazah` VARCHAR(100) DEFAULT NULL,
  `status_pembayaran` ENUM('Belum Bayar', 'Menunggu Verifikasi', 'Disetujui', 'Ditolak', 'Dibatalkan', 'Kedaluwarsa') NOT NULL DEFAULT 'Menunggu Verifikasi',
  `alasan_penolakan` TEXT DEFAULT NULL,
  `status_pengiriman` ENUM('Perlu Dikirim', 'Dikirim', 'Selesai') DEFAULT NULL,
  `tanggal_kirim` DATE DEFAULT NULL,
  `tanggal_pembayaran` DATETIME DEFAULT NULL,
  `tanggal_verifikasi` DATETIME DEFAULT NULL,
  `tanggal_sampai` DATETIME DEFAULT NULL,
  `bukti_sampai` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);

-- 10. TABEL DETAIL PESANAN (Rincian Item Modul yang Dipesan)
CREATE TABLE IF NOT EXISTS `detail_pesanan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `pesanan_id` INT NOT NULL,
  `modul_id` INT NOT NULL,
  `jumlah` INT NOT NULL,
  `harga_satuan` INT NOT NULL,
  `subtotal` INT NOT NULL,
  `is_po` TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (`pesanan_id`) REFERENCES `pesanan`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`modul_id`) REFERENCES `modul`(`id`) ON DELETE RESTRICT
);

-- 11. TABEL RIWAYAT BUKTI PEMBAYARAN (Histori Bukti Transfer Per Pesanan)
CREATE TABLE IF NOT EXISTS `riwayat_bukti_pembayaran` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `pesanan_id` INT NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `status` ENUM('Menunggu Verifikasi', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Menunggu Verifikasi',
  `jenis_penolakan` ENUM('bukti_tidak_valid', 'nominal_kurang') DEFAULT NULL,
  `catatan` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`pesanan_id`) REFERENCES `pesanan`(`id`) ON DELETE CASCADE
);

