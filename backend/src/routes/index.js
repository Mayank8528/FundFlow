import { Router } from 'express';
import dashboardRoutes from './dashboardRoutes.js';
import fundingRoutes from './fundingRoutes.js';
import startupRoutes from './startupRoutes.js';
import sourceRoutes from './sourceRoutes.js';
import settingsRoutes from './settingsRoutes.js';
import scanRoutes from './scanRoutes.js';
import notificationRoutes from './notificationRoutes.js';

const router = Router();

router.get('/ping', (_req, res) => {
  res.json({ ok: true, service: 'FundFlow API', version: '1.0.0', ts: new Date().toISOString() });
});

router.use('/dashboard', dashboardRoutes);
router.use('/funding', fundingRoutes);
router.use('/startups', startupRoutes);
router.use('/sources', sourceRoutes);
router.use('/settings', settingsRoutes);
router.use('/scans', scanRoutes);
router.use('/notifications', notificationRoutes);

export default router;
