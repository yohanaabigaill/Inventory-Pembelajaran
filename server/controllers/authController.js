import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import pool from '../config/database.js';

const BCRYPT_SALT_ROUNDS = 10;
const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET wajib dikonfigurasi pada environment production.');
  }
  return 'inventory_rsq_dev_secret_key';
};

let authTablesReady = false;

const ensureAuthTables = async () => {
  if (authTablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`password_resets\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`email\` VARCHAR(100) NOT NULL,
      \`otp_code\` VARCHAR(6) NOT NULL,
      \`is_verified\` TINYINT(1) NOT NULL DEFAULT 0,
      \`failed_attempts\` INT NOT NULL DEFAULT 0,
      \`expires_at\` DATETIME NOT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX \`idx_password_resets_email\` (\`email\`)
    )
  `);
  const [cols] = await pool.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'password_resets' AND COLUMN_NAME = 'failed_attempts'`
  );
  if (cols.length === 0) {
    await pool.query(
      'ALTER TABLE `password_resets` ADD COLUMN `failed_attempts` INT NOT NULL DEFAULT 0 AFTER `is_verified`'
    );
  }
  authTablesReady = true;
};

const isOtpEqual = (expectedOtp, inputOtp) => {
  const a = Buffer.from(String(expectedOtp || ''), 'utf8');
  const b = Buffer.from(String(inputOtp || ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const isBcryptHash = (value = '') =>
  value.startsWith('$2a$') || value.startsWith('$2b$') || value.startsWith('$2y$');

const getTargetRouteByRole = (role) =>
  role === 'santri' ? '/katalog-modul' : '/dashboard';

const sendOtpEmail = async (toEmail, otpCode) => {
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (!smtpUser || !smtpPass) {
    console.log(`[DEV OTP] Kode OTP reset password untuk ${toEmail}: ${otpCode}`);
    return { sentViaEmail: false };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  await transporter.sendMail({
    from: `"Inventory RSQ" <${smtpUser}>`,
    to: toEmail,
    subject: 'Kode OTP Pemulihan Kata Sandi - Inventory RSQ',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px;">
        <h2 style="color: #23573c; margin-top: 0;">Pemulihan Kata Sandi</h2>
        <p style="color: #374151; font-size: 14px;">Gunakan kode OTP berikut untuk mengatur ulang kata sandi akun Inventory RSQ Anda:</p>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 14px; text-align: center; margin: 16px 0;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #163826;">${otpCode}</span>
        </div>
        <p style="color: #6b7280; font-size: 12px;">Kode berlaku selama ${OTP_EXPIRY_MINUTES} menit. Jangan bagikan kode ini kepada siapa pun.</p>
      </div>
    `,
  });

  return { sentViaEmail: true };
};

export const register = async (req, res) => {
  try {
    const rawNama = req.body.nama ?? req.body.namaLengkap ?? '';
    const rawEmail = req.body.email ?? '';
    const password = req.body.password ?? '';
    const confirmPassword = req.body.confirmPassword;
    const noHp = req.body.no_hp ?? req.body.noHp ?? null;

    const nama = String(rawNama).trim();
    const email = String(rawEmail).trim().toLowerCase();

    if (!nama) {
      return res.status(400).json({ status: 'error', field: 'namaLengkap', message: 'Nama lengkap wajib diisi' });
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ status: 'error', field: 'email', message: 'Format email tidak valid' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ status: 'error', field: 'password', message: 'Password minimal 8 karakter' });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ status: 'error', field: 'confirmPassword', message: 'Konfirmasi password tidak cocok' });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      return res.status(409).json({
        status: 'error',
        field: 'email',
        message: 'Email sudah terdaftar. Silakan gunakan email lain atau masuk.',
      });
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const [result] = await pool.query(
      'INSERT INTO users (nama, email, password, role, no_hp) VALUES (?, ?, ?, ?, ?)',
      [nama, email, hashedPassword, 'santri', noHp ? String(noHp).trim() : null]
    );

    return res.status(201).json({
      status: 'success',
      message: 'Pendaftaran akun berhasil!',
      user: {
        id: result.insertId,
        nama,
        email,
        role: 'santri',
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan pada server saat mendaftarkan akun.',
    });
  }
};

export const login = async (req, res) => {
  try {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');
    const rememberMe = Boolean(req.body.rememberMe);

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ status: 'error', field: 'email', message: 'Format email tidak valid' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ status: 'error', field: 'password', message: 'Password minimal 8 karakter' });
    }

    const [rows] = await pool.query(
      'SELECT id, nama, email, password, role, no_hp, alamat, foto FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'Email atau password salah. Silakan periksa kembali email dan password Anda.',
      });
    }

    const user = rows[0];
    let isPasswordValid = false;

    if (isBcryptHash(user.password)) {
      isPasswordValid = await bcrypt.compare(password, user.password);
    } else {
      // Kompatibilitas untuk data seed SQL lama yang belum ter-hash: verifikasi lalu upgrade ke bcrypt
      isPasswordValid = password === user.password;
      if (isPasswordValid) {
        const upgradedHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
        await pool.query('UPDATE users SET password = ? WHERE id = ?', [upgradedHash, user.id]);
      }
    }

    if (!isPasswordValid) {
      return res.status(401).json({
        status: 'error',
        message: 'Email atau password salah. Silakan periksa kembali email dan password Anda.',
      });
    }

    const expiresIn = rememberMe ? '7d' : '1d';
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, nama: user.nama },
      getJwtSecret(),
      { expiresIn }
    );

    return res.json({
      status: 'success',
      message: 'Berhasil masuk!',
      token,
      expiresIn,
      target: getTargetRouteByRole(user.role),
      user: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        no_hp: user.no_hp,
        alamat: user.alamat,
        foto: user.foto,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan pada server saat proses login.',
    });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    await ensureAuthTables();
    const email = String(req.body.email ?? '').trim().toLowerCase();

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ status: 'error', message: 'Format email tidak valid' });
    }

    const [users] = await pool.query('SELECT id, email FROM users WHERE email = ? LIMIT 1', [email]);
    if (users.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Email tidak terdaftar dalam sistem.',
      });
    }

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    await pool.query('DELETE FROM password_resets WHERE email = ?', [email]);
    await pool.query(
      'INSERT INTO password_resets (email, otp_code, is_verified, expires_at) VALUES (?, ?, 0, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [email, otpCode, OTP_EXPIRY_MINUTES]
    );

    try {
      const { sentViaEmail } = await sendOtpEmail(email, otpCode);
      if (!sentViaEmail) {
        await pool.query('DELETE FROM password_resets WHERE email = ?', [email]);
        return res.status(500).json({
          status: 'error',
          message: 'Konfigurasi email SMTP belum diatur di server.',
        });
      }
    } catch (mailErr) {
      await pool.query('DELETE FROM password_resets WHERE email = ?', [email]);
      throw mailErr;
    }

    return res.json({
      status: 'success',
      message: 'Kode OTP telah dikirim ke email Anda.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengirim kode OTP. Silakan coba lagi.',
    });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    await ensureAuthTables();
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const otp = String(req.body.otp ?? '').trim();

    if (!email || !otp || otp.length !== 6) {
      return res.status(400).json({
        status: 'error',
        message: 'Silakan masukkan 6 digit kode OTP secara lengkap',
      });
    }

    const [rows] = await pool.query(
      `SELECT id, otp_code, failed_attempts, expires_at
       FROM password_resets
       WHERE email = ? AND expires_at > NOW()
       ORDER BY id DESC
       LIMIT 1`,
      [email]
    );

    if (rows.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Kode OTP tidak valid atau sudah kedaluwarsa.',
      });
    }

    const resetRow = rows[0];
    if (!isOtpEqual(resetRow.otp_code, otp)) {
      const nextAttempts = Number(resetRow.failed_attempts || 0) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await pool.query('DELETE FROM password_resets WHERE id = ?', [resetRow.id]);
        return res.status(429).json({
          status: 'error',
          message: `Terlalu banyak percobaan OTP salah (maksimal ${MAX_OTP_ATTEMPTS} kali). Silakan minta kode OTP baru.`,
        });
      }
      await pool.query('UPDATE password_resets SET failed_attempts = ? WHERE id = ?', [
        nextAttempts,
        resetRow.id,
      ]);
      return res.status(400).json({
        status: 'error',
        message: `Kode OTP tidak valid. Sisa percobaan: ${MAX_OTP_ATTEMPTS - nextAttempts} kali.`,
      });
    }

    await pool.query('UPDATE password_resets SET is_verified = 1 WHERE id = ?', [resetRow.id]);

    return res.json({
      status: 'success',
      message: 'Kode OTP berhasil diverifikasi.',
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memverifikasi OTP.',
    });
  }
};

export const resetPassword = async (req, res) => {
  try {
    await ensureAuthTables();
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const otp = String(req.body.otp ?? '').trim();
    const newPassword = String(req.body.newPassword ?? '');
    const confirmPassword = String(req.body.confirmPassword ?? '');

    if (!email || !EMAIL_REGEX.test(email) || !OTP_REGEX.test(otp)) {
      return res.status(400).json({
        status: 'error',
        message: 'Sesi verifikasi OTP tidak valid atau sudah kedaluwarsa. Silakan ulangi permintaan OTP.',
      });
    }
    if (!newPassword || !confirmPassword) {
      return res.status(400).json({
        status: 'error',
        message: 'Silakan lengkapi kata sandi baru Anda',
      });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({
        status: 'error',
        message: 'Kata sandi minimal harus 8 karakter',
      });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        status: 'error',
        message: 'Konfirmasi kata sandi tidak cocok',
      });
    }

    const [rows] = await pool.query(
      `SELECT id
       FROM password_resets
       WHERE email = ? AND otp_code = ? AND is_verified = 1 AND expires_at > NOW()
       ORDER BY id DESC
       LIMIT 1`,
      [email, otp]
    );

    if (rows.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Sesi verifikasi OTP tidak valid atau sudah kedaluwarsa. Silakan ulangi permintaan OTP.',
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    const [updateRes] = await pool.query('UPDATE users SET password = ? WHERE email = ?', [hashedPassword, email]);
    await pool.query('DELETE FROM password_resets WHERE email = ?', [email]);

    if (updateRes.affectedRows === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Akun pengguna tidak ditemukan.',
      });
    }

    return res.json({
      status: 'success',
      message: 'Kata sandi Anda telah berhasil diperbarui.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memperbarui kata sandi.',
    });
  }
};

export const getMe = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, nama, email, role, no_hp, alamat, foto, created_at FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Pengguna tidak ditemukan.',
      });
    }

    return res.json({
      status: 'success',
      user: rows[0],
    });
  } catch (error) {
    console.error('GetMe error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data pengguna.',
    });
  }
};
