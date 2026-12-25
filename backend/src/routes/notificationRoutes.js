import { Router } from 'express';
import {
  getRetryLatest,
  getRetryStatus,
  listNotifications,
  retryNotifications,
} from '../controllers/notificationController.js';
import { requireDb } from '../middleware/validate.js';
import { manualScanRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.get('/', requireDb, listNotifications);
router.get('/retry/latest', requireDb, getRetryLatest);
router.get('/retry/:jobId', requireDb, getRetryStatus);
router.post('/retry', manualScanRateLimiter, requireDb, retryNotifications);

export default router;
