import { Source, Startup, UserSettings } from '../models/index.js';
import { DEFAULT_SOURCES } from '../sources/defaultSources.js';
import { env, hasSecret } from '../config/env.js';
import { getOrCreateCandidateProfile } from '../modules/candidate/candidate.service.js';
import { logger } from '../utils/logger.js';

/**
 * Idempotently seeds default sources, user settings, V2 candidate profile,
 * and backfills safe default hiring status on existing V1 Startup records.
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
      hiringScheduler: {
        enabled: env.hiringScanEnabled,
        intervalMinutes: env.hiringScanIntervalMinutes,
      },
    });
    logger.info('Seeded default FundFlow user settings');
  }

  // Ensure V2 CandidateProfile exists (idempotent)
  await getOrCreateCandidateProfile();

  // Backward-compatible backfill for V1 startups missing V2 hiring fields
  const backfillRes = await Startup.updateMany(
    { hiringStatus: { $exists: false } },
    {
      $set: {
        hiringStatus: 'Hiring Status Unknown',
        openingsCount: 0,
        lastHiringScanStatus: 'never',
      },
    }
  );
  if (backfillRes.modifiedCount > 0) {
    logger.info('Backfilled V2 hiring defaults on existing V1 startups', { count: backfillRes.modifiedCount });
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
