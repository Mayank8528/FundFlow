import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { isDbConnected } from '../../config/db.js';
import { FundingEvent, Startup, UserSettings } from '../../models/index.js';
import { getOrCreateCandidateProfile } from '../candidate/candidate.service.js';
import { Job, HiringScan, JobNotification } from './hiring.model.js';
import {
  fetchFromCareersPage,
  fetchPublicHiringSignalsForStartup,
  fetchPublicJobBoardsForStartups,
} from './hiring.discovery.js';
import { extractJobInfo } from './hiring.extractor.js';
import { calculateJobMatchScore, calculateOpportunityScore, isJobRoleEligible } from './hiring.matcher.js';
import {
  computeStartupHiringStatus,
  shouldMarkJobExpired,
  verifyJobUrlLive,
} from './hiring.verifier.js';
import { deliverEmail, isEmailConfigured, resolveRecipient } from '../../services/emailService.js';
import { buildJobAlertEmail, buildJobDigestEmail } from '../../templates/emailTemplates.js';
import { normalizeUrl } from '../../utils/urlNormalizer.js';
import { normalizeStartupName, normalizeTitle } from '../../utils/textUtils.js';
import { logger } from '../../utils/logger.js';

let isHiringScanRunning = false;
let currentHiringScanStartedAt = null;
let lastHiringScanCompletedAt = null;

export function getHiringRuntimeState() {
  return {
    isHiringScanRunning,
    currentHiringScanStartedAt,
    lastHiringScanCompletedAt,
  };
}

/**
 * Generates a unique normalized job identity from company, title, location, and URL.
 */
export function buildNormalizedJobKey({ companyName, jobTitle, location, applicationUrl, sourceUrl }) {
  const normCompany = normalizeStartupName(companyName);
  const normTitle = normalizeTitle(jobTitle);
  const normLoc = String(location || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
  const normUrl = normalizeUrl(applicationUrl || sourceUrl || '');
  const raw = `${normCompany}::${normTitle}::${normLoc}::${normUrl}`;
  const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 14);
  return `${normCompany.replace(/\s+/g, '-') || 'co'}-${normTitle.replace(/\s+/g, '-').slice(0, 36) || 'role'}-${hash}`;
}

function appendTimeline(startup, entry) {
  const current = Array.isArray(startup.hiringTimeline) ? startup.hiringTimeline : [];
  startup.hiringTimeline = [entry, ...current].slice(0, 40);
}

/**
 * Sends a deduplicated V2 job notification email via V1's verified Gmail SMTP transport.
 */
export async function sendJobNotificationIfEligible(job, startup, settings, notificationType) {
  const prefs = settings?.hiringNotifications || {};
  if (prefs.enabled === false || !prefs.immediateAlerts) {
    return { status: 'skipped', reason: 'Hiring alerts disabled' };
  }

  const minScore = Number.isFinite(prefs.minMatchScore) ? prefs.minMatchScore : env.minJobMatchScore;

  // Enforce reliability rules per event type
  if (notificationType === 'new_verified' && !prefs.alertOnVerified) {
    return { status: 'skipped', reason: 'alertOnVerified disabled' };
  }
  if (notificationType === 'saved_startup_job' && !prefs.alertOnSavedStartup) {
    return { status: 'skipped', reason: 'alertOnSavedStartup disabled' };
  }
  if (notificationType === 'expired' && !prefs.alertOnExpired) {
    return { status: 'skipped', reason: 'alertOnExpired disabled' };
  }

  if (notificationType !== 'expired') {
    // HARD relevance gate: never email support/sales/marketing/operations/non-technical roles
    // unless explicitly opted in via candidate profile.
    const candidatePrefs = settings?.candidateProfile || {};
    const eligibleRole =
      typeof job.isRoleEligible === 'boolean'
        ? job.isRoleEligible
        : isJobRoleEligible(job.roleCategory, candidatePrefs);
    if (!eligibleRole && !prefs.includeNonCoreRoles) {
      return {
        status: 'skipped',
        reason: `Excluded role category (${job.roleCategory || 'non-core'}) suppressed from alerts`,
      };
    }

    if (job.verificationStatus !== 'Verified' && !prefs.includeUnverifiedSignals && notificationType !== 'saved_startup_job') {
      return { status: 'skipped', reason: 'Unverified job signal skipped per preferences' };
    }
    if (notificationType === 'high_match' && job.matchScore < minScore) {
      return { status: 'skipped', reason: `Match score ${job.matchScore} below threshold ${minScore}` };
    }
    if (job.matchScore < minScore && notificationType !== 'saved_startup_job') {
      return { status: 'skipped', reason: `Match score ${job.matchScore} below threshold ${minScore}` };
    }
    if (
      Array.isArray(prefs.jobTypes) &&
      prefs.jobTypes.length > 0 &&
      job.jobType !== 'Unknown' &&
      !prefs.jobTypes.includes(job.jobType)
    ) {
      return { status: 'skipped', reason: `Job type ${job.jobType} excluded` };
    }
    if (prefs.locationPreference && prefs.locationPreference.trim()) {
      const targetLoc = prefs.locationPreference.trim().toLowerCase();
      const jobLoc = String(job.location || '').toLowerCase();
      const isRemote = job.workMode === 'Remote';
      if (!isRemote && jobLoc && !jobLoc.includes(targetLoc)) {
        return { status: 'skipped', reason: `Location does not match ${prefs.locationPreference}` };
      }
    }
  }

  const recipient = resolveRecipient(settings);
  if (!recipient) return { status: 'skipped', reason: 'No recipient email configured' };

  const dedupeKey = `job:${job._id}:${notificationType}`;
  const existing = await JobNotification.findOne({ dedupeKey });
  if (existing) return { status: 'duplicate' };

  const { subject, html, text } = buildJobAlertEmail(job, {
    notificationType,
    dashboardUrl: env.frontendUrl,
  });

  const notif = await JobNotification.create({
    jobId: job._id,
    recipient,
    notificationType,
    dedupeKey,
    subject,
    status: 'pending',
    attempts: 1,
  });

  if (!isEmailConfigured()) {
    notif.status = 'failed';
    notif.lastError = 'Gmail SMTP not configured';
    await notif.save();
    return { status: 'failed', reason: notif.lastError };
  }

  try {
    await deliverEmail({ to: recipient, subject, html, text });
    notif.status = 'sent';
    notif.sentAt = new Date();
    await notif.save();
    logger.info('Sent V2 job alert email', { company: job.companyName, role: job.jobTitle, notificationType });
    return { status: 'sent', notification: notif };
  } catch (error) {
    notif.status = 'failed';
    notif.lastError = error.message;
    await notif.save();
    return { status: 'failed', reason: error.message };
  }
}

export async function sendJobDigestIfDue() {
  const settings = await UserSettings.findOne({ key: 'default' });
  const prefs = settings?.hiringNotifications || {};
  if (!prefs.enabled || !prefs.dailyDigest || !isEmailConfigured()) {
    return { sent: false, reason: 'Job digest disabled or email unconfigured' };
  }

  const now = new Date();
  if (now.getUTCHours() < env.dailyDigestHourUtc) {
    return { sent: false, reason: 'Before digest hour' };
  }

  const today = now.toISOString().slice(0, 10);
  const dedupeKey = `job-digest:${today}`;
  if (await JobNotification.findOne({ dedupeKey })) {
    return { sent: false, reason: 'Already sent today' };
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const jobs = await Job.find({
    isDemo: false,
    status: { $ne: 'Expired' },
    isRoleEligible: true,
    discoveredAt: { $gte: since },
    matchScore: { $gte: prefs.minMatchScore ?? env.minJobMatchScore },
  })
    .sort({ matchScore: -1, opportunityScore: -1 })
    .limit(20);

  if (jobs.length === 0) return { sent: false, reason: 'No qualifying jobs in last 24h' };

  const recipient = resolveRecipient(settings);
  if (!recipient) return { sent: false, reason: 'No recipient email configured' };

  const { subject, html, text } = buildJobDigestEmail(jobs, env.frontendUrl);
  const notif = await JobNotification.create({
    notificationType: 'digest',
    dedupeKey,
    recipient,
    subject,
    status: 'pending',
    attempts: 1,
  });

  try {
    await deliverEmail({ to: recipient, subject, html, text });
    notif.status = 'sent';
    notif.sentAt = new Date();
    await notif.save();
    settings.lastHiringDigestSentAt = new Date();
    await settings.save();
    return { sent: true, count: jobs.length };
  } catch (error) {
    notif.status = 'failed';
    notif.lastError = error.message;
    await notif.save();
    return { sent: false, reason: error.message };
  }
}

async function processDiscoveredRawJob(rawItem, startup, candidateProfile, settings, latestFundingEvent, counters) {
  const extractedResult = await extractJobInfo({
    ...rawItem,
    companyName: startup.name,
  });
  if (extractedResult.error) counters.geminiFailures += 1;

  const extracted = extractedResult.data;
  if (!extracted.jobTitle || (!extracted.isSoftwareEngineeringRole && extracted.relevanceScore < 45)) {
    return null;
  }

  // Filter out non-job news unless clearly a hiring signal
  const isVacancy = Boolean(extracted.isActualVacancy);
  const jobKey = buildNormalizedJobKey({
    companyName: startup.name,
    jobTitle: extracted.jobTitle,
    location: extracted.location,
    applicationUrl: extracted.applicationUrl,
    sourceUrl: extracted.sourceUrl,
  });

  const existing = await Job.findOne({ normalizedJobKey: jobKey });
  const match = calculateJobMatchScore(extracted, candidateProfile);
  const fundingDate = latestFundingEvent?.announcementDate || latestFundingEvent?.detectedAt || startup.latestDiscoveredAt;
  const opp = calculateOpportunityScore({
    matchScore: match.matchScore,
    publishedDate: extracted.publishedDate,
    discoveredAt: new Date(),
    fundingDate,
    sourceReliability: rawItem.sourceReliability ?? 72,
  });

  if (existing) {
    counters.duplicatesIgnored += 1;
    existing.consecutiveMissingScans = 0;

    // Upgrade unverified → verified if newly confirmed on official source
    const becameVerified = existing.verificationStatus === 'Unverified' && extracted.verificationStatus === 'Verified';
    if (becameVerified) {
      existing.verificationStatus = 'Verified';
      existing.lastVerifiedAt = new Date();
      counters.jobsVerified += 1;
      appendTimeline(startup, {
        eventType: 'job_verified',
        summary: `Verified opening: ${existing.jobTitle}`,
        jobId: existing._id,
        sourceUrl: extracted.applicationUrl || extracted.sourceUrl,
        occurredAt: new Date(),
      });
      await sendJobNotificationIfEligible(existing, startup, settings, 'became_verified');
    }

    if (!existing.applicationUrl && extracted.applicationUrl) {
      existing.applicationUrl = extracted.applicationUrl;
    }
    existing.roleCategory = match.roleCategory;
    existing.isRoleEligible = match.isRoleEligible;
    existing.matchScore = match.matchScore;
    existing.matchDetails = match.matchDetails;
    existing.opportunityScore = opp.opportunityScore;
    existing.opportunityBreakdown = opp.opportunityBreakdown;
    await existing.save();
    return { action: 'duplicate', job: existing };
  }

  // Track relevant vs irrelevant roles explicitly
  if (!match.isRoleEligible) {
    counters.irrelevantJobsExcluded = (counters.irrelevantJobsExcluded || 0) + 1;
  } else {
    counters.relevantJobs = (counters.relevantJobs || 0) + 1;
  }

  // Optional live URL verification for explicit application URLs not already from official ATS API
  let verificationStatus = extracted.verificationStatus;
  let lastVerifiedAt = null;
  if (rawItem.isOfficialAts) {
    verificationStatus = 'Verified';
    lastVerifiedAt = new Date();
  } else if (isVacancy && extracted.applicationUrl) {
    const check = await verifyJobUrlLive(extracted.applicationUrl);
    if (check.outcome === 'verified') {
      verificationStatus = 'Verified';
      lastVerifiedAt = new Date();
    } else if (check.outcome === 'expired') {
      return null; // Do not insert already-dead links
    }
  }

  const job = await Job.create({
    companyId: startup._id,
    companyName: startup.name,
    normalizedJobKey: jobKey,
    jobTitle: extracted.jobTitle,
    jobDescription: extracted.jobDescription,
    jobType: extracted.jobType,
    roleCategory: match.roleCategory,
    isRoleEligible: match.isRoleEligible,
    isActualVacancy: isVacancy,
    experienceRequired: extracted.experienceRequired,
    requiredSkills: extracted.requiredSkills,
    preferredSkills: extracted.preferredSkills,
    location: extracted.location || startup.location || null,
    workMode: extracted.workMode,
    applicationUrl: extracted.applicationUrl,
    sourceUrl: extracted.sourceUrl,
    sourceType: rawItem.sourceType || 'public_feed',
    sourceReliability: rawItem.sourceReliability ?? 72,
    publishedDate: extracted.publishedDate ? new Date(extracted.publishedDate) : null,
    discoveredAt: new Date(),
    verificationStatus,
    status: 'Open',
    relevanceScore: extracted.relevanceScore,
    matchScore: match.matchScore,
    matchDetails: match.matchDetails,
    opportunityScore: opp.opportunityScore,
    opportunityBreakdown: opp.opportunityBreakdown,
    fundingStageSnapshot: latestFundingEvent?.fundingStage || startup.latestFundingStage || 'Undisclosed',
    fundingAmountSnapshot: latestFundingEvent?.fundingAmount || startup.latestFundingAmount || null,
    fundingDateSnapshot: fundingDate || null,
    extractionMethod: extractedResult.method,
    lastVerifiedAt,
    isDemo: false,
  });

  counters.jobsDiscovered += 1;
  if (verificationStatus === 'Verified') counters.jobsVerified += 1;

  startup.lastHiringActivityAt = new Date();
  appendTimeline(startup, {
    eventType: isVacancy ? 'job_discovered' : 'signal_found',
    summary: isVacancy
      ? `Discovered ${verificationStatus.toLowerCase()} role: ${job.jobTitle}`
      : `Hiring signal: ${job.jobTitle}`,
    jobId: job._id,
    sourceUrl: job.applicationUrl || job.sourceUrl,
    occurredAt: new Date(),
  });

  // Notification triggers — strictly suppressed for incompatible role categories
  if (!match.isRoleEligible) {
    return { action: 'created_excluded', job };
  }
  if (startup.saved && isVacancy) {
    await sendJobNotificationIfEligible(job, startup, settings, 'saved_startup_job');
  } else if (verificationStatus === 'Verified' && isVacancy) {
    const type = job.matchScore >= (settings?.hiringNotifications?.minMatchScore ?? env.minJobMatchScore)
      ? 'high_match'
      : 'new_verified';
    await sendJobNotificationIfEligible(job, startup, settings, type);
  }

  return { action: 'created', job };
}

/**
 * Verifies existing open jobs for a company and marks jobs expired ONLY when
 * explicitly closed/404 OR absent across >= 2 consecutive successful scans.
 */
export async function reconcileStartupOpenJobs(startup, { seenJobKeys = new Set(), scanSucceeded = false, settings = null, counters }) {
  const openJobs = await Job.find({
    companyId: startup._id,
    status: { $nin: ['Expired', 'Ignored'] },
  });

  for (const job of openJobs) {
    let urlOutcome = 'unknown';

    if (job.applicationUrl && !seenJobKeys.has(job.normalizedJobKey)) {
      const check = await verifyJobUrlLive(job.applicationUrl);
      urlOutcome = check.outcome;
      if (urlOutcome === 'verified') {
        job.lastVerifiedAt = new Date();
        job.consecutiveMissingScans = 0;
        if (job.verificationStatus === 'Unverified') {
          job.verificationStatus = 'Verified';
          counters.jobsVerified += 1;
          await sendJobNotificationIfEligible(job, startup, settings, 'became_verified');
        }
        await job.save();
        continue;
      }
    }

    if (seenJobKeys.has(job.normalizedJobKey)) {
      job.consecutiveMissingScans = 0;
      await job.save();
      continue;
    }

    // Only increment missing-scan counter if the official careers scan actually SUCCEEDED
    if (scanSucceeded && job.sourceType.includes('ats')) {
      job.consecutiveMissingScans = (job.consecutiveMissingScans || 0) + 1;
    }

    if (
      shouldMarkJobExpired({
        urlCheckOutcome: urlOutcome,
        consecutiveMissingScans: job.consecutiveMissingScans,
        minMissingThreshold: 2,
      })
    ) {
      job.status = 'Expired';
      job.verificationStatus = 'Expired';
      counters.jobsExpired += 1;
      appendTimeline(startup, {
        eventType: 'job_expired',
        summary: `Marked expired: ${job.jobTitle}`,
        jobId: job._id,
        sourceUrl: job.applicationUrl || job.sourceUrl,
        occurredAt: new Date(),
      });
      await sendJobNotificationIfEligible(job, startup, settings, 'expired');
    }

    await job.save();
  }
}

async function refreshStartupHiringSummary(startup, lastScanSucceeded) {
  const [verifiedOpenCount, unverifiedOpenCount, signalCount] = await Promise.all([
    Job.countDocuments({ companyId: startup._id, status: { $nin: ['Expired', 'Ignored'] }, verificationStatus: 'Verified', isActualVacancy: true }),
    Job.countDocuments({ companyId: startup._id, status: { $nin: ['Expired', 'Ignored'] }, verificationStatus: 'Unverified', isActualVacancy: true }),
    Job.countDocuments({ companyId: startup._id, status: { $nin: ['Expired', 'Ignored'] }, isActualVacancy: false }),
  ]);

  startup.openingsCount = verifiedOpenCount + unverifiedOpenCount;
  startup.hiringStatus = computeStartupHiringStatus({
    verifiedOpenCount,
    unverifiedOpenCount,
    hasHiringSignal: signalCount > 0,
    lastScanSucceeded,
    previousStatus: startup.hiringStatus,
  });
  startup.lastHiringScanAt = new Date();
  if (lastScanSucceeded) {
    startup.lastSuccessfulHiringScanAt = new Date();
    startup.lastHiringScanStatus = 'success';
  }
  await startup.save();
}

/**
 * Scans a single startup across its official careers/ATS page (if set) and public hiring news RSS.
 */
export async function scanStartupHiring(startupId, { trigger = 'startup', skipCooldown = true } = {}) {
  const startup = await Startup.findById(startupId);
  if (!startup) throw new Error('Startup not found');

  const scanLog = await HiringScan.create({
    companyId: startup._id,
    companyName: startup.name,
    trigger,
    source: startup.careersUrl ? 'careers+rss' : 'public_rss',
    scanStartedAt: new Date(),
    status: 'running',
  });

  const counters = {
    companiesScanned: 1,
    companiesSkipped: 0,
    companiesWithVerifiedCareers: 0,
    sourcesAttempted: 0,
    sourcesFailed: 0,
    jobsDiscovered: 0,
    relevantJobs: 0,
    irrelevantJobsExcluded: 0,
    duplicatesIgnored: 0,
    jobsVerified: 0,
    jobsExpired: 0,
    geminiFailures: 0,
    errorLogs: [],
  };

  try {
    const [candidateProfile, settings, latestFundingEvent] = await Promise.all([
      getOrCreateCandidateProfile(),
      UserSettings.findOne({ key: 'default' }),
      FundingEvent.findOne({ startup: startup._id }).sort({ announcementDate: -1, detectedAt: -1 }),
    ]);

    const discoveredRaw = [];
    let officialScanSucceeded = false;

    // 1. Official careers page / ATS API (preferred verification source)
    if (startup.careersUrl) {
      counters.sourcesAttempted += 1;
      const officialRes = await fetchFromCareersPage(startup.careersUrl, startup.name);
      if (officialRes.succeeded) {
        officialScanSucceeded = true;
        counters.companiesWithVerifiedCareers = 1;
        discoveredRaw.push(...officialRes.items);
      } else if (!officialRes.skipped) {
        counters.sourcesFailed += 1;
        counters.errorLogs.push(`[Careers:${startup.name}] ${officialRes.error}`);
      }
    }

    // 2. Public hiring signals & job-board references via Google News RSS
    counters.sourcesAttempted += 1;
    const rssRes = await fetchPublicHiringSignalsForStartup(startup);
    if (rssRes.succeeded) {
      discoveredRaw.push(...rssRes.items);
    } else {
      counters.sourcesFailed += 1;
      counters.errorLogs.push(`[HiringRSS:${startup.name}] ${rssRes.error}`);
    }

    const seenKeys = new Set();
    let aiProcessed = 0;

    for (const rawItem of discoveredRaw) {
      if (!rawItem.isOfficialAts && aiProcessed >= env.maxAiJobsPerScan) break;
      const outcome = await processDiscoveredRawJob(
        rawItem,
        startup,
        candidateProfile,
        settings,
        latestFundingEvent,
        counters
      );
      if (!rawItem.isOfficialAts) aiProcessed += 1;
      if (outcome?.job?.normalizedJobKey) seenKeys.add(outcome.job.normalizedJobKey);
    }

    const anySucceeded = counters.sourcesAttempted > counters.sourcesFailed;
    await reconcileStartupOpenJobs(startup, {
      seenJobKeys: seenKeys,
      scanSucceeded: officialScanSucceeded,
      settings,
      counters,
    });

    if (!anySucceeded) {
      startup.lastHiringScanStatus = 'failed';
      startup.lastHiringScanAt = new Date();
      await startup.save();
    } else {
      await refreshStartupHiringSummary(startup, officialScanSucceeded || anySucceeded);
    }

    // Distinguish successful zero-job scan (completed_empty) from failed scan
    scanLog.status =
      !anySucceeded
        ? 'failed'
        : counters.sourcesFailed > 0
        ? 'partial'
        : counters.jobsDiscovered === 0
        ? 'completed_empty'
        : 'completed';
    Object.assign(scanLog, counters, {
      errorCount: counters.errorLogs.length,
      errorMessage: counters.errorLogs[0] || null,
      scanCompletedAt: new Date(),
    });
    await scanLog.save();

    return { ok: true, startup, scanLog };
  } catch (error) {
    scanLog.status = 'failed';
    scanLog.errorCount = 1;
    scanLog.errorMessage = error.message;
    scanLog.errorLogs = [error.message];
    scanLog.scanCompletedAt = new Date();
    await scanLog.save();
    throw error;
  }
}

/**
 * Full batch hiring scan prioritizing saved startups & recently funded startups,
 * respecting per-company cooldown and concurrency limits.
 */
export async function runHiringMonitoringPipeline({ trigger = 'scheduled', maxCompanies = 8, skipCooldown = false } = {}) {
  if (!isDbConnected()) return { skipped: true, reason: 'MongoDB not connected' };
  if (isHiringScanRunning) return { skipped: true, reason: 'Hiring scan already running' };

  isHiringScanRunning = true;
  currentHiringScanStartedAt = new Date().toISOString();

  const scanLog = await HiringScan.create({
    trigger,
    source: 'batch_hiring_monitor',
    scanStartedAt: new Date(),
    status: 'running',
  });

  const counters = {
    companiesScanned: 0,
    companiesSkipped: 0,
    companiesWithVerifiedCareers: 0,
    sourcesAttempted: 0,
    sourcesFailed: 0,
    jobsDiscovered: 0,
    relevantJobs: 0,
    irrelevantJobsExcluded: 0,
    duplicatesIgnored: 0,
    jobsVerified: 0,
    jobsExpired: 0,
    geminiFailures: 0,
    errorLogs: [],
  };

  try {
    const cooldownMs = env.hiringCompanyCooldownMinutes * 60 * 1000;
    const cutoff = new Date(Date.now() - cooldownMs);

    const totalRealStartups = await Startup.countDocuments({ isDemo: false });
    const companyQuery = skipCooldown
      ? { isDemo: false }
      : {
          isDemo: false,
          $or: [
            { lastHiringScanAt: null },
            { lastHiringScanAt: { $lte: cutoff } },
          ],
        };

    const candidateStartups = await Startup.find(companyQuery)
      .sort({ saved: -1, latestPriorityScore: -1, latestDiscoveredAt: -1 })
      .limit(maxCompanies);

    counters.companiesSkipped = Math.max(0, totalRealStartups - candidateStartups.length);

    const [candidateProfile, settings] = await Promise.all([
      getOrCreateCandidateProfile(),
      UserSettings.findOne({ key: 'default' }),
    ]);

    // Step 1: Public job boards check across all tracked real startups
    const allStartups = await Startup.find({ isDemo: false }).select('_id name location isIndia saved latestFundingStage latestFundingAmount latestDiscoveredAt hiringStatus hiringTimeline');
    const boardRes = await fetchPublicJobBoardsForStartups(allStartups);
    counters.sourcesAttempted += boardRes.sourcesAttempted;
    counters.sourcesFailed += boardRes.sourcesFailed;
    counters.errorLogs.push(...boardRes.errors);

    const startupById = new Map(allStartups.map((s) => [String(s._id), s]));
    for (const boardJob of boardRes.items.slice(0, env.maxAiJobsPerScan)) {
      const startup = startupById.get(String(boardJob.companyId));
      if (!startup) continue;
      const latestFunding = await FundingEvent.findOne({ startup: startup._id }).sort({ announcementDate: -1 });
      await processDiscoveredRawJob(boardJob, startup, candidateProfile, settings, latestFunding, counters);
      await refreshStartupHiringSummary(startup, true);
    }

    // Step 2: Concurrency-limited per-company scans
    const concurrency = env.hiringScanConcurrency;
    for (let i = 0; i < candidateStartups.length; i += concurrency) {
      const batch = candidateStartups.slice(i, i + concurrency);
      if (i > 0) await new Promise((r) => setTimeout(r, 800));
      await Promise.all(
        batch.map(async (startup) => {
          try {
            const sub = await scanStartupHiring(startup._id, { trigger });
            counters.companiesScanned += 1;
            counters.companiesWithVerifiedCareers += sub.scanLog.companiesWithVerifiedCareers || 0;
            counters.sourcesAttempted += sub.scanLog.sourcesAttempted;
            counters.sourcesFailed += sub.scanLog.sourcesFailed;
            counters.jobsDiscovered += sub.scanLog.jobsDiscovered;
            counters.relevantJobs += sub.scanLog.relevantJobs || 0;
            counters.irrelevantJobsExcluded += sub.scanLog.irrelevantJobsExcluded || 0;
            counters.duplicatesIgnored += sub.scanLog.duplicatesIgnored;
            counters.jobsVerified += sub.scanLog.jobsVerified;
            counters.jobsExpired += sub.scanLog.jobsExpired;
            counters.geminiFailures += sub.scanLog.geminiFailures;
            counters.errorLogs.push(...(sub.scanLog.errorLogs || []));
          } catch (err) {
            counters.sourcesFailed += 1;
            counters.errorLogs.push(`[${startup.name}] ${err.message}`);
          }
        })
      );
    }

    Object.assign(scanLog, counters, {
      status:
        counters.companiesScanned === 0 && counters.sourcesFailed > 0
          ? 'failed'
          : counters.sourcesFailed > 0
          ? 'partial'
          : counters.jobsDiscovered === 0
          ? 'completed_empty'
          : 'completed',
      errorCount: counters.errorLogs.length,
      errorMessage: counters.errorLogs[0] || null,
      scanCompletedAt: new Date(),
    });
    await scanLog.save();
    lastHiringScanCompletedAt = new Date().toISOString();

    logger.info('FundFlow V2 hiring scan finished', {
      status: scanLog.status,
      companiesScanned: counters.companiesScanned,
      jobsDiscovered: counters.jobsDiscovered,
      duplicatesIgnored: counters.duplicatesIgnored,
    });

    return { skipped: false, scanLog };
  } catch (error) {
    scanLog.status = 'failed';
    scanLog.errorCount = counters.errorLogs.length + 1;
    scanLog.errorMessage = error.message;
    scanLog.errorLogs = [...counters.errorLogs, error.message];
    scanLog.scanCompletedAt = new Date();
    await scanLog.save().catch(() => {});
    return { skipped: false, error: error.message, scanLog };
  } finally {
    isHiringScanRunning = false;
    currentHiringScanStartedAt = null;
  }
}
