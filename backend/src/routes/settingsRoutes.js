import { Router } from 'express';
import {
  getIntegrations,
  getSettings,
  removeDemoData,
  seedDemoData,
  sendTestEmail,
  testGemini,
  updateSettings,
} from '../controllers/settingsController.js';
import { requireDb } from '../middleware/validate.js';
import { optionalApiAuth } from '../middleware/authGuard.js';

const router = Router();
router.get('/', getSettings);
router.put('/', optionalApiAuth, requireDb, updateSettings);
router.get('/integrations', getIntegrations);
router.post('/test-gemini', optionalApiAuth, testGemini);
router.post('/test-email', optionalApiAuth, sendTestEmail);
router.post('/demo/load', optionalApiAuth, requireDb, seedDemoData);
router.delete('/demo/clear', optionalApiAuth, requireDb, removeDemoData);

export default router;
