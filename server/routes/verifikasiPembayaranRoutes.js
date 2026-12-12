import express from 'express';
import {
  getDaftarVerifikasiPembayaran,
  getDetailVerifikasiPembayaran,
  setujuiPembayaran,
  tolakPembayaran,
} from '../controllers/verifikasiPembayaranController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('admin', 'super_admin'), getDaftarVerifikasiPembayaran);
router.get('/:id', verifyToken, authorizeRoles('admin', 'super_admin'), getDetailVerifikasiPembayaran);
router.patch('/:id/setujui', verifyToken, authorizeRoles('admin', 'super_admin'), setujuiPembayaran);
router.patch('/:id/tolak', verifyToken, authorizeRoles('admin', 'super_admin'), tolakPembayaran);

export default router;
