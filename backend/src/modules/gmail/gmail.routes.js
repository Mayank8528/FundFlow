import { Router } from 'express';
import { env } from '../../config/env.js';
import { optionalApiAuth } from '../../middleware/authGuard.js';
import { requireDb } from '../../middleware/validate.js';
import { OutreachMessage } from '../outreach/outreach.model.js';
import { markOutreachReplied } from '../outreach/outreach.service.js';
import {
  buildGmailAuthUrl,
  disconnectGmailAccount,
  getGmailConnectionStatus,
  handleGmailOAuthCallback,
  syncRepliesByThreadIds,
} from './gmail.service.js';

const router = Router();

// Protected status & OAuth initiation
router.get('/status', optionalApiAuth, async (_req, res, next) => {
  try {
    const status = await getGmailConnectionStatus();
    res.json({ ok: true, ...status });
  } catch (err) {
    next(err);
  }
});

router.get('/auth-url', optionalApiAuth, requireDb, (_req, res, next) => {
  try {
    const data = buildGmailAuthUrl();
    res.json({ ok: true, ...data });
  } catch (err) {
    next(err);
  }
});

// Public redirect callback from Google — strictly validates HMAC-signed state param
router.get('/callback', async (req, res) => {
  const feBase = env.frontendUrl.split(',')[0].trim().replace(/\/+$/, '');
  try {
    if (req.query.error) {
      return res.redirect(`${feBase}/settings?gmail=error&reason=${encodeURIComponent(String(req.query.error))}`);
    }
    await handleGmailOAuthCallback({
      code: String(req.query.code || ''),
      state: String(req.query.state || ''),
    });
    return res.redirect(`${feBase}/settings?gmail=connected`);
  } catch (err) {
    return res.redirect(`${feBase}/settings?gmail=error&reason=${encodeURIComponent(err.message.slice(0, 120))}`);
  }
});

router.post('/disconnect', optionalApiAuth, requireDb, async (_req, res, next) => {
  try {
    const result = await disconnectGmailAccount();
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/sync-replies', optionalApiAuth, requireDb, async (_req, res, next) => {
  try {
    const pending = await OutreachMessage.find({
      approvalStatus: 'sent',
      gmailThreadId: { $ne: null },
      repliedAt: null,
    }).limit(30);

    const result = await syncRepliesByThreadIds(pending, async (msg) => {
      await markOutreachReplied(msg._id, 'Reply detected via Gmail thread sync');
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
