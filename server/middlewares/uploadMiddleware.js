import fs from 'fs';
import path from 'path';
import multer from 'multer';

const UPLOAD_DIRS = {
  modul: path.resolve('uploads/modul'),
  profile: path.resolve('uploads/profile'),
};
const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/jpg']);

const ensureUploadDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

const imageFileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error('Format file harus JPG, JPEG, atau PNG');
    err.code = 'INVALID_FILE_TYPE';
    return cb(err);
  }
  return cb(null, true);
};

// Buat middleware upload gambar berdasarkan folder, prefix nama file, dan nama field
const createImageUploadMiddleware = ({ uploadDir, prefix, fieldName, errorMessage }) => {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        ensureUploadDir(uploadDir);
        cb(null, uploadDir);
      } catch (err) {
        cb(err);
      }
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const safeExt = ['.jpg', '.jpeg', '.png'].includes(ext) ? ext : '.jpg';
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      cb(null, `${prefix}-${uniqueSuffix}${safeExt}`);
    },
  });

  const uploader = multer({
    storage,
    fileFilter: imageFileFilter,
    limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
  }).single(fieldName);

  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (!err) return next();

      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          status: 'error',
          field: fieldName,
          message: 'Ukuran foto maksimal 2MB',
        });
      }

      if (err.code === 'INVALID_FILE_TYPE') {
        return res.status(400).json({
          status: 'error',
          field: fieldName,
          message: err.message,
        });
      }

      console.error(`${errorMessage}:`, err);
      return res.status(400).json({
        status: 'error',
        field: fieldName,
        message: errorMessage,
      });
    });
  };
};

// Upload foto modul
export const uploadModulCover = createImageUploadMiddleware({
  uploadDir: UPLOAD_DIRS.modul,
  prefix: 'modul',
  fieldName: 'cover',
  errorMessage: 'Gagal mengunggah foto modul.',
});

// Upload foto profil pengguna
export const uploadProfilePhoto = createImageUploadMiddleware({
  uploadDir: UPLOAD_DIRS.profile,
  prefix: 'profile',
  fieldName: 'foto',
  errorMessage: 'Gagal mengunggah foto profil.',
});

// Hapus file upload lokal dari folder modul atau profil
export const removeLocalUploadFile = (filePath) => {
  if (!filePath || typeof filePath !== 'string') return;

  let targetDir = null;
  if (filePath.startsWith('/uploads/modul/')) {
    targetDir = UPLOAD_DIRS.modul;
  } else if (filePath.startsWith('/uploads/profile/')) {
    targetDir = UPLOAD_DIRS.profile;
  }
  if (!targetDir) return;

  const fileName = path.basename(filePath);
  const fullPath = path.join(targetDir, fileName);
  fs.promises.unlink(fullPath).catch(() => {});
};
