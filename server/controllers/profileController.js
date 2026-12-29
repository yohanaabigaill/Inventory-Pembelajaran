import bcrypt from 'bcryptjs';
import pool from '../config/database.js';
import { removeLocalUploadFile } from '../middlewares/uploadMiddleware.js';

const BCRYPT_SALT_ROUNDS = 10;

// Ambil profil pengguna yang sedang login
export const getProfile = async (req, res) => {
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
    console.error('Get profile error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil data profil.',
    });
  }
};

// Perbarui profil sesuai role
export const updateProfile = async (req, res) => {
  const uploadedPhotoPath = req.file ? `/uploads/profile/${req.file.filename}` : null;

  try {
    // Ambil data pengguna saat ini dari database
    const [existingRows] = await pool.query(
      'SELECT id, nama, email, password, role, no_hp, alamat, foto FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    if (existingRows.length === 0) {
      if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
      return res.status(404).json({
        status: 'error',
        message: 'Pengguna tidak ditemukan.',
      });
    }

    const existingUser = existingRows[0];
    const isSantri = existingUser.role === 'santri';
    const canEditEmail = existingUser.role === 'admin' || existingUser.role === 'super_admin';

    // Validasi email khusus role admin dan super_admin
    let nextEmail = existingUser.email;
    if (canEditEmail && req.body.email !== undefined) {
      const rawEmail = String(req.body.email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!rawEmail) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'email',
          message: 'Email wajib diisi.',
        });
      }

      if (!emailRegex.test(rawEmail)) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'email',
          message: 'Format email tidak valid.',
        });
      }

      if (rawEmail.length > 100) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'email',
          message: 'Email maksimal 100 karakter.',
        });
      }

      // Cek email baru sudah dipakai oleh akun lain
      if (rawEmail !== String(existingUser.email || '').toLowerCase()) {
        const [duplicateRows] = await pool.query(
          'SELECT id FROM users WHERE LOWER(email) = ? AND id <> ? LIMIT 1',
          [rawEmail, existingUser.id]
        );
        if (duplicateRows.length > 0) {
          if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
          return res.status(400).json({
            status: 'error',
            field: 'email',
            message: 'Email sudah digunakan oleh akun lain.',
          });
        }
      }

      nextEmail = rawEmail;
    }

    // Validasi nama, no_hp, dan alamat untuk role santri
    let nextNama = existingUser.nama;
    let nextNoHp = existingUser.no_hp;
    let nextAlamat = existingUser.alamat;

    if (isSantri) {
      const rawNama = req.body.nama ?? existingUser.nama ?? '';
      const rawNoHp = req.body.no_hp ?? req.body.noHp ?? existingUser.no_hp ?? '';
      const rawAlamat = req.body.alamat ?? existingUser.alamat ?? '';

      nextNama = String(rawNama).trim();
      nextNoHp = String(rawNoHp).replace(/[^0-9]/g, '').trim();
      nextAlamat = String(rawAlamat).trim() || null;

      if (!nextNama) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'nama',
          message: 'Nama lengkap wajib diisi.',
        });
      }

      if (nextNama.length > 100) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'nama',
          message: 'Nama lengkap maksimal 100 karakter.',
        });
      }

      if (!nextNoHp) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'noHp',
          message: 'No. WhatsApp / HP wajib diisi.',
        });
      }

      if (!nextNoHp.startsWith('08')) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'noHp',
          message: 'No. WhatsApp / HP harus diawali dengan 08.',
        });
      }

      if (nextNoHp.length < 10) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'noHp',
          message: 'No. WhatsApp minimal 10 digit.',
        });
      }

      if (nextNoHp.length > 13) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'noHp',
          message: 'No. WhatsApp / HP maksimal 13 digit.',
        });
      }

      if (!nextAlamat) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'alamat',
          message: 'Alamat wajib diisi.',
        });
      }
    }

    // Validasi kata sandi
    const wantsPasswordChange =
      req.body.changePassword === true ||
      req.body.changePassword === 'true' ||
      Boolean(req.body.newPassword);

    let hashedPassword = null;
    if (wantsPasswordChange) {
      const currentPassword = String(req.body.currentPassword ?? req.body.oldPassword ?? '');
      const newPassword = String(req.body.newPassword ?? '');
      const confirmPassword = String(req.body.confirmPassword ?? '');

      if (!currentPassword.trim()) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'currentPassword',
          message: 'Kata sandi lama wajib diisi.',
        });
      }

      // Cocokkan kata sandi lama dengan hash di database
      const isCurrentMatch = await bcrypt.compare(currentPassword, existingUser.password || '');
      if (!isCurrentMatch) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'currentPassword',
          message: 'Kata sandi lama tidak sesuai.',
        });
      }

      if (!newPassword.trim()) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'newPassword',
          message: 'Kata sandi baru wajib diisi.',
        });
      }

      if (newPassword.length < 8) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'newPassword',
          message: 'Kata sandi baru minimal 8 karakter.',
        });
      }

      if (!confirmPassword.trim()) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'confirmPassword',
          message: 'Konfirmasi kata sandi baru wajib diisi.',
        });
      }

      if (newPassword !== confirmPassword) {
        if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
        return res.status(400).json({
          status: 'error',
          field: 'confirmPassword',
          message: 'Konfirmasi kata sandi tidak cocok dengan kata sandi baru.',
        });
      }

      hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    }

    // Foto profil
    const shouldRemovePhoto = req.body.removePhoto === true || req.body.removePhoto === 'true';
    let nextFoto = existingUser.foto;

    if (uploadedPhotoPath) {
      nextFoto = uploadedPhotoPath;
    } else if (shouldRemovePhoto) {
      nextFoto = null;
    }

    // Simpan perubahan profil (dan password baru jika diubah) ke database
    const updateFields = ['email = ?', 'nama = ?', 'no_hp = ?', 'alamat = ?', 'foto = ?'];
    const updateValues = [nextEmail, nextNama, nextNoHp, nextAlamat, nextFoto];

    if (hashedPassword) {
      updateFields.push('password = ?');
      updateValues.push(hashedPassword);
    }

    updateValues.push(existingUser.id);

    await pool.query(
      `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
      updateValues
    );

    // Hapus file foto lama jika diganti atau dihapus
    if ((uploadedPhotoPath || shouldRemovePhoto) && existingUser.foto && existingUser.foto !== nextFoto) {
      removeLocalUploadFile(existingUser.foto);
    }

    const [updatedRows] = await pool.query(
      'SELECT id, nama, email, role, no_hp, alamat, foto, created_at FROM users WHERE id = ? LIMIT 1',
      [existingUser.id]
    );

    return res.json({
      status: 'success',
      message: 'Profil berhasil diperbarui!',
      user: updatedRows[0],
    });
  } catch (error) {
    if (uploadedPhotoPath) removeLocalUploadFile(uploadedPhotoPath);
    console.error('Update profile error:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memperbarui profil.',
    });
  }
};
