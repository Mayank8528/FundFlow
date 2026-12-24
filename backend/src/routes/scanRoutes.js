import { Router } from 'express';
import { getScanLogs, triggerManualScan } from '../controllers/scanController.js';
import { manualScanRateLimiter } from '../middleware/rateLimiter.js';
import { requireDb } from '../middleware/validate.js';

const router = Router();
router.post('/run', manualScanRateLimiter, requireDb, triggerManualScan);
router.get('/logs', requireDb, getScanLogs);

export default router;
