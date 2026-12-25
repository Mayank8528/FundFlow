import { Router } from 'express';
import { env, hasSecret } from '../config/env.js';
import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionToken,
  isAuthConfigured,
  isOriginAllowedForRequest,
  parseCookies,
  verifyAdminPassword,
  verifySessionToken,
} from '../middleware/authGuard.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.get('/me', (req, res) => {
  const authRequired = isAuthConfigured();
  if (!authRequired) {
    return res.json({
      ok: true,
      authRequired: false,
      authenticated: true,
      sessionLoginEnabled: false,
      csrfToken: null,
    });
  }

  const cookies = parseCookies(req.headers.cookie || '');
  const verified = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  if (!verified.valid) {
    return res.json({
      ok: true,
      authRequired: true,
      authenticated: false,
      sessionLoginEnabled: hasSecret(env.adminPassword),
      csrfToken: null,
      reason: verified.reason === 'expired' ? 'expired' : null,
    });
  }

  return res.json({
    ok: true,
    authRequired: true,
    authenticated: true,
    sessionLoginEnabled: hasSecret(env.adminPassword),
    csrfToken: verified.payload.csrf,
    expiresAt: new Date(verified.payload.exp * 1000).toISOString(),
  });
});

router.post('/login', loginRateLimiter, (req, res) => {
  if (!hasSecret(env.adminPassword)) {
    return res.status(503).json({
      ok: false,
      error: 'Browser login is not configured. Set ADMIN_PASSWORD on the backend.',
    });
  }

  if (!isOriginAllowedForRequest(req)) {
    return res.status(403).json({ ok: false, error: 'Request origin is not permitted.' });
  }

  const password = String(req.body?.password || '');
  if (!password || !verifyAdminPassword(password)) {
    return res.status(401).json({ ok: false, error: 'Invalid password.' });
  }

  const session = createSessionToken();
  res.setHeader('Set-Cookie', buildSessionCookieHeader(session.token, session.maxAgeSeconds));
  return res.json({
    ok: true,
    authenticated: true,
    csrfToken: session.csrf,
    expiresAt: session.expiresAt,
  });
});

router.post('/logout', (_req, res) => {
  res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
  return res.json({ ok: true, authenticated: false });
});

export default router;
