import { Router } from 'express';
import { listNotifications, retryNotifications } from '../controllers/notificationController.js';
import { requireDb } from '../middleware/validate.js';

const router = Router();
router.get('/', requireDb, listNotifications);
router.post('/retry', requireDb, retryNotifications);

export default router;
