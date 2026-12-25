import crypto from 'node:crypto';
import { env, hasSecret } from '../config/env.js';

/**
 * Optional token guard for write/private endpoints in public deployments.
 * - When API_ACCESS_TOKEN is unset (default local personal mode): allows request through.
 * - When API_ACCESS_TOKEN is set (recommended for Render/public deployments):
 *   requires `Authorization: Bearer <token>` or `x-fundflow-token: <token>` using timing-safe comparison.
 */
export function optionalApiAuth(req, res, next) {
  if (!hasSecret(env.apiAccessToken)) {
    return next();
  }

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const custom = String(req.headers['x-fundflow-token'] || '').trim();
  const provided = bearer || custom;

  if (!provided) {
    return res.status(401).json({
      ok: false,
      error: 'Authentication required. Supply Authorization: Bearer <API_ACCESS_TOKEN>.',
    });
  }

  const expectedBuf = Buffer.from(env.apiAccessToken, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return res.status(403).json({
      ok: false,
      error: 'Invalid API access token.',
    });
  }

  return next();
}
