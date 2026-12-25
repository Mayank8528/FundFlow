import { Router } from 'express';
import dashboardRoutes from './dashboardRoutes.js';
import fundingRoutes from './fundingRoutes.js';
import startupRoutes from './startupRoutes.js';
import sourceRoutes from './sourceRoutes.js';
import settingsRoutes from './settingsRoutes.js';
import scanRoutes from './scanRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import candidateRoutes from '../modules/candidate/candidate.routes.js';
import contactRoutes from '../modules/contacts/contact.routes.js';
import { followUpRouter, outreachRouter } from '../modules/outreach/outreach.routes.js';
import { applicationsRouter, crmRouter } from '../modules/crm/crm.routes.js';
import resumeRoutes from '../modules/resumes/resume.routes.js';
import {
  hiringRouter,
  jobsRouter,
  startupHiringRouter,
} from '../modules/hiring/hiring.routes.js';

const router = Router();

router.get('/ping', (_req, res) => {
  res.json({ ok: true, service: 'FundFlow API', version: '3.0.0', ts: new Date().toISOString() });
});

router.use('/dashboard', dashboardRoutes);
router.use('/funding', fundingRoutes);
router.use('/startups', startupRoutes);
router.use('/startups', startupHiringRouter);
router.use('/sources', sourceRoutes);
router.use('/settings', settingsRoutes);
router.use('/scans', scanRoutes);
router.use('/notifications', notificationRoutes);
router.use('/jobs', jobsRouter);
router.use('/hiring', hiringRouter);
router.use('/candidate', candidateRoutes);
router.use('/contacts', contactRoutes);
router.use('/outreach', outreachRouter);
router.use('/followups', followUpRouter);
router.use('/applications', applicationsRouter);
router.use('/crm', crmRouter);
router.use('/resumes', resumeRoutes);

export default router;
