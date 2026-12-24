import { Router } from 'express';
import {
  getStartupById,
  listSavedStartups,
  toggleSaveStartup,
} from '../controllers/startupController.js';
import { requireDb, validateObjectId } from '../middleware/validate.js';

const router = Router();
router.get('/saved', requireDb, listSavedStartups);
router.get('/:id', requireDb, validateObjectId('id'), getStartupById);
router.patch('/:id/save', requireDb, validateObjectId('id'), toggleSaveStartup);

export default router;
