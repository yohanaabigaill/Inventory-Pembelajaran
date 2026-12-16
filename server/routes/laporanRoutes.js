import express from 'express';
import { getLaporan, exportLaporanExcel } from '../controllers/laporanController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('admin', 'super_admin'), getLaporan);
router.get('/export', verifyToken, authorizeRoles('admin', 'super_admin'), exportLaporanExcel);

export default router;
