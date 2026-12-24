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

const router = Router();
router.get('/', getSettings);
router.put('/', requireDb, updateSettings);
router.get('/integrations', getIntegrations);
router.post('/test-gemini', testGemini);
router.post('/test-email', sendTestEmail);
router.post('/demo/load', requireDb, seedDemoData);
router.delete('/demo/clear', requireDb, removeDemoData);

export default router;
