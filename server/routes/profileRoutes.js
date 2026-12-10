import express from 'express';
import { getProfile, updateProfile } from '../controllers/profileController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { uploadProfilePhoto } from '../middlewares/uploadMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('super_admin', 'admin', 'santri'), getProfile);
router.put('/', verifyToken, authorizeRoles('super_admin', 'admin', 'santri'), uploadProfilePhoto, updateProfile);

export default router;
