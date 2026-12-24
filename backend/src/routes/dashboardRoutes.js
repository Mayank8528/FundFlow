import { Router } from 'express';
import { getAnalytics, getOverview, getSystemHealth } from '../controllers/dashboardController.js';
import { requireDb } from '../middleware/validate.js';

const router = Router();
router.get('/overview', getOverview);
router.get('/analytics', requireDb, getAnalytics);
router.get('/health', getSystemHealth);

export default router;
