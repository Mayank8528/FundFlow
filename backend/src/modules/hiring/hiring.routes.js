import { Router } from 'express';
import {
  getHiringHealth,
  getHiringStats,
  getJobById,
  getStartupHiringDetails,
  listHighMatchJobs,
  listJobs,
  listRecentJobs,
  triggerCompanyHiringScan,
  triggerDiscoverCareersAll,
  triggerDiscoverCareersOne,
  triggerHiringScan,
  updateJobStatus,
  updateStartupCareersUrl,
} from './hiring.controller.js';
import { requireDb, validateObjectId } from '../../middleware/validate.js';
import { manualScanRateLimiter } from '../../middleware/rateLimiter.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';

export const jobsRouter = Router();
jobsRouter.get('/', requireDb, listJobs);
jobsRouter.get('/high-match', requireDb, listHighMatchJobs);
jobsRouter.get('/recent', requireDb, listRecentJobs);
jobsRouter.get('/:id', requireDb, validateObjectId('id'), getJobById);
jobsRouter.patch('/:id/status', optionalApiAuth, requireDb, validateObjectId('id'), updateJobStatus);

export const hiringRouter = Router();
hiringRouter.get('/stats', requireDb, getHiringStats);
hiringRouter.get('/health', requireDb, getHiringHealth);
hiringRouter.post('/scan', optionalApiAuth, manualScanRateLimiter, requireDb, triggerHiringScan);
hiringRouter.post('/scan/:companyId', optionalApiAuth, manualScanRateLimiter, requireDb, validateObjectId('companyId'), triggerCompanyHiringScan);
hiringRouter.post('/discover-careers', optionalApiAuth, manualScanRateLimiter, requireDb, triggerDiscoverCareersAll);
hiringRouter.post('/discover-careers/:companyId', optionalApiAuth, manualScanRateLimiter, requireDb, validateObjectId('companyId'), triggerDiscoverCareersOne);

export const startupHiringRouter = Router();
startupHiringRouter.get('/:id/hiring', requireDb, validateObjectId('id'), getStartupHiringDetails);
startupHiringRouter.patch('/:id/links', optionalApiAuth, requireDb, validateObjectId('id'), updateStartupCareersUrl);
