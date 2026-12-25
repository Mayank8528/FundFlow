import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { seedDefaults } from './services/sourceSeeder.js';
import { recoverInterruptedRetryJobs } from './services/emailRetryJobService.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';
import {
  startHiringScheduler,
  stopHiringScheduler,
} from './modules/hiring/hiring.scheduler.js';
import {
  startFollowUpScheduler,
  stopFollowUpScheduler,
} from './modules/outreach/followup.scheduler.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  const dbConnected = await connectDB();

  let schedulerOptions = {
    enabled: env.schedulerEnabled,
    intervalMinutes: env.scanIntervalMinutes,
    runOnStartup: env.scanOnStartup,
  };
  let hiringSchedulerOptions = {
    enabled: env.hiringScanEnabled,
    intervalMinutes: env.hiringScanIntervalMinutes,
  };

  if (dbConnected) {
    const { settings } = await seedDefaults();
    const recovery = await recoverInterruptedRetryJobs({ forceAllRunning: true });
    if (recovery.interruptedJobs > 0 || recovery.releasedLocks > 0) {
      logger.warn('Recovered interrupted email retry jobs on startup', recovery);
    }
    if (settings?.scheduler) {
      schedulerOptions = {
        enabled: settings.scheduler.enabled ?? env.schedulerEnabled,
        intervalMinutes: settings.scheduler.intervalMinutes ?? env.scanIntervalMinutes,
        runOnStartup: env.scanOnStartup,
      };
    }
    if (settings?.hiringScheduler) {
      hiringSchedulerOptions = {
        enabled: settings.hiringScheduler.enabled ?? env.hiringScanEnabled,
        intervalMinutes: settings.hiringScheduler.intervalMinutes ?? env.hiringScanIntervalMinutes,
      };
    }
  }

  const server = app.listen(env.port, () => {
    logger.info(`FundFlow backend listening on port ${env.port}`, {
      env: env.nodeEnv,
      dbConnected,
      schedulerEnabled: schedulerOptions.enabled,
      scanIntervalMinutes: schedulerOptions.intervalMinutes,
      hiringSchedulerEnabled: hiringSchedulerOptions.enabled,
      hiringScanIntervalMinutes: hiringSchedulerOptions.intervalMinutes,
    });
  });

  if (dbConnected) {
    startScheduler(schedulerOptions);
    startHiringScheduler(hiringSchedulerOptions);
    startFollowUpScheduler();
  }

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down FundFlow gracefully...`);
    stopScheduler();
    stopHiringScheduler();
    stopFollowUpScheduler();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((error) => {
  logger.error('FundFlow failed to bootstrap', { error: error.message });
  process.exit(1);
});
