import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { seedDefaults } from './services/sourceSeeder.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  const dbConnected = await connectDB();

  let schedulerOptions = {
    enabled: env.schedulerEnabled,
    intervalMinutes: env.scanIntervalMinutes,
    runOnStartup: env.scanOnStartup,
  };

  if (dbConnected) {
    const { settings } = await seedDefaults();
    if (settings?.scheduler) {
      schedulerOptions = {
        enabled: settings.scheduler.enabled ?? env.schedulerEnabled,
        intervalMinutes: settings.scheduler.intervalMinutes ?? env.scanIntervalMinutes,
        runOnStartup: env.scanOnStartup,
      };
    }
  }

  const server = app.listen(env.port, () => {
    logger.info(`FundFlow backend listening on port ${env.port}`, {
      env: env.nodeEnv,
      dbConnected,
      schedulerEnabled: schedulerOptions.enabled,
      scanIntervalMinutes: schedulerOptions.intervalMinutes,
    });
  });

  if (dbConnected) {
    startScheduler(schedulerOptions);
  }

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down FundFlow gracefully...`);
    stopScheduler();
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
