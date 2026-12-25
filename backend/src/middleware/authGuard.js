import crypto from 'node:crypto';
import { env, hasSecret } from '../config/env.js';

export const SESSION_COOKIE_NAME = 'ff_session';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Fallback ephemeral secret only if SESSION_SECRET is omitted (sessions reset on restart).
// In production, always set a strong random SESSION_SECRET in Render env vars.
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret() {
  return hasSecret(env.sessionSecret) ? env.sessionSecret : EPHEMERAL_FALLBACK_SECRET;
}

export function isAuthConfigured() {
  return hasSecret(env.adminPassword) || hasSecret(env.apiAccessToken);
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  if (!cookieHeader) return out;
  for (const pair of String(cookieHeader).split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function timingSafeTextEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyAdminPassword(candidatePassword) {
  if (!hasSecret(env.adminPassword) || typeof candidatePassword !== 'string') return false;
  return timingSafeTextEqual(candidatePassword, env.adminPassword);
}

export function createSessionToken({ ttlHours = env.sessionTtlHours, nowMs = Date.now() } = {}) {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + Math.max(1, Number(ttlHours) || 168) * 3600;
  const csrf = crypto.randomBytes(24).toString('base64url');
  const payload = { sub: 'admin', iat, exp, csrf };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sig}`,
    csrf,
    expiresAt: new Date(exp * 1000).toISOString(),
    maxAgeSeconds: exp - iat,
  };
}

export function verifySessionToken(token, { nowMs = Date.now() } = {}) {
  if (!token || typeof token !== 'string') return { valid: false, reason: 'missing' };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'malformed' };

  const [payloadB64, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const nowSec = Math.floor(nowMs / 1000);
    if (!payload.exp || nowSec >= payload.exp) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'invalid_payload' };
  }
}

export function getAllowedOrigins() {
  return env.frontendUrl
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function isOriginAllowedForRequest(req) {
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  const source = originHeader || refererHeader;
  if (!source) return true; // Non-browser clients or same-origin proxy without Origin header

  try {
    const sourceOrigin = new URL(source).origin;
    const allowed = getAllowedOrigins();
    if (allowed.includes(sourceOrigin)) return true;

    const reqHost = req.headers['x-forwarded-host'] || req.headers.host;
    if (reqHost && new URL(source).host === String(reqHost).split(',')[0].trim()) return true;
    return !env.isProduction;
  } catch {
    return false;
  }
}

export function buildSessionCookieHeader(token, maxAgeSeconds) {
  const sameSite = env.cookieSameSite === 'none' ? 'None' : env.cookieSameSite === 'strict' ? 'Strict' : 'Lax';
  const secureFlag = env.isProduction || sameSite === 'None' ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAgeSeconds}${secureFlag}`;
}

export function buildClearSessionCookieHeader() {
  const sameSite = env.cookieSameSite === 'none' ? 'None' : env.cookieSameSite === 'strict' ? 'Strict' : 'Lax';
  const secureFlag = env.isProduction || sameSite === 'None' ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=0${secureFlag}`;
}

/**
 * Unified auth & CSRF middleware for all private/write endpoints.
 * - If neither ADMIN_PASSWORD nor API_ACCESS_TOKEN is configured: allows local dev access.
 * - Accepts backend-only API_ACCESS_TOKEN via Authorization: Bearer or x-fundflow-token (bypasses CSRF).
 * - Accepts HttpOnly signed session cookie (enforces Origin + x-csrf-token on state-changing methods).
 */
export function optionalApiAuth(req, res, next) {
  if (!isAuthConfigured()) {
    return next();
  }

  // 1. CLI / Script Bearer token path
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const customToken = String(req.headers['x-fundflow-token'] || '').trim();
  const providedApiToken = bearer || customToken;

  if (providedApiToken) {
    if (!hasSecret(env.apiAccessToken)) {
      return res.status(403).json({ ok: false, error: 'Invalid API access token.' });
    }
    if (!timingSafeTextEqual(providedApiToken, env.apiAccessToken)) {
      return res.status(403).json({ ok: false, error: 'Invalid API access token.' });
    }
    req.auth = { method: 'api_token', sub: 'script' };
    return next();
  }

  // 2. Browser HttpOnly session cookie path
  const cookies = parseCookies(req.headers.cookie || '');
  const sessionCookie = cookies[SESSION_COOKIE_NAME];
  if (!sessionCookie) {
    return res.status(401).json({
      ok: false,
      code: 'AUTH_REQUIRED',
      error: 'Authentication required. Please sign in to FundFlow.',
    });
  }

  const verified = verifySessionToken(sessionCookie);
  if (!verified.valid) {
    return res.status(401).json({
      ok: false,
      code: verified.reason === 'expired' ? 'SESSION_EXPIRED' : 'INVALID_SESSION',
      error: verified.reason === 'expired' ? 'Session expired. Please sign in again.' : 'Invalid session.',
    });
  }

  // 3. CSRF + Origin validation on cookie-authenticated state-changing requests
  if (!SAFE_METHODS.has(req.method.toUpperCase())) {
    if (!isOriginAllowedForRequest(req)) {
      return res.status(403).json({
        ok: false,
        code: 'INVALID_ORIGIN',
        error: 'Request origin is not permitted.',
      });
    }
    const providedCsrf = String(req.headers['x-csrf-token'] || '').trim();
    if (!providedCsrf || !timingSafeTextEqual(providedCsrf, verified.payload.csrf)) {
      return res.status(403).json({
        ok: false,
        code: 'CSRF_INVALID',
        error: 'Missing or invalid CSRF token.',
      });
    }
  }

  req.auth = { method: 'session', sub: verified.payload.sub, csrf: verified.payload.csrf };
  return next();
}
