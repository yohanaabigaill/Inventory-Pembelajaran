import express from 'express';
import {
  getAllModulMasuk,
  getModulMasukById,
  createModulMasuk,
} from '../controllers/modulMasukController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('super_admin', 'admin'), getAllModulMasuk);
router.get('/:id', verifyToken, authorizeRoles('super_admin', 'admin'), getModulMasukById);
router.post('/', verifyToken, authorizeRoles('super_admin', 'admin'), createModulMasuk);

export default router;
