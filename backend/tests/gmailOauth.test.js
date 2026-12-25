import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOAuthState,
  decryptToken,
  encryptToken,
  verifyOAuthState,
} from '../src/modules/gmail/gmail.crypto.js';
import {
  buildMimeMessage,
  getRequiredGmailScopes,
} from '../src/modules/gmail/gmail.service.js';
import { GmailConnection } from '../src/modules/gmail/gmail.model.js';
import { OutreachMessage } from '../src/modules/outreach/outreach.model.js';
import { sendApprovedEmailOutreach } from '../src/modules/outreach/outreach.service.js';

test('encryptToken / decryptToken round-trips via AES-256-GCM with unique IVs and tamper detection', () => {
  const secret = 'ya29.test-access-token-12345';
  const encA = encryptToken(secret);
  const encB = encryptToken(secret);

  assert.notEqual(encA, encB, 'each encryption must use a fresh random IV');
  assert.equal(encA.split('.').length, 3);
  assert.equal(decryptToken(encA), secret);
  assert.equal(decryptToken(encB), secret);

  // Tamper with ciphertext / auth tag (flip a real byte in the authTag buffer)
  const parts = encA.split('.');
  const tagBuf = Buffer.from(parts[1], 'base64url');
  tagBuf[0] ^= 0xff;
  const tamperedTag = tagBuf.toString('base64url');
  assert.throws(() => decryptToken(`${parts[0]}.${tamperedTag}.${parts[2]}`));
  assert.throws(() => decryptToken('not.a.valid.token'));
  assert.equal(encryptToken(''), null);
  assert.equal(decryptToken(null), null);
});

test('OAuth state HMAC signs, validates, rejects tampering and rejects expiry', () => {
  const nowMs = Date.now();
  const state = createOAuthState({ nowMs, ttlSeconds: 60 });

  assert.deepEqual(verifyOAuthState(state, { nowMs: nowMs + 10_000 }), { valid: true });
  assert.deepEqual(verifyOAuthState(state, { nowMs: nowMs + 61_000 }), { valid: false, reason: 'expired' });
  assert.deepEqual(verifyOAuthState(`${state}x`, { nowMs }), { valid: false, reason: 'invalid_signature' });
  assert.deepEqual(verifyOAuthState('malformed', { nowMs }), { valid: false, reason: 'malformed' });
  assert.deepEqual(verifyOAuthState('', { nowMs }), { valid: false, reason: 'missing' });
});

test('getRequiredGmailScopes enforces minimum gmail.send scope unless reply sync is explicitly enabled', () => {
  const defaultScopes = getRequiredGmailScopes({ includeReplySync: false });
  assert.ok(defaultScopes.includes('https://www.googleapis.com/auth/gmail.send'));
  assert.ok(!defaultScopes.includes('https://www.googleapis.com/auth/gmail.readonly'));

  const syncScopes = getRequiredGmailScopes({ includeReplySync: true });
  assert.ok(syncScopes.includes('https://www.googleapis.com/auth/gmail.send'));
  assert.ok(syncScopes.includes('https://www.googleapis.com/auth/gmail.readonly'));
});

test('buildMimeMessage builds plain text and multipart PDF attachment emails cleanly', () => {
  const plain = buildMimeMessage({
    from: 'candidate@gmail.com',
    to: 'founder@startup.io',
    subject: 'Backend Engineer — Hello 🚀',
    body: 'Hi there,\n\nExcited about your team.',
  });
  assert.ok(plain.includes('From: candidate@gmail.com'));
  assert.ok(plain.includes('To: founder@startup.io'));
  assert.ok(plain.includes('Subject: =?UTF-8?B?'));
  assert.ok(plain.includes('Content-Type: text/plain; charset="UTF-8"'));
  assert.ok(plain.includes('Excited about your team.'));

  const pdfBuf = Buffer.from('%PDF-1.4\nmock resume content');
  const withAttachment = buildMimeMessage({
    from: 'candidate@gmail.com',
    to: 'founder@startup.io',
    subject: 'Role Inquiry',
    body: 'Please find my resume attached.',
    attachment: {
      filename: 'Mayank Resume.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    },
  });
  assert.ok(withAttachment.includes('Content-Type: multipart/mixed; boundary="fundflow_'));
  assert.ok(withAttachment.includes('Content-Disposition: attachment; filename="Mayank Resume.pdf"'));
  assert.ok(withAttachment.includes(pdfBuf.toString('base64')));
});

test('GmailConnection schema hides encrypted tokens from default projections', () => {
  assert.equal(GmailConnection.schema.path('encryptedAccessToken').options.select, false);
  assert.equal(GmailConnection.schema.path('encryptedRefreshToken').options.select, false);
});

test('sendApprovedEmailOutreach blocks duplicate sends (409), unapproved drafts (403), and non-email channels (400)', async () => {
  const origFindById = OutreachMessage.findById;

  try {
    // 1. Already sent (duplicate send prevention)
    OutreachMessage.findById = () => ({
      populate: async () => ({
        _id: 'm1',
        approvalStatus: 'sent',
        gmailMessageId: '18f123abc',
        channel: 'email',
        contactId: { publicEmail: 'a@b.com' },
      }),
    });
    await assert.rejects(
      () => sendApprovedEmailOutreach('m1'),
      (err) => err.statusCode === 409
    );

    // 2. Unapproved draft (hard approval gate)
    OutreachMessage.findById = () => ({
      populate: async () => ({
        _id: 'm2',
        approvalStatus: 'draft',
        gmailMessageId: null,
        channel: 'email',
        contactId: { publicEmail: 'a@b.com' },
      }),
    });
    await assert.rejects(
      () => sendApprovedEmailOutreach('m2'),
      (err) => err.statusCode === 403
    );

    // 3. LinkedIn channel cannot be auto-sent
    OutreachMessage.findById = () => ({
      populate: async () => ({
        _id: 'm3',
        approvalStatus: 'approved',
        gmailMessageId: null,
        channel: 'linkedin_connection',
        contactId: { publicEmail: 'a@b.com' },
      }),
    });
    await assert.rejects(
      () => sendApprovedEmailOutreach('m3'),
      (err) => err.statusCode === 400
    );

    // 4. Missing contact email
    OutreachMessage.findById = () => ({
      populate: async () => ({
        _id: 'm4',
        approvalStatus: 'approved',
        gmailMessageId: null,
        channel: 'email',
        contactId: { publicEmail: null },
      }),
    });
    await assert.rejects(
      () => sendApprovedEmailOutreach('m4'),
      (err) => err.statusCode === 400
    );
  } finally {
    OutreachMessage.findById = origFindById;
  }
});
