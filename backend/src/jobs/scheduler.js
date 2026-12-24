import cron from 'node-cron';
import { env } from '../config/env.js';
import { runMonitoringPipeline, getPipelineRuntimeState } from '../services/monitoringPipeline.js';
import { sendDailyDigestIfDue } from '../services/emailService.js';
import { logger } from '../utils/logger.js';

let scanTask = null;
let digestTask = null;
let activeIntervalMinutes = env.scanIntervalMinutes;
let nextScheduledRunAt = null;

function buildCronExpression(minutes) {
  const safeMin = Math.max(1, Math.min(1440, Math.floor(Number(minutes) || 5)));
  if (safeMin < 60) {
    return `*/${safeMin} * * * *`;
  }
  const hours = Math.max(1, Math.min(23, Math.floor(safeMin / 60)));
  return `0 */${hours} * * *`;
}

function updateNextRunTimestamp() {
  const ms = activeIntervalMinutes * 60 * 1000;
  nextScheduledRunAt = new Date(Date.now() + ms).toISOString();
}

export function startScheduler(options = {}) {
  const enabled = options.enabled ?? env.schedulerEnabled;
  const intervalMinutes = Math.max(1, Number(options.intervalMinutes ?? env.scanIntervalMinutes) || 5);

  stopScheduler();
  activeIntervalMinutes = intervalMinutes;

  if (!enabled) {
    nextScheduledRunAt = null;
    logger.info('FundFlow background scheduler is disabled');
    return;
  }

  const expr = buildCronExpression(intervalMinutes);
  updateNextRunTimestamp();

  scanTask = cron.schedule(expr, async () => {
    updateNextRunTimestamp();
    await runMonitoringPipeline({ trigger: 'scheduled' });
  });

  // Check daily digest every 30 minutes
  digestTask = cron.schedule('*/30 * * * *', async () => {
    await sendDailyDigestIfDue().catch((err) =>
      logger.warn('Daily digest check error', { error: err.message })
    );
  });

  logger.info('FundFlow background scheduler started', {
    cronExpression: expr,
    intervalMinutes,
    nextScheduledRunAt,
  });

  if (options.runOnStartup ?? env.scanOnStartup) {
    setTimeout(() => {
      runMonitoringPipeline({ trigger: 'startup' }).catch((err) =>
        logger.error('Startup scan failed', { error: err.message })
      );
    }, 4000);
  }
}

export function stopScheduler() {
  if (scanTask) {
    scanTask.stop();
    scanTask = null;
  }
  if (digestTask) {
    digestTask.stop();
    digestTask = null;
  }
}

export function rescheduleScheduler(intervalMinutes, enabled = true) {
  startScheduler({ intervalMinutes, enabled, runOnStartup: false });
}

export function getSchedulerStatus() {
  return {
    active: Boolean(scanTask),
    enabled: Boolean(scanTask),
    intervalMinutes: activeIntervalMinutes,
    cronExpression: scanTask ? buildCronExpression(activeIntervalMinutes) : null,
    nextScheduledRunAt,
    ...getPipelineRuntimeState(),
  };
}
