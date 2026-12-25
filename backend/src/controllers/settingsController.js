import { UserSettings } from '../models/index.js';
import { isDbConnected } from '../config/db.js';
import { env, getSafeConfigFlags } from '../config/env.js';
import { getIntegrationsOverview } from '../services/integrationStatus.js';
import { testGeminiConnection } from '../services/aiExtractor.js';
import { sendTestNotification } from '../services/emailService.js';
import { rescheduleScheduler, getSchedulerStatus } from '../jobs/scheduler.js';
import { rescheduleHiringScheduler, getHiringSchedulerStatus } from '../modules/hiring/hiring.scheduler.js';
import { loadDemoRecords, clearDemoRecords } from '../services/demoModeService.js';
import {
  DEFAULT_CANDIDATE_PROFILE,
  DEFAULT_SCORING_WEIGHTS,
  FUNDING_STAGES,
  TECH_INDUSTRIES,
} from '../config/constants.js';

export async function getSettings(req, res, next) {
  try {
    const integrations = getIntegrationsOverview();
    const configFlags = getSafeConfigFlags();
    const scheduler = getSchedulerStatus();

    if (!isDbConnected()) {
      return res.json({
        ok: true,
        dbConnected: false,
        settings: {
          notifications: {
            enabled: true,
            immediateAlerts: true,
            dailyDigest: false,
            indiaOnly: false,
            includeGlobal: true,
            aiAndSaasOnly: false,
            seedAndSeriesAOnly: false,
            minPriorityScore: 60,
            minFundingAmountUsd: 0,
            recipientEmail: '',
          },
          filters: {
            enabledIndustries: TECH_INDUSTRIES,
            enabledStages: FUNDING_STAGES,
            preferIndia: true,
            includeGlobal: true,
          },
          scoringWeights: DEFAULT_SCORING_WEIGHTS,
          candidateProfile: DEFAULT_CANDIDATE_PROFILE,
          scheduler: {
            enabled: env.schedulerEnabled,
            intervalMinutes: env.scanIntervalMinutes,
          },
        },
        integrations,
        configFlags,
        scheduler,
        metadata: { industries: TECH_INDUSTRIES, stages: FUNDING_STAGES },
      });
    }

    let settings = await UserSettings.findOne({ key: 'default' });
    if (!settings) {
      settings = await UserSettings.create({ key: 'default' });
    }

    res.json({
      ok: true,
      dbConnected: true,
      settings,
      integrations,
      configFlags,
      scheduler,
      metadata: { industries: TECH_INDUSTRIES, stages: FUNDING_STAGES },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSettings(req, res, next) {
  try {
    let settings = await UserSettings.findOne({ key: 'default' });
    if (!settings) {
      settings = await UserSettings.create({ key: 'default' });
    }

    const { notifications, filters, scoringWeights, candidateProfile, scheduler, hiringNotifications, hiringScheduler } = req.body || {};

    if (notifications && typeof notifications === 'object') {
      settings.notifications = { ...settings.notifications.toObject(), ...notifications };
    }
    if (filters && typeof filters === 'object') {
      settings.filters = { ...settings.filters.toObject(), ...filters };
    }
    if (scoringWeights && typeof scoringWeights === 'object') {
      settings.scoringWeights = { ...settings.scoringWeights.toObject(), ...scoringWeights };
    }
    if (candidateProfile && typeof candidateProfile === 'object') {
      settings.candidateProfile = { ...settings.candidateProfile.toObject(), ...candidateProfile };
    }
    if (scheduler && typeof scheduler === 'object') {
      const nextEnabled = typeof scheduler.enabled === 'boolean' ? scheduler.enabled : settings.scheduler.enabled;
      const nextInterval = Math.max(1, Math.min(1440, Number(scheduler.intervalMinutes) || settings.scheduler.intervalMinutes));
      settings.scheduler = { enabled: nextEnabled, intervalMinutes: nextInterval };
      rescheduleScheduler(nextInterval, nextEnabled);
    }
    if (hiringNotifications && typeof hiringNotifications === 'object') {
      settings.hiringNotifications = {
        ...(settings.hiringNotifications?.toObject?.() || {}),
        ...hiringNotifications,
      };
    }
    if (hiringScheduler && typeof hiringScheduler === 'object') {
      const nextEnabled = typeof hiringScheduler.enabled === 'boolean' ? hiringScheduler.enabled : settings.hiringScheduler?.enabled ?? true;
      const nextInterval = Math.max(5, Math.min(1440, Number(hiringScheduler.intervalMinutes) || settings.hiringScheduler?.intervalMinutes || 30));
      settings.hiringScheduler = { enabled: nextEnabled, intervalMinutes: nextInterval };
      rescheduleHiringScheduler(nextInterval, nextEnabled);
    }

    await settings.save();
    res.json({ ok: true, settings, scheduler: getSchedulerStatus(), hiringScheduler: getHiringSchedulerStatus() });
  } catch (error) {
    next(error);
  }
}

export async function getIntegrations(req, res) {
  res.json({
    ok: true,
    integrations: getIntegrationsOverview(),
    configFlags: getSafeConfigFlags(),
  });
}

export async function testGemini(req, res, next) {
  try {
    const result = await testGeminiConnection();
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    next(error);
  }
}

export async function sendTestEmail(req, res, next) {
  try {
    const recipient = req.body?.recipient || '';
    const result = await sendTestNotification(recipient);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (error) {
    next(error);
  }
}

export async function seedDemoData(req, res, next) {
  try {
    if (!env.demoModeAllowed) {
      return res.status(403).json({ ok: false, error: 'Demo mode is disabled in this environment.' });
    }
    const result = await loadDemoRecords();
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function removeDemoData(req, res, next) {
  try {
    const result = await clearDemoRecords();
    res.json({ ok: true, ...result });
  } catch (error) {
    next(error);
  }
}
