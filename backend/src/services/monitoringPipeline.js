import { env } from '../config/env.js';
import { isDbConnected } from '../config/db.js';
import {
  FundingEvent,
  NewsArticle,
  ScanLog,
  Source,
  Startup,
  UserSettings,
} from '../models/index.js';
import { fetchFromSource } from '../sources/index.js';
import { extractFundingInfo } from './aiExtractor.js';
import { preFilterArticleForFunding } from './fundingFilter.js';
import {
  buildEventKey,
  buildMergedEventUpdates,
  findDuplicateFundingEvent,
} from './duplicateDetector.js';
import { calculatePriorityScore } from './scoringEngine.js';
import { generateOutreachIntelligence } from './outreachService.js';
import { queueAndSendFundingAlert, retryFailedNotifications } from './emailService.js';
import { markIntegrationStatus } from './integrationStatus.js';
import { isIndiaLocation, normalizeStartupName, parseFundingAmountToUsd } from '../utils/textUtils.js';
import { logger } from '../utils/logger.js';

let isScanRunning = false;
let currentScanStartedAt = null;
let lastScanCompletedAt = null;

export function getPipelineRuntimeState() {
  return {
    isScanRunning,
    currentScanStartedAt,
    lastScanCompletedAt,
  };
}

/**
 * Executes the full 13-step FundFlow background discovery pipeline.
 * Protected against overlapping runs and per-source failures.
 */
export async function runMonitoringPipeline({ trigger = 'scheduled' } = {}) {
  if (!isDbConnected()) {
    logger.warn('Skipping scan pipeline — MongoDB is not connected');
    return { skipped: true, reason: 'MongoDB not connected' };
  }

  if (isScanRunning) {
    logger.warn('Skipping scan pipeline — previous scan is still running', { trigger });
    return { skipped: true, reason: 'Scan already in progress' };
  }

  isScanRunning = true;
  currentScanStartedAt = new Date().toISOString();
  const startedAt = Date.now();

  const scanLog = await ScanLog.create({
    trigger,
    status: 'running',
    startedAt: new Date(startedAt),
  });

  const stats = {
    activeSources: 0,
    succeededSources: 0,
    failedSources: 0,
    articlesFetched: 0,
    articlesNew: 0,
    articlesRelevant: 0,
    articlesProcessedByAi: 0,
    articlesProcessedByFallback: 0,
    eventsCreated: 0,
    eventsMergedDuplicate: 0,
    notificationsQueued: 0,
    notificationsSent: 0,
    notificationsFailed: 0,
    errorMessages: [],
    sourceSummaries: [],
  };

  try {
    const settings = (await UserSettings.findOne({ key: 'default' })) || {};
    const activeSources = await Source.find({ active: true }).sort({ category: 1, name: 1 });
    stats.activeSources = activeSources.length;

    const candidateArticles = [];

    // Steps 1–4: Fetch from all active sources with per-source isolation, normalize & dedupe URLs
    const batchSize = 3;
    for (let i = 0; i < activeSources.length; i += batchSize) {
      const batch = activeSources.slice(i, i + batchSize);
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      await Promise.all(
        batch.map(async (source) => {
          const srcStart = Date.now();
          try {
            const items = await fetchFromSource(source);
            stats.articlesFetched += items.length;
            stats.succeededSources += 1;

            if (source.provider === 'gdelt') markIntegrationStatus('gdelt', 'Tested', null);
            if (source.provider === 'newsapi') markIntegrationStatus('newsApi', 'Tested', null);

            let newForSource = 0;
            for (const item of items) {
              const exists = await NewsArticle.findOne({ normalizedUrl: item.normalizedUrl }).select('_id');
              if (exists) continue;

              const preFilter = preFilterArticleForFunding(item);
              const savedArticle = await NewsArticle.create({
                ...item,
                status: preFilter.relevant ? 'relevant' : 'ignored',
                rejectionReason: preFilter.reason,
              });
              stats.articlesNew += 1;
              newForSource += 1;

              if (preFilter.relevant) {
                stats.articlesRelevant += 1;
                candidateArticles.push(savedArticle);
              }
            }

            source.lastAttemptedScan = new Date();
            source.lastSuccessfulScan = new Date();
            source.lastError = null;
            source.consecutiveFailures = 0;
            source.totalArticlesFetched = (source.totalArticlesFetched || 0) + newForSource;
            await source.save();

            stats.sourceSummaries.push({
              sourceName: source.name,
              provider: source.provider,
              status: 'ok',
              articlesFetched: items.length,
              durationMs: Date.now() - srcStart,
              error: null,
            });
          } catch (error) {
            stats.failedSources += 1;
            const errMsg = error.message || 'Unknown source error';
            stats.errorMessages.push(`[${source.name}] ${errMsg}`);

            if (source.provider === 'gdelt') markIntegrationStatus('gdelt', 'Failed', errMsg);
            if (source.provider === 'newsapi') markIntegrationStatus('newsApi', 'Failed', errMsg);

            source.lastAttemptedScan = new Date();
            source.lastError = errMsg.slice(0, 400);
            source.consecutiveFailures = (source.consecutiveFailures || 0) + 1;
            await source.save();

            stats.sourceSummaries.push({
              sourceName: source.name,
              provider: source.provider,
              status: 'failed',
              articlesFetched: 0,
              durationMs: Date.now() - srcStart,
              error: errMsg.slice(0, 300),
            });
            logger.warn('Source fetch failed (pipeline continuing)', { source: source.name, error: errMsg });
          }
        })
      );
    }

    // Pick any previously relevant articles that haven't been processed yet (capped per scan)
    const backlog = await NewsArticle.find({ status: 'relevant' })
      .sort({ publishedAt: -1, fetchedAt: -1 })
      .limit(env.maxAiArticlesPerScan);

    // Deduplicate in-memory list by _id
    const toProcessMap = new Map();
    for (const art of [...candidateArticles, ...backlog]) {
      toProcessMap.set(String(art._id), art);
    }
    const articlesToProcess = [...toProcessMap.values()].slice(0, env.maxAiArticlesPerScan);

    // Steps 5–12: AI Extraction -> Validation -> Deduplication -> Save -> Score -> Outreach -> Email
    for (const article of articlesToProcess) {
      try {
        const { data: extracted, method, error: aiError } = await extractFundingInfo(article);
        article.extractionMethod = method;
        article.confidenceScore = extracted.confidenceScore;
        article.processingError = aiError || null;
        article.processedAt = new Date();

        if (method === 'gemini') stats.articlesProcessedByAi += 1;
        else stats.articlesProcessedByFallback += 1;

        if (!extracted.isFundingAnnouncement || !extracted.isTechnologyStartup || !extracted.startupName) {
          article.status = 'ignored';
          article.rejectionReason = !extracted.isFundingAnnouncement
            ? 'Not a confirmed new venture funding announcement'
            : !extracted.isTechnologyStartup
            ? 'Not classified as a technology startup'
            : 'Startup name could not be reliably extracted';
          await article.save();
          continue;
        }

        // Duplicate detection across publications
        const duplicateMatch = await findDuplicateFundingEvent(
          FundingEvent,
          extracted,
          article.normalizedUrl
        );

        if (duplicateMatch) {
          const existingEvent = duplicateMatch.event;
          const updates = buildMergedEventUpdates(existingEvent, extracted, article);
          if (Object.keys(updates).length > 0) {
            Object.assign(existingEvent, updates);
            const rescored = calculatePriorityScore(existingEvent, {
              weights: settings.scoringWeights,
            });
            existingEvent.priorityScore = rescored.priorityScore;
            existingEvent.priorityBand = rescored.priorityBand;
            existingEvent.scoreBreakdown = rescored.scoreBreakdown;
            existingEvent.outreach = generateOutreachIntelligence(existingEvent, settings.candidateProfile);
            existingEvent.opportunitySummary = existingEvent.outreach.whyApproach;
            await existingEvent.save();
          }

          article.status = 'duplicate';
          article.fundingEventId = existingEvent._id;
          article.rejectionReason = `Merged into existing funding event (${duplicateMatch.reason})`;
          await article.save();
          stats.eventsMergedDuplicate += 1;
          continue;
        }

        // Upsert Startup record (distinct from FundingEvent)
        const normalizedName = normalizeStartupName(extracted.startupName);
        if (!normalizedName) {
          article.status = 'ignored';
          article.rejectionReason = 'Invalid normalized startup name';
          await article.save();
          continue;
        }

        const isIndia = isIndiaLocation(extracted.location);
        let startup = await Startup.findOne({ normalizedName });
        if (!startup) {
          startup = await Startup.create({
            name: extracted.startupName,
            normalizedName,
            website: extracted.companyWebsite,
            linkedIn: extracted.companyLinkedIn,
            founders: extracted.founders,
            location: extracted.location,
            country: isIndia ? 'India' : null,
            isIndia,
            industries: extracted.industry,
            description: extracted.description,
            isTechnologyStartup: true,
            firstDiscoveredAt: new Date(),
            latestDiscoveredAt: new Date(),
            totalRounds: 0,
            isDemo: false,
          });
        } else {
          if (!startup.website && extracted.companyWebsite) startup.website = extracted.companyWebsite;
          if (!startup.linkedIn && extracted.companyLinkedIn) startup.linkedIn = extracted.companyLinkedIn;
          if (!startup.location && extracted.location) startup.location = extracted.location;
          if (!startup.description && extracted.description) startup.description = extracted.description;
          if (isIndia) startup.isIndia = true;
          if (extracted.founders?.length) {
            startup.founders = [...new Set([...(startup.founders || []), ...extracted.founders])];
          }
          if (extracted.industry?.length) {
            startup.industries = [...new Set([...(startup.industries || []), ...extracted.industry])];
          }
          startup.latestDiscoveredAt = new Date();
        }

        const announcementDate = extracted.announcementDate
          ? new Date(extracted.announcementDate)
          : article.publishedAt || null;
        const eventKey = buildEventKey({
          startupName: extracted.startupName,
          fundingStage: extracted.fundingStage,
          announcementDate: announcementDate || new Date(),
        });

        // Final unique index guard against race conditions
        const raceDup = await FundingEvent.findOne({ eventKey });
        if (raceDup) {
          article.status = 'duplicate';
          article.fundingEventId = raceDup._id;
          await article.save();
          stats.eventsMergedDuplicate += 1;
          continue;
        }

        const fundingAmountUsd = parseFundingAmountToUsd(
          extracted.fundingAmount,
          extracted.fundingCurrency
        );
        const sourcesArr = [
          {
            articleId: article._id,
            sourceName: article.sourceName,
            sourceUrl: article.url,
            normalizedUrl: article.normalizedUrl,
            articleTitle: article.title,
            articlePublicationDate: article.publishedAt || null,
            detectedAt: new Date(),
            reliabilityScore: article.sourceReliability ?? 70,
          },
        ];

        const draftEvent = {
          startupName: extracted.startupName,
          fundingAmount: extracted.fundingAmount,
          fundingStage: extracted.fundingStage,
          investors: extracted.investors,
          location: extracted.location,
          isIndia,
          industries: extracted.industry,
          description: extracted.description,
          companyWebsite: extracted.companyWebsite,
          companyLinkedIn: extracted.companyLinkedIn,
          founders: extracted.founders,
          announcementDate,
          articlePublicationDate: article.publishedAt || null,
          detectedAt: new Date(),
          hiringSignals: extracted.hiringSignals,
          hasVerifiedHiringSignal: (extracted.hiringSignals || []).length > 0,
          isTechnologyStartup: true,
          sources: sourcesArr,
          sourceReliability: article.sourceReliability ?? 70,
        };

        const scoreResult = calculatePriorityScore(draftEvent, {
          weights: settings.scoringWeights,
        });
        const outreach = generateOutreachIntelligence(draftEvent, settings.candidateProfile);

        const newEvent = await FundingEvent.create({
          startup: startup._id,
          startupName: extracted.startupName,
          normalizedStartupName: normalizedName,
          eventKey,
          fundingAmount: extracted.fundingAmount,
          fundingCurrency: extracted.fundingCurrency,
          fundingAmountUsd,
          fundingStage: extracted.fundingStage,
          investors: extracted.investors,
          location: extracted.location,
          isIndia,
          industries: extracted.industry,
          description: extracted.description,
          companyWebsite: extracted.companyWebsite,
          companyLinkedIn: extracted.companyLinkedIn,
          founders: extracted.founders,
          announcementDate,
          articlePublicationDate: article.publishedAt || null,
          detectedAt: new Date(),
          hiringSignals: extracted.hiringSignals,
          hasVerifiedHiringSignal: draftEvent.hasVerifiedHiringSignal,
          primarySourceUrl: article.url,
          primarySourceName: article.sourceName,
          sources: sourcesArr,
          confidenceScore: extracted.confidenceScore,
          extractionMethod: method,
          priorityScore: scoreResult.priorityScore,
          priorityBand: scoreResult.priorityBand,
          scoreBreakdown: scoreResult.scoreBreakdown,
          opportunitySummary: outreach.whyApproach,
          outreach,
          isDemo: false,
        });

        startup.totalRounds = (startup.totalRounds || 0) + 1;
        startup.latestFundingStage = newEvent.fundingStage;
        startup.latestFundingAmount = newEvent.fundingAmount;
        startup.latestPriorityScore = newEvent.priorityScore;
        await startup.save();

        article.status = 'processed';
        article.fundingEventId = newEvent._id;
        await article.save();
        stats.eventsCreated += 1;

        // Send immediate email alert if eligible
        const emailResult = await queueAndSendFundingAlert(newEvent, settings);
        if (emailResult.status === 'sent') {
          stats.notificationsQueued += 1;
          stats.notificationsSent += 1;
        } else if (emailResult.status === 'failed') {
          stats.notificationsQueued += 1;
          stats.notificationsFailed += 1;
        }
      } catch (articleError) {
        article.status = 'failed';
        article.processingError = articleError.message;
        article.processedAt = new Date();
        await article.save().catch(() => {});
        stats.errorMessages.push(`[Article] ${articleError.message}`);
      }
    }

    // Opportunistically retry any due failed email alerts
    await retryFailedNotifications().catch(() => {});

    const durationMs = Date.now() - startedAt;
    const finalStatus =
      stats.failedSources === 0
        ? 'completed'
        : stats.succeededSources > 0
        ? 'partial'
        : 'failed';

    Object.assign(scanLog, stats, {
      status: finalStatus,
      finishedAt: new Date(),
      durationMs,
    });
    await scanLog.save();

    lastScanCompletedAt = new Date().toISOString();
    logger.info('FundFlow scan completed', {
      trigger,
      status: finalStatus,
      durationMs,
      articlesFetched: stats.articlesFetched,
      articlesNew: stats.articlesNew,
      eventsCreated: stats.eventsCreated,
      eventsMergedDuplicate: stats.eventsMergedDuplicate,
      notificationsSent: stats.notificationsSent,
    });

    return { skipped: false, scanLog };
  } catch (fatalError) {
    const durationMs = Date.now() - startedAt;
    scanLog.status = 'failed';
    scanLog.finishedAt = new Date();
    scanLog.durationMs = durationMs;
    scanLog.errorMessages = [...stats.errorMessages, fatalError.message];
    await scanLog.save().catch(() => {});
    logger.error('FundFlow scan pipeline failed unexpectedly', { error: fatalError.message });
    return { skipped: false, error: fatalError.message, scanLog };
  } finally {
    isScanRunning = false;
    currentScanStartedAt = null;
  }
}
