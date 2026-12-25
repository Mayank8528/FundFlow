import { Router } from 'express';
import { getProfile, saveProfile } from './candidate.controller.js';
import { requireDb } from '../../middleware/validate.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';

const router = Router();
router.get('/profile', optionalApiAuth, requireDb, getProfile);
router.put('/profile', optionalApiAuth, requireDb, saveProfile);

export default router;
