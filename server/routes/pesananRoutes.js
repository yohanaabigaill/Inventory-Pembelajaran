import express from 'express';
import {
  createPesanan,
  getPesananSaya,
  getPesananDetail,
  uploadBuktiPesanan,
  deleteBuktiPesanan,
  batalkanPesanan,
  selesaikanPesanan,
} from '../controllers/pesananController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { uploadBuktiPembayaran, uploadBuktiSampai } from '../middlewares/uploadMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('santri'), getPesananSaya);
router.get('/riwayat', verifyToken, authorizeRoles('santri'), (req, res, next) => {
  req.query.riwayat = 'true';
  return getPesananSaya(req, res, next);
});
router.get('/:id', verifyToken, authorizeRoles('santri'), getPesananDetail);
router.post('/', verifyToken, authorizeRoles('santri'), uploadBuktiPembayaran, createPesanan);
router.post(
  '/:id/bukti-pembayaran',
  verifyToken,
  authorizeRoles('santri'),
  uploadBuktiPembayaran,
  uploadBuktiPesanan
);
router.delete('/:id/bukti-pembayaran', verifyToken, authorizeRoles('santri'), deleteBuktiPesanan);
router.patch('/:id/batal', verifyToken, authorizeRoles('santri'), batalkanPesanan);
router.patch(
  '/:id/selesai',
  verifyToken,
  authorizeRoles('santri'),
  uploadBuktiSampai,
  selesaikanPesanan
);

export default router;
