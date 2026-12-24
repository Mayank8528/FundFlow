import crypto from 'node:crypto';
import {
  normalizeFundingStage,
  normalizeStartupName,
  parseFundingAmountToUsd,
  stringSimilarity,
} from '../utils/textUtils.js';

const DUPLICATE_WINDOW_DAYS = 21;

/**
 * Builds a deterministic unique key for a funding round.
 * A different stage or a round separated by > ~1 month gets a distinct key.
 */
export function buildEventKey({ startupName, fundingStage, announcementDate }) {
  const normName = normalizeStartupName(startupName);
  const normStage = normalizeFundingStage(fundingStage);
  const dateObj = announcementDate ? new Date(announcementDate) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const yearMonth = `${validDate.getUTCFullYear()}-${String(validDate.getUTCMonth() + 1).padStart(2, '0')}`;

  const raw = `${normName}::${normStage.toLowerCase()}::${yearMonth}`;
  const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12);
  return `${normName.replace(/\s+/g, '-') || 'startup'}-${normStage.toLowerCase().replace(/[^a-z0-9]/g, '')}-${yearMonth}-${hash}`;
}

/**
 * Pure comparison function deciding whether an extracted event matches an existing funding event.
 * Keeps future funding rounds separate while merging multi-outlet coverage of the same round.
 */
export function isDuplicateFundingEvent(extracted, existingEvent) {
  const normA = normalizeStartupName(extracted.startupName);
  const normB = existingEvent.normalizedStartupName || normalizeStartupName(existingEvent.startupName);

  if (!normA || !normB) return { duplicate: false, reason: 'missing_name' };

  const nameSim = stringSimilarity(normA, normB);
  const exactName = normA === normB;
  if (!exactName && nameSim < 0.86) {
    return { duplicate: false, reason: 'different_startup' };
  }

  // Same article URL is always a duplicate
  const existingUrls = new Set((existingEvent.sources || []).map((s) => s.normalizedUrl));
  if (extracted.normalizedUrl && existingUrls.has(extracted.normalizedUrl)) {
    return { duplicate: true, reason: 'same_article_url' };
  }

  const stageA = normalizeFundingStage(extracted.fundingStage);
  const stageB = normalizeFundingStage(existingEvent.fundingStage);
  const sameStage = stageA === stageB;
  const oneStageUnknown = stageA === 'Undisclosed' || stageB === 'Undisclosed';

  // Clearly different named stages (e.g., Seed vs Series A) => new funding round!
  if (!sameStage && !oneStageUnknown) {
    return { duplicate: false, reason: 'different_funding_stage' };
  }

  const dateA = new Date(extracted.announcementDate || extracted.articlePublicationDate || Date.now());
  const dateB = new Date(existingEvent.announcementDate || existingEvent.articlePublicationDate || existingEvent.detectedAt || Date.now());
  const diffDays = Math.abs(dateA.getTime() - dateB.getTime()) / (1000 * 60 * 60 * 24);

  if (diffDays > DUPLICATE_WINDOW_DAYS) {
    return { duplicate: false, reason: 'outside_date_window' };
  }

  // Check funding amount closeness if both are known
  const amtA = parseFundingAmountToUsd(extracted.fundingAmount, extracted.fundingCurrency);
  const amtB = existingEvent.fundingAmountUsd ?? parseFundingAmountToUsd(existingEvent.fundingAmount, existingEvent.fundingCurrency);

  if (amtA && amtB) {
    const ratio = Math.min(amtA, amtB) / Math.max(amtA, amtB);
    if (ratio >= 0.72) {
      return { duplicate: true, reason: 'matching_startup_stage_amount_date' };
    }
    if (diffDays <= 5 && sameStage) {
      return { duplicate: true, reason: 'matching_startup_stage_recent_window' };
    }
    return { duplicate: false, reason: 'different_funding_amount' };
  }

  return { duplicate: true, reason: 'matching_startup_stage_date' };
}

/**
 * Queries MongoDB for candidate existing events and returns the matching duplicate if any.
 */
export async function findDuplicateFundingEvent(FundingEventModel, extracted, normalizedUrl) {
  const normName = normalizeStartupName(extracted.startupName);
  const baseDate = new Date(extracted.announcementDate || extracted.articlePublicationDate || Date.now());
  const windowStart = new Date(baseDate.getTime() - DUPLICATE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const windowEnd = new Date(baseDate.getTime() + DUPLICATE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  // First check exact URL match across any funding event
  if (normalizedUrl) {
    const byUrl = await FundingEventModel.findOne({ 'sources.normalizedUrl': normalizedUrl });
    if (byUrl) return { event: byUrl, reason: 'same_article_url' };
  }

  // Search recent events by normalized startup name prefix or exact match
  const candidates = await FundingEventModel.find({
    isDemo: false,
    $or: [
      { normalizedStartupName: normName },
      { detectedAt: { $gte: windowStart, $lte: windowEnd } },
    ],
  })
    .sort({ detectedAt: -1 })
    .limit(80);

  for (const candidate of candidates) {
    const result = isDuplicateFundingEvent({ ...extracted, normalizedUrl }, candidate);
    if (result.duplicate) {
      return { event: candidate, reason: result.reason };
    }
  }

  return null;
}

/**
 * Merges newly discovered details from a duplicate article into an existing funding event.
 */
export function buildMergedEventUpdates(existingEvent, extracted, articleRecord) {
  const updates = {};

  if (!existingEvent.fundingAmount && extracted.fundingAmount) {
    updates.fundingAmount = extracted.fundingAmount;
    updates.fundingCurrency = extracted.fundingCurrency;
    updates.fundingAmountUsd = parseFundingAmountToUsd(extracted.fundingAmount, extracted.fundingCurrency);
  }

  if (existingEvent.fundingStage === 'Undisclosed' && extracted.fundingStage && extracted.fundingStage !== 'Undisclosed') {
    updates.fundingStage = extracted.fundingStage;
  }

  if (!existingEvent.companyWebsite && extracted.companyWebsite) updates.companyWebsite = extracted.companyWebsite;
  if (!existingEvent.companyLinkedIn && extracted.companyLinkedIn) updates.companyLinkedIn = extracted.companyLinkedIn;
  if (!existingEvent.location && extracted.location) updates.location = extracted.location;
  if (!existingEvent.description && extracted.description) updates.description = extracted.description;

  const mergeUnique = (prev = [], next = []) => {
    const map = new Map();
    for (const item of [...prev, ...next]) {
      const clean = String(item || '').trim();
      if (!clean) continue;
      if (!map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    }
    return [...map.values()];
  };

  const mergedInvestors = mergeUnique(existingEvent.investors, extracted.investors);
  if (mergedInvestors.length > (existingEvent.investors || []).length) updates.investors = mergedInvestors;

  const mergedFounders = mergeUnique(existingEvent.founders, extracted.founders);
  if (mergedFounders.length > (existingEvent.founders || []).length) updates.founders = mergedFounders;

  const mergedIndustries = mergeUnique(existingEvent.industries, extracted.industry);
  if (mergedIndustries.length > (existingEvent.industries || []).length) updates.industries = mergedIndustries;

  const mergedHiring = mergeUnique(existingEvent.hiringSignals, extracted.hiringSignals);
  if (mergedHiring.length > (existingEvent.hiringSignals || []).length) {
    updates.hiringSignals = mergedHiring;
    updates.hasVerifiedHiringSignal = mergedHiring.length > 0;
  }

  const existingUrls = new Set((existingEvent.sources || []).map((s) => s.normalizedUrl));
  if (!existingUrls.has(articleRecord.normalizedUrl)) {
    updates.sources = [
      ...(existingEvent.sources || []),
      {
        articleId: articleRecord._id || null,
        sourceName: articleRecord.sourceName,
        sourceUrl: articleRecord.url,
        normalizedUrl: articleRecord.normalizedUrl,
        articleTitle: articleRecord.title,
        articlePublicationDate: articleRecord.publishedAt || null,
        detectedAt: new Date(),
        reliabilityScore: articleRecord.sourceReliability ?? 70,
      },
    ];
  }

  if (extracted.confidenceScore > (existingEvent.confidenceScore || 0)) {
    updates.confidenceScore = extracted.confidenceScore;
  }

  return updates;
}
