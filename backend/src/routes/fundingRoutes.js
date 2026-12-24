import { Router } from 'express';
import { getFundingEventById, listFundingEvents } from '../controllers/fundingController.js';
import { requireDb, validateObjectId } from '../middleware/validate.js';

const router = Router();
router.get('/', requireDb, listFundingEvents);
router.get('/:id', requireDb, validateObjectId('id'), getFundingEventById);

export default router;
