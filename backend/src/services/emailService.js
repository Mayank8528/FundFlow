import axios from 'axios';
import nodemailer from 'nodemailer';
import { env, hasSecret } from '../config/env.js';
import { FundingEvent, Notification, UserSettings } from '../models/index.js';
import {
  buildDailyDigestEmail,
  buildFundingAlertEmail,
  buildTestEmail,
} from '../templates/emailTemplates.js';
import { doesEventMatchNotificationPrefs } from './fundingFilter.js';
import { markIntegrationStatus } from './integrationStatus.js';
import { logger } from '../utils/logger.js';

let cachedTransporter = null;

export function isEmailConfigured() {
  return (
    hasSecret(env.brevoApiKey) ||
    hasSecret(env.resendApiKey) ||
    (hasSecret(env.gmailUser) && hasSecret(env.gmailAppPassword))
  );
}

function getTransporter() {
  if (!hasSecret(env.gmailUser) || !hasSecret(env.gmailAppPassword)) return null;
  if (cachedTransporter) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.gmailUser,
      pass: env.gmailAppPassword,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return cachedTransporter;
}

export function resolveRecipient(settings) {
  const fromSettings = settings?.notifications?.recipientEmail?.trim();
  return fromSettings || env.notificationEmail || env.gmailUser || '';
}

export async function deliverEmail({ to, subject, html, text }) {
  const fromEmail = env.emailFrom || env.gmailUser || env.notificationEmail;

  // 1. Brevo HTTPS API (works on Render Free tier — port 443, no SMTP block)
  if (hasSecret(env.brevoApiKey)) {
    if (!fromEmail) {
      throw new Error('Set EMAIL_FROM (your verified sender email in Brevo) in environment variables.');
    }
    try {
      const response = await axios.post(
        'https://api.brevo.com/v3/smtp/email',
        {
          sender: { name: 'FundFlow Radar', email: fromEmail },
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        },
        {
          timeout: 12000,
          headers: {
            'api-key': env.brevoApiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        }
      );
      markIntegrationStatus('gmail', 'Tested', null);
      return { messageId: response.data?.messageId || null, provider: 'brevo_api' };
    } catch (error) {
      const msg = error.response?.data?.message || error.message;
      throw new Error(`Brevo API error: ${msg}`);
    }
  }

  // 2. Resend HTTPS API (optional alternative — port 443)
  if (hasSecret(env.resendApiKey)) {
    const resendFrom = env.emailFrom || 'FundFlow Radar <onboarding@resend.dev>';
    try {
      const response = await axios.post(
        'https://api.resend.com/emails',
        {
          from: resendFrom,
          to: [to],
          subject,
          html,
          text,
        },
        {
          timeout: 12000,
          headers: {
            Authorization: `Bearer ${env.resendApiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );
      markIntegrationStatus('gmail', 'Tested', null);
      return { messageId: response.data?.id || null, provider: 'resend_api' };
    } catch (error) {
      const msg = error.response?.data?.message || error.message;
      throw new Error(`Resend API error: ${msg}`);
    }
  }

  // 3. Gmail SMTP fallback (local dev & paid Render Starter)
  const transporter = getTransporter();
  if (!transporter) {
    throw new Error('Email is not configured. Set BREVO_API_KEY (recommended for Render Free) or GMAIL_USER / GMAIL_APP_PASSWORD.');
  }

  const info = await transporter.sendMail({
    from: `"FundFlow Radar" <${env.gmailUser}>`,
    to,
    subject,
    html,
    text,
  });

  markIntegrationStatus('gmail', 'Tested', null);
  return info;
}

/**
 * Queues & immediately attempts to send an email alert for a newly created FundingEvent.
 * Uses a unique dedupeKey so duplicate notifications are impossible.
 */
export async function queueAndSendFundingAlert(event, settings) {
  const prefs = settings?.notifications || {};
  if (!prefs.enabled || !prefs.immediateAlerts) {
    return { status: 'skipped', reason: 'Immediate alerts disabled' };
  }

  const eligibility = doesEventMatchNotificationPrefs(event, prefs);
  if (!eligibility.matches) {
    return { status: 'skipped', reason: eligibility.reason };
  }

  const recipient = resolveRecipient(settings);
  if (!recipient) {
    return { status: 'skipped', reason: 'No notification recipient email configured' };
  }

  const dedupeKey = `immediate:${event._id}`;
  const existing = await Notification.findOne({ dedupeKey });
  if (existing) {
    return { status: 'duplicate', notification: existing };
  }

  const { subject, html, text } = buildFundingAlertEmail(event, env.frontendUrl);

  const notification = await Notification.create({
    fundingEvent: event._id,
    notificationType: 'immediate',
    dedupeKey,
    recipient,
    subject,
    status: 'pending',
    attempts: 0,
    maxAttempts: 3,
    nextRetryAt: new Date(),
  });

  if (!isEmailConfigured()) {
    notification.status = 'failed';
    notification.attempts = 1;
    notification.lastError = 'GMAIL_USER / GMAIL_APP_PASSWORD not configured';
    notification.nextRetryAt = null;
    await notification.save();
    return { status: 'failed', reason: notification.lastError, notification };
  }

  try {
    notification.attempts += 1;
    const info = await deliverEmail({ to: recipient, subject, html, text });
    notification.status = 'sent';
    notification.sentAt = new Date();
    notification.providerMessageId = info.messageId || null;
    notification.lastError = null;
    notification.nextRetryAt = null;
    await notification.save();

    await FundingEvent.updateOne(
      { _id: event._id },
      { $set: { notificationSent: true, notificationSentAt: new Date() } }
    );

    logger.info('Sent funding alert email', { startup: event.startupName, recipient });
    return { status: 'sent', notification };
  } catch (error) {
    notification.status = 'failed';
    notification.lastError = error.message;
    notification.nextRetryAt = new Date(Date.now() + 5 * 60 * 1000 * notification.attempts);
    await notification.save();
    markIntegrationStatus('gmail', 'Failed', error.message);
    logger.error('Failed to send funding alert email', { startup: event.startupName, error: error.message });
    return { status: 'failed', reason: error.message, notification };
  }
}

/**
 * Retries previously failed immediate notifications whose backoff timer has elapsed.
 */
export async function retryFailedNotifications() {
  if (!isEmailConfigured()) return { retried: 0, sent: 0 };

  const candidates = await Notification.find({
    status: 'failed',
    notificationType: 'immediate',
    nextRetryAt: { $ne: null, $lte: new Date() },
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  }).limit(10);

  let sent = 0;
  for (const notif of candidates) {
    try {
      const event = await FundingEvent.findById(notif.fundingEvent);
      if (!event) {
        notif.nextRetryAt = null;
        notif.lastError = 'FundingEvent no longer exists';
        await notif.save();
        continue;
      }

      const { subject, html, text } = buildFundingAlertEmail(event, env.frontendUrl);
      notif.attempts += 1;
      const info = await deliverEmail({ to: notif.recipient, subject, html, text });
      notif.status = 'sent';
      notif.sentAt = new Date();
      notif.providerMessageId = info.messageId || null;
      notif.lastError = null;
      notif.nextRetryAt = null;
      await notif.save();

      await FundingEvent.updateOne(
        { _id: event._id },
        { $set: { notificationSent: true, notificationSentAt: new Date() } }
      );
      sent += 1;
    } catch (error) {
      notif.lastError = error.message;
      notif.nextRetryAt =
        notif.attempts < notif.maxAttempts ? new Date(Date.now() + 10 * 60 * 1000 * notif.attempts) : null;
      await notif.save();
      markIntegrationStatus('gmail', 'Failed', error.message);
    }
  }

  return { retried: candidates.length, sent };
}

/**
 * Sends a daily digest email if enabled and not yet sent today.
 */
export async function sendDailyDigestIfDue() {
  const settings = await UserSettings.findOne({ key: 'default' });
  if (!settings?.notifications?.enabled || !settings?.notifications?.dailyDigest) {
    return { sent: false, reason: 'Daily digest disabled' };
  }
  if (!isEmailConfigured()) {
    return { sent: false, reason: 'Email not configured' };
  }

  const now = new Date();
  if (now.getUTCHours() < env.dailyDigestHourUtc) {
    return { sent: false, reason: 'Before configured digest hour' };
  }

  const todayKey = now.toISOString().slice(0, 10);
  const dedupeKey = `digest:${todayKey}`;
  if (await Notification.findOne({ dedupeKey })) {
    return { sent: false, reason: 'Already sent today' };
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const events = await FundingEvent.find({
    isDemo: false,
    detectedAt: { $gte: since },
    priorityScore: { $gte: settings.notifications.minPriorityScore || 60 },
  })
    .sort({ priorityScore: -1 })
    .limit(20);

  if (events.length === 0) {
    return { sent: false, reason: 'No qualifying events in last 24h' };
  }

  const recipient = resolveRecipient(settings);
  if (!recipient) return { sent: false, reason: 'No recipient email configured' };

  const { subject, html, text } = buildDailyDigestEmail(events, env.frontendUrl);
  const notif = await Notification.create({
    notificationType: 'digest',
    dedupeKey,
    recipient,
    subject,
    status: 'pending',
    attempts: 1,
    includedEventIds: events.map((e) => e._id),
  });

  try {
    const info = await deliverEmail({ to: recipient, subject, html, text });
    notif.status = 'sent';
    notif.sentAt = new Date();
    notif.providerMessageId = info.messageId || null;
    await notif.save();
    settings.lastDailyDigestSentAt = new Date();
    await settings.save();
    return { sent: true, count: events.length };
  } catch (error) {
    notif.status = 'failed';
    notif.lastError = error.message;
    await notif.save();
    markIntegrationStatus('gmail', 'Failed', error.message);
    return { sent: false, reason: error.message };
  }
}

/**
 * Sends a test email to confirm Gmail SMTP configuration.
 */
export async function sendTestNotification(customRecipient) {
  if (!isEmailConfigured()) {
    markIntegrationStatus('gmail', 'Not Configured', 'GMAIL_USER / GMAIL_APP_PASSWORD not set');
    return {
      ok: false,
      status: 'Not Configured',
      message: 'Set GMAIL_USER and GMAIL_APP_PASSWORD in backend/.env to enable email delivery.',
    };
  }

  const settings = await UserSettings.findOne({ key: 'default' }).catch(() => null);
  const recipient = (customRecipient || resolveRecipient(settings) || '').trim();
  if (!recipient) {
    return { ok: false, status: 'Failed', message: 'No recipient email address specified.' };
  }

  const { subject, html, text } = buildTestEmail(recipient);
  const dedupeKey = `test:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  try {
    const info = await deliverEmail({ to: recipient, subject, html, text });
    if (Notification.db?.readyState === 1) {
      await Notification.create({
        notificationType: 'test',
        dedupeKey,
        recipient,
        subject,
        status: 'sent',
        attempts: 1,
        sentAt: new Date(),
        providerMessageId: info.messageId || null,
      });
    }
    return { ok: true, status: 'Tested', recipient, message: `Test email sent to ${recipient}.` };
  } catch (error) {
    markIntegrationStatus('gmail', 'Failed', error.message);
    if (Notification.db?.readyState === 1) {
      await Notification.create({
        notificationType: 'test',
        dedupeKey,
        recipient,
        subject,
        status: 'failed',
        attempts: 1,
        lastError: error.message,
      }).catch(() => {});
    }
    return { ok: false, status: 'Failed', message: error.message };
  }
}
