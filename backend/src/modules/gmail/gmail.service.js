import axios from 'axios';
import { env, hasSecret } from '../../config/env.js';
import { GmailConnection } from './gmail.model.js';
import {
  createOAuthState,
  decryptToken,
  encryptToken,
  verifyOAuthState,
} from './gmail.crypto.js';
import { logger } from '../../utils/logger.js';

const EMAIL_REGEX = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;

export function isGmailOAuthConfigured() {
  return hasSecret(env.googleClientId) && hasSecret(env.googleClientSecret);
}

/**
 * Returns the minimum required OAuth scopes.
 * `gmail.readonly` is only requested when GMAIL_ENABLE_REPLY_SYNC=true.
 */
export function getRequiredGmailScopes({ includeReplySync = env.gmailEnableReplySync } = {}) {
  const scopes = [
    'openid',
    'email',
    'https://www.googleapis.com/auth/gmail.send',
  ];
  if (includeReplySync) {
    scopes.push('https://www.googleapis.com/auth/gmail.readonly');
  }
  return scopes;
}

export function buildGmailAuthUrl() {
  if (!isGmailOAuthConfigured()) {
    throw Object.assign(
      new Error('Gmail OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend.'),
      { statusCode: 503 }
    );
  }
  const state = createOAuthState();
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleOauthRedirectUri,
    response_type: 'code',
    scope: getRequiredGmailScopes().join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    scopes: getRequiredGmailScopes(),
  };
}

export async function getGmailConnectionStatus() {
  const configured = isGmailOAuthConfigured();
  const doc = await GmailConnection.findOne({ key: 'default' }).catch(() => null);
  return {
    oauthConfigured: configured,
    replySyncEnabled: env.gmailEnableReplySync,
    status: doc?.status || 'disconnected',
    connectedEmail: doc?.connectedEmail || null,
    scopes: doc?.scopes || [],
    hasReplySyncScope: Boolean(
      (doc?.scopes || []).some((s) => s.includes('gmail.readonly'))
    ),
    connectedAt: doc?.connectedAt || null,
    lastReplySyncAt: doc?.lastReplySyncAt || null,
    lastError: doc?.lastError || null,
  };
}

export async function handleGmailOAuthCallback({ code, state }) {
  const stateCheck = verifyOAuthState(state);
  if (!stateCheck.valid) {
    throw Object.assign(new Error(`Invalid OAuth state (${stateCheck.reason})`), { statusCode: 400 });
  }
  if (!code) {
    throw Object.assign(new Error('Authorization code missing from callback'), { statusCode: 400 });
  }

  const tokenRes = await axios.post(
    'https://oauth2.googleapis.com/token',
    new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: env.googleOauthRedirectUri,
      grant_type: 'authorization_code',
    }).toString(),
    {
      timeout: 12000,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }
  );

  const { access_token, refresh_token, expires_in, scope } = tokenRes.data || {};
  if (!access_token) throw new Error('Google did not return an access token');

  const userRes = await axios.get('https://openidconnect.googleapis.com/v1/userinfo', {
    timeout: 8000,
    headers: { Authorization: `Bearer ${access_token}` },
  });
  const connectedEmail = String(userRes.data?.email || '').trim().toLowerCase();
  const scopes = String(scope || '').split(/\s+/).filter(Boolean);
  const tokenExpiry = new Date(Date.now() + (Number(expires_in) || 3600) * 1000);

  const existing = await GmailConnection.findOne({ key: 'default' }).select('+encryptedRefreshToken');
  const encryptedRefreshToken = refresh_token
    ? encryptToken(refresh_token)
    : existing?.encryptedRefreshToken || null;

  await GmailConnection.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        connectedEmail,
        encryptedAccessToken: encryptToken(access_token),
        encryptedRefreshToken,
        tokenExpiry,
        scopes,
        status: 'connected',
        lastError: null,
        connectedAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );

  logger.info('Gmail OAuth connected successfully', { connectedEmail, scopeCount: scopes.length });
  return { connectedEmail, scopes };
}

async function getValidAccessToken() {
  const doc = await GmailConnection.findOne({ key: 'default' }).select(
    '+encryptedAccessToken +encryptedRefreshToken'
  );
  if (!doc || doc.status !== 'connected' || !doc.encryptedAccessToken) {
    throw Object.assign(new Error('Gmail account is not connected. Connect it in Settings.'), {
      statusCode: 400,
    });
  }

  const stillValid = doc.tokenExpiry && doc.tokenExpiry.getTime() - Date.now() > 60 * 1000;
  if (stillValid) {
    return { accessToken: decryptToken(doc.encryptedAccessToken), doc };
  }

  if (!doc.encryptedRefreshToken) {
    doc.status = 'revoked';
    doc.lastError = 'No refresh token stored — please reconnect Gmail.';
    await doc.save();
    throw Object.assign(new Error(doc.lastError), { statusCode: 401 });
  }

  try {
    const refreshRes = await axios.post(
      'https://oauth2.googleapis.com/token',
      new URLSearchParams({
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        refresh_token: decryptToken(doc.encryptedRefreshToken),
        grant_type: 'refresh_token',
      }).toString(),
      {
        timeout: 12000,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }
    );
    const { access_token, expires_in } = refreshRes.data || {};
    doc.encryptedAccessToken = encryptToken(access_token);
    doc.tokenExpiry = new Date(Date.now() + (Number(expires_in) || 3600) * 1000);
    doc.lastError = null;
    await doc.save();
    return { accessToken: access_token, doc };
  } catch (err) {
    const msg = err.response?.data?.error_description || err.response?.data?.error || err.message;
    doc.status = 'revoked';
    doc.lastError = `Token refresh failed (${msg}) — please reconnect Gmail.`;
    await doc.save();
    throw Object.assign(new Error(doc.lastError), { statusCode: 401 });
  }
}

export function buildMimeMessage({ from, to, subject, body, attachment = null }) {
  const safeSubject = String(subject || '').replace(/[\r\n]+/g, ' ').trim();
  const encodedSubject = `=?UTF-8?B?${Buffer.from(safeSubject, 'utf8').toString('base64')}?=`;

  if (!attachment || !attachment.buffer) {
    return [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      String(body || ''),
    ].join('\r\n');
  }

  const boundary = `fundflow_${Date.now().toString(36)}`;
  const safeFilename = String(attachment.filename || 'resume.pdf').replace(/[^A-Za-z0-9._\- ]/g, '_');
  const mimeType = attachment.mimeType || 'application/octet-stream';
  const base64Data = attachment.buffer.toString('base64').replace(/(.{76})/g, '$1\r\n');

  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    String(body || ''),
    '',
    `--${boundary}`,
    `Content-Type: ${mimeType}; name="${safeFilename}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${safeFilename}"`,
    '',
    base64Data,
    '',
    `--${boundary}--`,
  ].join('\r\n');
}

/**
 * Sends a single explicitly approved email through the connected Gmail API (HTTPS port 443).
 */
export async function sendViaGmailApi({ to, subject, body, attachment = null }) {
  const cleanTo = String(to || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanTo)) {
    throw Object.assign(new Error('Invalid recipient email address.'), { statusCode: 400 });
  }

  const { accessToken, doc } = await getValidAccessToken();
  const mime = buildMimeMessage({
    from: doc.connectedEmail,
    to: cleanTo,
    subject,
    body,
    attachment,
  });

  const raw = Buffer.from(mime, 'utf8').toString('base64url');
  try {
    const res = await axios.post(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      { raw },
      {
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    return {
      gmailMessageId: res.data?.id || null,
      gmailThreadId: res.data?.threadId || null,
      fromEmail: doc.connectedEmail,
    };
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    if (err.response?.status === 401 || err.response?.status === 403) {
      doc.status = 'revoked';
      doc.lastError = `Gmail API permission error: ${msg}`;
      await doc.save();
    }
    throw new Error(`Gmail API send failed: ${msg}`);
  }
}

export async function disconnectGmailAccount() {
  const doc = await GmailConnection.findOne({ key: 'default' }).select(
    '+encryptedAccessToken +encryptedRefreshToken'
  );
  if (!doc) return { disconnected: true };

  // Best-effort token revocation with Google
  try {
    const token = doc.encryptedRefreshToken
      ? decryptToken(doc.encryptedRefreshToken)
      : doc.encryptedAccessToken
      ? decryptToken(doc.encryptedAccessToken)
      : null;
    if (token) {
      await axios.post(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`,
        null,
        { timeout: 6000 }
      );
    }
  } catch {
    // proceed clearing local encrypted tokens anyway
  }

  doc.connectedEmail = null;
  doc.encryptedAccessToken = null;
  doc.encryptedRefreshToken = null;
  doc.tokenExpiry = null;
  doc.scopes = [];
  doc.status = 'disconnected';
  doc.lastError = null;
  await doc.save();

  return { disconnected: true };
}

/**
 * Thread-scoped reply sync: checks ONLY threads started by FundFlow outreach messages.
 * Requires `gmail.readonly` scope (opt-in via GMAIL_ENABLE_REPLY_SYNC=true).
 * Never imports unrelated inbox emails and never sends automated replies.
 */
export async function syncRepliesByThreadIds(outreachMessages, onReplyDetected) {
  const { accessToken, doc } = await getValidAccessToken();
  const hasReadScope = (doc.scopes || []).some((s) => s.includes('gmail.readonly'));
  if (!hasReadScope) {
    throw Object.assign(
      new Error('Reply sync requires gmail.readonly scope. Set GMAIL_ENABLE_REPLY_SYNC=true and reconnect Gmail.'),
      { statusCode: 400 }
    );
  }

  let repliesFound = 0;
  for (const msg of outreachMessages) {
    if (!msg.gmailThreadId || msg.repliedAt) continue;
    try {
      const res = await axios.get(
        `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(msg.gmailThreadId)}`,
        {
          params: { format: 'metadata', metadataHeaders: 'From' },
          timeout: 10000,
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      const messages = Array.isArray(res.data?.messages) ? res.data.messages : [];
      const hasExternalReply = messages.some((m) => {
        if (m.id === msg.gmailMessageId) return false;
        const fromHeader = (m.payload?.headers || []).find((h) => h.name?.toLowerCase() === 'from')?.value || '';
        return !fromHeader.toLowerCase().includes(doc.connectedEmail.toLowerCase());
      });

      if (hasExternalReply) {
        repliesFound += 1;
        await onReplyDetected(msg);
      }
    } catch (err) {
      logger.warn('Gmail thread reply check failed', { threadId: msg.gmailThreadId, error: err.message });
    }
  }

  doc.lastReplySyncAt = new Date();
  await doc.save();
  return { checked: outreachMessages.length, repliesFound };
}
