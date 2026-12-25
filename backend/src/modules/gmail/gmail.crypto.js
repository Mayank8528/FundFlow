import crypto from 'node:crypto';
import { env, hasSecret } from '../../config/env.js';

const EPHEMERAL_FALLBACK = crypto.randomBytes(32).toString('hex');

function deriveAesKey() {
  const material = hasSecret(env.gmailTokenEncryptionKey)
    ? env.gmailTokenEncryptionKey
    : hasSecret(env.sessionSecret)
    ? env.sessionSecret
    : EPHEMERAL_FALLBACK;
  return crypto.createHash('sha256').update(material).digest(); // exact 32 bytes for AES-256-GCM
}

function getStateSecret() {
  return hasSecret(env.sessionSecret)
    ? env.sessionSecret
    : hasSecret(env.gmailTokenEncryptionKey)
    ? env.gmailTokenEncryptionKey
    : EPHEMERAL_FALLBACK;
}

/**
 * Encrypts sensitive OAuth tokens using AES-256-GCM (authenticated encryption).
 * Output format: base64url(iv).base64url(authTag).base64url(ciphertext)
 */
export function encryptToken(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptToken(encryptedPayload) {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') return null;
  const parts = encryptedPayload.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted token format');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    deriveAesKey(),
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Creates a signed, expiring HMAC-SHA256 OAuth state token (10-minute TTL).
 */
export function createOAuthState({ nowMs = Date.now(), ttlSeconds = 600 } = {}) {
  const payload = {
    nonce: crypto.randomBytes(16).toString('base64url'),
    exp: Math.floor(nowMs / 1000) + ttlSeconds,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStateSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifyOAuthState(stateToken, { nowMs = Date.now() } = {}) {
  if (!stateToken || typeof stateToken !== 'string') return { valid: false, reason: 'missing' };
  const parts = stateToken.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'malformed' };

  const [payloadB64, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getStateSecret())
    .update(payloadB64)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload.exp || Math.floor(nowMs / 1000) >= payload.exp) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'invalid_payload' };
  }
}
