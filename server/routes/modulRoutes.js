import express from 'express';
import {
  getAllModul,
  getModulById,
  createModul,
  updateModul,
  deleteModul,
  toggleModulStatus,
} from '../controllers/modulController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { uploadModulCover } from '../middlewares/uploadMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, getAllModul);
router.get('/:id', verifyToken, getModulById);
router.post('/', verifyToken, authorizeRoles('super_admin', 'admin'), uploadModulCover, createModul);
router.put('/:id', verifyToken, authorizeRoles('super_admin', 'admin'), uploadModulCover, updateModul);
router.patch('/:id/status', verifyToken, authorizeRoles('super_admin', 'admin'), toggleModulStatus);
router.delete('/:id', verifyToken, authorizeRoles('super_admin', 'admin'), deleteModul);

export default router;
