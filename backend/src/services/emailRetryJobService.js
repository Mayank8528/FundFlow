import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { EmailRetryJob, FundingEvent, Notification } from '../models/index.js';
import { buildFundingAlertEmail } from '../templates/emailTemplates.js';
import { deliverEmail, isEmailConfigured } from './emailService.js';
import { markIntegrationStatus } from './integrationStatus.js';
import { logger } from '../utils/logger.js';

const STALE_LOCK_MS = 5 * 60 * 1000;
const RATE_LIMIT_DELAY_MS = 400;
const DEFAULT_BATCH_SIZE = 10;
const MAX_BATCH_SIZE = 25;

let activeLocalJobId = null;

function buildJobId() {
  return `retry-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

export function buildRetryEligibleQuery({ includeExhausted = false } = {}) {
  const base = {
    status: 'failed',
    notificationType: 'immediate',
    processingLock: { $ne: true },
  };
  if (includeExhausted) {
    return base;
  }
  return {
    ...base,
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  };
}

/**
 * Counts failed notifications accurately so the UI can distinguish
 * retryable failures from exhausted (attempts >= maxAttempts) records.
 */
export async function getRetryQueueSummary() {
  const [sent, pending, failedTotal, retryable, exhausted, locked] = await Promise.all([
    Notification.countDocuments({ status: 'sent' }),
    Notification.countDocuments({ status: 'pending' }),
    Notification.countDocuments({ status: 'failed' }),
    Notification.countDocuments({
      status: 'failed',
      notificationType: 'immediate',
      $expr: { $lt: ['$attempts', '$maxAttempts'] },
    }),
    Notification.countDocuments({
      status: 'failed',
      notificationType: 'immediate',
      $expr: { $gte: ['$attempts', '$maxAttempts'] },
    }),
    Notification.countDocuments({ processingLock: true }),
  ]);

  return { sent, pending, failedTotal, retryable, exhausted, locked };
}

/**
 * Recovers any retry jobs and per-notification locks left behind by a crash or restart.
 * Never resends already-sent notifications or mutates exhausted records automatically.
 */
export async function recoverInterruptedRetryJobs({ forceAllRunning = false } = {}) {
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  const jobQuery = forceAllRunning
    ? { status: { $in: ['queued', 'running'] } }
    : { status: { $in: ['queued', 'running'] }, lastHeartbeatAt: { $lte: staleBefore } };

  const [jobRes, lockRes] = await Promise.all([
    EmailRetryJob.updateMany(jobQuery, {
      $set: {
        status: 'interrupted',
        completedAt: new Date(),
        errorMessage: 'Backend restarted or job heartbeat timed out before completion.',
      },
    }),
    Notification.updateMany(
      forceAllRunning
        ? { processingLock: true }
        : { processingLock: true, lockedAt: { $lte: staleBefore } },
      { $set: { processingLock: false, lockedAt: null } }
    ),
  ]);

  if (forceAllRunning) {
    activeLocalJobId = null;
  }

  return {
    interruptedJobs: jobRes.modifiedCount || 0,
    releasedLocks: lockRes.modifiedCount || 0,
  };
}

/**
 * Queues a durable asynchronous email retry job and returns immediately.
 * Throws 409 if another retry job is already queued/running.
 */
export async function queueEmailRetryJob({
  includeExhausted = false,
  batchSize = DEFAULT_BATCH_SIZE,
  createdBy = 'manual',
  deliverFn = deliverEmail,
  autoRun = true,
} = {}) {
  if (!isEmailConfigured() && deliverFn === deliverEmail) {
    throw Object.assign(new Error('Email provider is not configured.'), { statusCode: 503 });
  }

  // Reclaim stale jobs before checking for active conflicts
  await recoverInterruptedRetryJobs({ forceAllRunning: false });

  const existingActive = await EmailRetryJob.findOne({
    status: { $in: ['queued', 'running'] },
  }).select('jobId status startedAt totalCount processedCount');

  if (existingActive || activeLocalJobId) {
    const err = new Error('An email retry job is already in progress. Please wait for it to finish.');
    err.statusCode = 409;
    err.code = 'RETRY_JOB_ACTIVE';
    err.activeJobId = existingActive?.jobId || activeLocalJobId;
    throw err;
  }

  const safeBatch = Math.min(MAX_BATCH_SIZE, Math.max(1, Number.parseInt(batchSize, 10) || DEFAULT_BATCH_SIZE));
  const query = buildRetryEligibleQuery({ includeExhausted: Boolean(includeExhausted) });

  const candidates = await Notification.find(query)
    .sort({ createdAt: 1 })
    .limit(safeBatch)
    .select('_id');

  const jobId = buildJobId();
  const job = await EmailRetryJob.create({
    jobId,
    mode: includeExhausted ? 'include_exhausted' : 'due_only',
    status: 'queued',
    batchSize: safeBatch,
    totalCount: candidates.length,
    targetNotificationIds: candidates.map((c) => c._id),
    lastHeartbeatAt: new Date(),
    createdBy,
  });

  if (candidates.length === 0) {
    job.status = 'completed';
    job.startedAt = new Date();
    job.completedAt = new Date();
    await job.save();
    return job;
  }

  if (autoRun) {
    activeLocalJobId = jobId;
    setImmediate(() => {
      processEmailRetryJob(jobId, { deliverFn }).catch((err) => {
        logger.error('Async email retry job crashed', { jobId, error: err.message });
      });
    });
  }

  return job;
}

/**
 * Executes a queued retry job asynchronously with atomic locking, rate-limit spacing,
 * exhausted-record history preservation, and strict duplicate/outreach protection.
 */
export async function processEmailRetryJob(jobId, { deliverFn = deliverEmail, delayMs = RATE_LIMIT_DELAY_MS } = {}) {
  const job = await EmailRetryJob.findOneAndUpdate(
    { jobId, status: { $in: ['queued', 'running'] } },
    { $set: { status: 'running', startedAt: new Date(), lastHeartbeatAt: new Date() } },
    { new: true }
  );

  if (!job) {
    return null;
  }

  activeLocalJobId = jobId;
  const includeExhausted = job.mode === 'include_exhausted';

  try {
    for (let i = 0; i < job.targetNotificationIds.length; i += 1) {
      const notifId = job.targetNotificationIds[i];

      // Atomic lock acquisition — strictly rejects already-sent, outreach, non-immediate, or locked rows!
      const lockFilter = {
        _id: notifId,
        status: 'failed',
        notificationType: 'immediate',
        processingLock: { $ne: true },
      };
      if (!includeExhausted) {
        lockFilter.$expr = { $lt: ['$attempts', '$maxAttempts'] };
      }

      const notif = await Notification.findOneAndUpdate(
        lockFilter,
        { $set: { processingLock: true, lockedAt: new Date() } },
        { new: true }
      );

      if (!notif) {
        job.skippedCount += 1;
        job.processedCount += 1;
        job.itemResults.push({
          notificationId: notifId,
          subject: '',
          outcome: 'skipped',
          error: 'Already sent, locked, ineligible, or not a failed immediate alert',
        });
        job.lastHeartbeatAt = new Date();
        await job.save();
        continue;
      }

      try {
        const event = await FundingEvent.findById(notif.fundingEvent);
        if (!event) {
          notif.lastError = 'FundingEvent no longer exists';
          notif.nextRetryAt = null;
          notif.processingLock = false;
          notif.lockedAt = null;
          await notif.save();

          job.failedCount += 1;
          job.processedCount += 1;
          job.itemResults.push({
            notificationId: notif._id,
            subject: notif.subject,
            outcome: 'failed',
            error: notif.lastError,
          });
          job.lastHeartbeatAt = new Date();
          await job.save();
          continue;
        }

        // Preserve historical attempts — safely raise maxAttempts only on explicit exhausted retry
        if (includeExhausted && notif.attempts >= notif.maxAttempts) {
          notif.maxAttempts = notif.attempts + 1;
          notif.manualRetryCount = (notif.manualRetryCount || 0) + 1;
          notif.lastManualRetryAt = new Date();
        }

        const { subject, html, text } = buildFundingAlertEmail(event, env.frontendUrl);
        notif.attempts += 1;

        const info = await deliverFn({ to: notif.recipient, subject, html, text });

        notif.status = 'sent';
        notif.sentAt = new Date();
        notif.providerMessageId = info?.messageId || null;
        notif.lastError = null;
        notif.nextRetryAt = null;
        notif.processingLock = false;
        notif.lockedAt = null;
        await notif.save();

        await FundingEvent.updateOne(
          { _id: event._id },
          { $set: { notificationSent: true, notificationSentAt: new Date() } }
        );

        job.sentCount += 1;
        job.processedCount += 1;
        job.itemResults.push({
          notificationId: notif._id,
          subject: notif.subject,
          outcome: 'sent',
          error: null,
        });
      } catch (err) {
        const errMsg = err?.message || 'Email delivery failed';
        notif.lastError = errMsg.slice(0, 400);
        notif.nextRetryAt =
          notif.attempts < notif.maxAttempts
            ? new Date(Date.now() + 10 * 60 * 1000 * notif.attempts)
            : null;
        notif.processingLock = false;
        notif.lockedAt = null;
        await notif.save();

        if (deliverFn === deliverEmail) {
          markIntegrationStatus('gmail', 'Failed', errMsg);
        }

        job.failedCount += 1;
        job.processedCount += 1;
        job.itemResults.push({
          notificationId: notif._id,
          subject: notif.subject,
          outcome: 'failed',
          error: errMsg.slice(0, 200),
        });
      }

      job.lastHeartbeatAt = new Date();
      await job.save();

      // Gentle spacing to respect Brevo HTTPS API rate limits
      if (delayMs > 0 && i < job.targetNotificationIds.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    job.status = 'completed';
    job.completedAt = new Date();
    job.lastHeartbeatAt = new Date();
    await job.save();

    logger.info('Async email retry job completed', {
      jobId,
      mode: job.mode,
      total: job.totalCount,
      sent: job.sentCount,
      failed: job.failedCount,
      skipped: job.skippedCount,
    });

    return job;
  } catch (fatalErr) {
    job.status = 'failed';
    job.errorMessage = fatalErr.message;
    job.completedAt = new Date();
    await job.save().catch(() => {});
    return job;
  } finally {
    if (activeLocalJobId === jobId) activeLocalJobId = null;
  }
}

export async function getRetryJobById(jobId) {
  return EmailRetryJob.findOne({ jobId }).select('-targetNotificationIds');
}

export async function getLatestRetryJob() {
  return EmailRetryJob.findOne({}).sort({ createdAt: -1 }).select('-targetNotificationIds');
}
