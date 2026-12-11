import express from 'express';
import {
  getKeranjang,
  addToKeranjang,
  updateKeranjangItem,
  removeKeranjangItem,
  removeKeranjangBulk,
} from '../controllers/keranjangController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('santri'), getKeranjang);
router.post('/', verifyToken, authorizeRoles('santri'), addToKeranjang);
router.post('/hapus-massal', verifyToken, authorizeRoles('santri'), removeKeranjangBulk);
router.put('/:modulId', verifyToken, authorizeRoles('santri'), updateKeranjangItem);
router.delete('/:modulId', verifyToken, authorizeRoles('santri'), removeKeranjangItem);
router.delete('/', verifyToken, authorizeRoles('santri'), removeKeranjangBulk);

export default router;
