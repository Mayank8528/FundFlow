import { Router } from 'express';
import dashboardRoutes from './dashboardRoutes.js';
import fundingRoutes from './fundingRoutes.js';
import startupRoutes from './startupRoutes.js';
import sourceRoutes from './sourceRoutes.js';
import settingsRoutes from './settingsRoutes.js';
import scanRoutes from './scanRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import authRoutes from './authRoutes.js';
import candidateRoutes from '../modules/candidate/candidate.routes.js';
import contactRoutes from '../modules/contacts/contact.routes.js';
import { followUpRouter, outreachRouter } from '../modules/outreach/outreach.routes.js';
import { applicationsRouter, crmRouter } from '../modules/crm/crm.routes.js';
import resumeRoutes from '../modules/resumes/resume.routes.js';
import gmailRoutes from '../modules/gmail/gmail.routes.js';
import {
  hiringRouter,
  jobsRouter,
  startupHiringRouter,
} from '../modules/hiring/hiring.routes.js';
import { optionalApiAuth } from '../middleware/authGuard.js';

const router = Router();

// Public health check and auth session endpoints
router.get('/ping', (_req, res) => {
  res.json({ ok: true, service: 'FundFlow API', version: '3.0.0', ts: new Date().toISOString() });
});
router.use('/auth', authRoutes);

// All sensitive read/write APIs protected when ADMIN_PASSWORD or API_ACCESS_TOKEN is configured
router.use('/dashboard', optionalApiAuth, dashboardRoutes);
router.use('/funding', optionalApiAuth, fundingRoutes);
router.use('/startups', optionalApiAuth, startupRoutes);
router.use('/startups', optionalApiAuth, startupHiringRouter);
router.use('/sources', optionalApiAuth, sourceRoutes);
router.use('/settings', optionalApiAuth, settingsRoutes);
router.use('/scans', optionalApiAuth, scanRoutes);
router.use('/notifications', optionalApiAuth, notificationRoutes);
router.use('/jobs', optionalApiAuth, jobsRouter);
router.use('/hiring', optionalApiAuth, hiringRouter);
router.use('/candidate', optionalApiAuth, candidateRoutes);
router.use('/contacts', optionalApiAuth, contactRoutes);
router.use('/outreach', optionalApiAuth, outreachRouter);
router.use('/followups', optionalApiAuth, followUpRouter);
router.use('/applications', optionalApiAuth, applicationsRouter);
router.use('/crm', optionalApiAuth, crmRouter);
router.use('/resumes', optionalApiAuth, resumeRoutes);
// Gmail OAuth handles optionalApiAuth per-route so Google's redirect /callback stays public (state-validated)
router.use('/gmail', gmailRoutes);

export default router;
