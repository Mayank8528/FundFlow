import { Source, UserSettings } from '../models/index.js';
import { DEFAULT_SOURCES } from '../sources/defaultSources.js';
import { env, hasSecret } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Idempotently seeds default sources and user settings into MongoDB.
 */
export async function seedDefaults() {
  let settings = await UserSettings.findOne({ key: 'default' });
  if (!settings) {
    settings = await UserSettings.create({
      key: 'default',
      notifications: {
        recipientEmail: env.notificationEmail || '',
      },
      scheduler: {
        enabled: env.schedulerEnabled,
        intervalMinutes: env.scanIntervalMinutes,
      },
    });
    logger.info('Seeded default FundFlow user settings');
  }

  let createdCount = 0;
  for (const src of DEFAULT_SOURCES) {
    const existing = await Source.findOne({ name: src.name });
    if (!existing) {
      const shouldActivateNewsApi = src.provider === 'newsapi' && hasSecret(env.newsApiKey);
      await Source.create({
        ...src,
        active: src.provider === 'newsapi' ? shouldActivateNewsApi : src.active,
      });
      createdCount += 1;
    }
  }

  if (createdCount > 0) {
    logger.info('Seeded default funding news sources', { count: createdCount });
  }

  return { createdSources: createdCount, settings };
}
