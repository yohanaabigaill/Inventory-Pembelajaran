import express from 'express';
import { getDashboardSummary } from '../controllers/dashboardController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', verifyToken, authorizeRoles('super_admin', 'admin'), getDashboardSummary);

export default router;
