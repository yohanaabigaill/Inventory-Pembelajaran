import express from 'express';
import {
  getAllJenisModul,
  getJenisModulById,
  createJenisModul,
  updateJenisModul,
  deleteJenisModul,
} from '../controllers/jenisModulController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, getAllJenisModul);
router.get('/:id', verifyToken, getJenisModulById);
router.post('/', verifyToken, authorizeRoles('super_admin', 'admin'), createJenisModul);
router.put('/:id', verifyToken, authorizeRoles('super_admin', 'admin'), updateJenisModul);
router.delete('/:id', verifyToken, authorizeRoles('super_admin', 'admin'), deleteJenisModul);

export default router;
