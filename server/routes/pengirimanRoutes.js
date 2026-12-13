import express from 'express';
import {
  getDaftarPengiriman,
  getDetailPengiriman,
  updateStatusPengiriman,
} from '../controllers/pengirimanController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { uploadBuktiSampai } from '../middlewares/uploadMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('admin', 'super_admin'), getDaftarPengiriman);
router.get('/:id', verifyToken, authorizeRoles('admin', 'super_admin'), getDetailPengiriman);
router.patch(
  '/:id/status',
  verifyToken,
  authorizeRoles('admin', 'super_admin'),
  uploadBuktiSampai,
  updateStatusPengiriman
);

export default router;
