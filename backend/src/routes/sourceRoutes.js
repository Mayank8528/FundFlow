import { Router } from 'express';
import {
  createSource,
  deleteSource,
  listSources,
  updateSource,
} from '../controllers/sourceController.js';
import { requireDb, validateObjectId } from '../middleware/validate.js';

const router = Router();
router.get('/', requireDb, listSources);
router.post('/', requireDb, createSource);
router.patch('/:id', requireDb, validateObjectId('id'), updateSource);
router.delete('/:id', requireDb, validateObjectId('id'), deleteSource);

export default router;
