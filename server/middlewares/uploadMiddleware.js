import fs from 'fs';
import path from 'path';
import multer from 'multer';

const MODUL_UPLOAD_DIR = path.resolve('uploads/modul');
const MAX_COVER_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/jpg']);

const ensureUploadDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

const modulStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      ensureUploadDir(MODUL_UPLOAD_DIR);
      cb(null, MODUL_UPLOAD_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png'].includes(ext) ? ext : '.jpg';
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `modul-${uniqueSuffix}${safeExt}`);
  },
});

const imageFileFilter = (req, file, cb) => {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    const err = new Error('Format file harus JPG, JPEG, atau PNG');
    err.code = 'INVALID_FILE_TYPE';
    return cb(err);
  }
  return cb(null, true);
};

const modulUploader = multer({
  storage: modulStorage,
  fileFilter: imageFileFilter,
  limits: { fileSize: MAX_COVER_SIZE_BYTES },
}).single('cover');

// Upload foto modul
export const uploadModulCover = (req, res, next) => {
  modulUploader(req, res, (err) => {
    if (!err) return next();

    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'error',
        field: 'cover',
        message: 'Ukuran foto maksimal 2MB',
      });
    }

    if (err.code === 'INVALID_FILE_TYPE') {
      return res.status(400).json({
        status: 'error',
        field: 'cover',
        message: err.message,
      });
    }

    console.error('Upload cover modul error:', err);
    return res.status(400).json({
      status: 'error',
      field: 'cover',
      message: 'Gagal mengunggah foto modul.',
    });
  });
};

export const removeLocalUploadFile = (coverPath) => {
  if (!coverPath || typeof coverPath !== 'string') return;
  if (!coverPath.startsWith('/uploads/modul/')) return;

  const fileName = path.basename(coverPath);
  const fullPath = path.join(MODUL_UPLOAD_DIR, fileName);
  fs.promises.unlink(fullPath).catch(() => {});
};
