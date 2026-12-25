import { Router } from 'express';
import { getScanLogs, triggerManualScan } from '../controllers/scanController.js';
import { manualScanRateLimiter } from '../middleware/rateLimiter.js';
import { requireDb } from '../middleware/validate.js';
import { optionalApiAuth } from '../middleware/authGuard.js';

const router = Router();
router.post('/run', optionalApiAuth, manualScanRateLimiter, requireDb, triggerManualScan);
router.get('/logs', requireDb, getScanLogs);

export default router;
