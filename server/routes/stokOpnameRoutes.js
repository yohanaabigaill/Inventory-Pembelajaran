import express from 'express';
import {
  getStokOpname,
  saveStokOpnameDraft,
  submitStokOpname,
  verifyStokOpname,
  getShippingLock,
} from '../controllers/stokOpnameController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('super_admin', 'admin'), getStokOpname);
router.get('/shipping-lock', verifyToken, authorizeRoles('super_admin', 'admin'), getShippingLock);
router.post('/draft', verifyToken, authorizeRoles('admin'), saveStokOpnameDraft);
router.post('/submit', verifyToken, authorizeRoles('admin'), submitStokOpname);
router.post('/verify', verifyToken, authorizeRoles('super_admin'), verifyStokOpname);

export default router;
