import { Router } from 'express';
import {
  handleCreateContact,
  handleDeleteContact,
  handleDiscoverStartupContacts,
  handleListContacts,
  handleUpdateContact,
} from './contact.controller.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';
import { manualScanRateLimiter } from '../../middleware/rateLimiter.js';
import { requireDb, validateObjectId } from '../../middleware/validate.js';

const router = Router();
router.get('/', optionalApiAuth, requireDb, handleListContacts);
router.post('/', optionalApiAuth, requireDb, handleCreateContact);
router.patch('/:id', optionalApiAuth, requireDb, validateObjectId('id'), handleUpdateContact);
router.delete('/:id', optionalApiAuth, requireDb, validateObjectId('id'), handleDeleteContact);
router.post(
  '/discover/:startupId',
  optionalApiAuth,
  manualScanRateLimiter,
  requireDb,
  validateObjectId('startupId'),
  handleDiscoverStartupContacts
);

export default router;
