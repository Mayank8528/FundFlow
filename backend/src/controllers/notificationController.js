import { Notification } from '../models/index.js';
import {
  getLatestRetryJob,
  getRetryJobById,
  getRetryQueueSummary,
  queueEmailRetryJob,
} from '../services/emailRetryJobService.js';

export async function listNotifications(req, res, next) {
  try {
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || '30', 10) || 30));
    const items = await Notification.find({})
      .populate('fundingEvent', 'startupName fundingStage fundingAmount priorityScore')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function retryNotifications(req, res, next) {
  try {
    const includeExhausted = Boolean(req.body?.includeExhausted);
    const batchSize = req.body?.batchSize;
    const createdBy = req.auth?.method || 'manual';

    const job = await queueEmailRetryJob({
      includeExhausted,
      batchSize,
      createdBy,
    });

    const httpStatus = job.status === 'completed' ? 200 : 202;
    res.status(httpStatus).json({
      ok: true,
      jobId: job.jobId,
      status: job.status,
      mode: job.mode,
      totalCount: job.totalCount,
      processedCount: job.processedCount,
      sentCount: job.sentCount,
      failedCount: job.failedCount,
      skippedCount: job.skippedCount,
      completedAt: job.completedAt,
      pollUrl: `/api/notifications/retry/${job.jobId}`,
      message:
        job.totalCount === 0
          ? 'No matching failed notifications to retry.'
          : `Retry job queued for ${job.totalCount} notification(s).`,
    });
  } catch (error) {
    if (error.code === 'RETRY_JOB_ACTIVE') {
      return res.status(409).json({
        ok: false,
        code: error.code,
        activeJobId: error.activeJobId,
        error: error.message,
      });
    }
    next(error);
  }
}

export async function getRetryLatest(req, res, next) {
  try {
    const [latestJob, queue] = await Promise.all([
      getLatestRetryJob(),
      getRetryQueueSummary(),
    ]);
    res.json({ ok: true, job: latestJob, queue });
  } catch (error) {
    next(error);
  }
}

export async function getRetryStatus(req, res, next) {
  try {
    const job = await getRetryJobById(req.params.jobId);
    if (!job) {
      return res.status(404).json({ ok: false, error: 'Retry job not found.' });
    }
    const queue = await getRetryQueueSummary();
    res.json({ ok: true, job, queue });
  } catch (error) {
    next(error);
  }
}
