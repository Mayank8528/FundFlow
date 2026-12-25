import { Router } from 'express';
import {
  handleApproveOutreach,
  handleEditOutreach,
  handleGenerateOutreach,
  handleListFollowUps,
  handleListOutreach,
  handleMarkReplied,
  handleScheduleFollowUps,
  handleSendOutreach,
  handleUpdateFollowUpStatus,
} from './outreach.controller.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';
import { requireDb, validateObjectId } from '../../middleware/validate.js';

export const outreachRouter = Router();
outreachRouter.get('/', optionalApiAuth, requireDb, handleListOutreach);
outreachRouter.post('/generate', optionalApiAuth, requireDb, handleGenerateOutreach);
outreachRouter.patch('/:id', optionalApiAuth, requireDb, validateObjectId('id'), handleEditOutreach);
outreachRouter.post('/:id/approve', optionalApiAuth, requireDb, validateObjectId('id'), handleApproveOutreach);
outreachRouter.post('/:id/send', optionalApiAuth, requireDb, validateObjectId('id'), handleSendOutreach);
outreachRouter.post('/:id/replied', optionalApiAuth, requireDb, validateObjectId('id'), handleMarkReplied);

export const followUpRouter = Router();
followUpRouter.get('/', optionalApiAuth, requireDb, handleListFollowUps);
followUpRouter.post('/schedule', optionalApiAuth, requireDb, handleScheduleFollowUps);
followUpRouter.patch('/:id/status', optionalApiAuth, requireDb, validateObjectId('id'), handleUpdateFollowUpStatus);
