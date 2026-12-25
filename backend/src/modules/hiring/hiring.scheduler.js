import cron from 'node-cron';
import { env } from '../../config/env.js';
import {
  getHiringRuntimeState,
  runHiringMonitoringPipeline,
  sendJobDigestIfDue,
} from './hiring.service.js';
import { logger } from '../../utils/logger.js';

let hiringTask = null;
let hiringDigestTask = null;
let activeHiringIntervalMinutes = env.hiringScanIntervalMinutes;
let nextHiringRunAt = null;

function buildCron(minutes) {
  const safeMin = Math.max(5, Math.min(1440, Math.floor(Number(minutes) || 30)));
  if (safeMin < 60) return `*/${safeMin} * * * *`;
  const hours = Math.max(1, Math.min(23, Math.floor(safeMin / 60)));
  return `0 */${hours} * * *`;
}

function updateNextRun() {
  nextHiringRunAt = new Date(Date.now() + activeHiringIntervalMinutes * 60 * 1000).toISOString();
}

export function startHiringScheduler(options = {}) {
  const enabled = options.enabled ?? env.hiringScanEnabled;
  const intervalMinutes = Math.max(5, Number(options.intervalMinutes ?? env.hiringScanIntervalMinutes) || 30);

  stopHiringScheduler();
  activeHiringIntervalMinutes = intervalMinutes;

  if (!enabled) {
    nextHiringRunAt = null;
    logger.info('FundFlow V2 hiring scheduler is disabled');
    return;
  }

  const expr = buildCron(intervalMinutes);
  updateNextRun();

  hiringTask = cron.schedule(expr, async () => {
    updateNextRun();
    await runHiringMonitoringPipeline({ trigger: 'scheduled' });
  });

  hiringDigestTask = cron.schedule('15,45 * * * *', async () => {
    await sendJobDigestIfDue().catch((err) =>
      logger.warn('Hiring digest check error', { error: err.message })
    );
  });

  logger.info('FundFlow V2 hiring scheduler started', {
    cronExpression: expr,
    intervalMinutes,
    nextHiringRunAt,
  });
}

export function stopHiringScheduler() {
  if (hiringTask) {
    hiringTask.stop();
    hiringTask = null;
  }
  if (hiringDigestTask) {
    hiringDigestTask.stop();
    hiringDigestTask = null;
  }
}

export function rescheduleHiringScheduler(intervalMinutes, enabled = true) {
  startHiringScheduler({ intervalMinutes, enabled });
}

export function getHiringSchedulerStatus() {
  return {
    active: Boolean(hiringTask),
    enabled: Boolean(hiringTask),
    intervalMinutes: activeHiringIntervalMinutes,
    cronExpression: hiringTask ? buildCron(activeHiringIntervalMinutes) : null,
    nextScheduledRunAt: nextHiringRunAt,
    ...getHiringRuntimeState(),
  };
}
