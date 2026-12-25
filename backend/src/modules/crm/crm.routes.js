import { Router } from 'express';
import {
  handleCreateApplication,
  handleCrmAnalytics,
  handleDeleteApplication,
  handleListActivity,
  handleListApplications,
  handleUpdateApplication,
} from './crm.controller.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';
import { requireDb, validateObjectId } from '../../middleware/validate.js';

export const applicationsRouter = Router();
applicationsRouter.get('/', optionalApiAuth, requireDb, handleListApplications);
applicationsRouter.post('/', optionalApiAuth, requireDb, handleCreateApplication);
applicationsRouter.patch('/:id', optionalApiAuth, requireDb, validateObjectId('id'), handleUpdateApplication);
applicationsRouter.delete('/:id', optionalApiAuth, requireDb, validateObjectId('id'), handleDeleteApplication);

export const crmRouter = Router();
crmRouter.get('/analytics', optionalApiAuth, requireDb, handleCrmAnalytics);
crmRouter.get('/activity', optionalApiAuth, requireDb, handleListActivity);
