import {
  DEFAULT_SCORING_WEIGHTS,
  HIGH_RELEVANCE_INDUSTRIES,
  getPriorityBand,
} from '../config/constants.js';
import { isIndiaLocation, normalizeFundingStage } from '../utils/textUtils.js';

/**
 * Calculates FundFlow's configurable 0–100 Priority Score with transparent breakdown.
 * Note: This ranks outreach priority based on user criteria — it is NOT a prediction
 * of actual hiring probability.
 */
export function calculatePriorityScore(event, options = {}) {
  const rawWeights = { ...DEFAULT_SCORING_WEIGHTS, ...(options.weights || {}) };
  const weightSum = Object.values(rawWeights).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0) || 100;
  const now = options.now ? new Date(options.now) : new Date();

  const scale = (ratio, maxWeight) => {
    const normalizedMax = (Math.max(0, Number(maxWeight) || 0) / weightSum) * 100;
    return {
      score: Math.round(Math.max(0, Math.min(1, ratio)) * normalizedMax),
      max: Math.round(normalizedMax),
    };
  };

  // 1. Funding Recency (default 25)
  const refDate = event.announcementDate || event.articlePublicationDate || event.detectedAt;
  let recencyRatio = 0.5;
  let recencyReason = 'Announcement date unavailable; neutral recency applied';
  if (refDate) {
    const ageHours = Math.max(0, (now.getTime() - new Date(refDate).getTime()) / (1000 * 60 * 60));
    if (ageHours <= 12) {
      recencyRatio = 1.0;
      recencyReason = 'Announced within the last 12 hours';
    } else if (ageHours <= 24) {
      recencyRatio = 0.92;
      recencyReason = 'Announced within the last 24 hours';
    } else if (ageHours <= 72) {
      recencyRatio = 0.78;
      recencyReason = 'Announced within the last 3 days';
    } else if (ageHours <= 168) {
      recencyRatio = 0.6;
      recencyReason = 'Announced within the last 7 days';
    } else if (ageHours <= 336) {
      recencyRatio = 0.35;
      recencyReason = 'Announced within the last 14 days';
    } else {
      recencyRatio = 0.15;
      recencyReason = 'Older than 14 days';
    }
  }
  const recency = { ...scale(recencyRatio, rawWeights.recency), reason: recencyReason };

  // 2. Funding Stage (default 20) — prioritizes Seed & Series A over sheer round size
  const stageName = normalizeFundingStage(event.fundingStage);
  const stageMap = {
    'Seed': [1.0, 'Seed stage — high early engineering outreach fit'],
    'Series A': [0.95, 'Series A — ideal stage for backend/full-stack team expansion'],
    'Pre-Seed': [0.8, 'Pre-Seed — early founding team, strong first-mover access'],
    'Series B': [0.65, 'Series B — structured hiring processes'],
    'Series C': [0.45, 'Series C — larger, more established org'],
    'Series D+': [0.3, 'Late stage — lower early-outreach leverage'],
    'Undisclosed': [0.5, 'Funding stage undisclosed'],
  };
  const [stageRatio, stageReason] = stageMap[stageName] || stageMap.Undisclosed;
  const stage = { ...scale(stageRatio, rawWeights.stage), reason: stageReason };

  // 3. Technology Relevance (default 20)
  const industries = Array.isArray(event.industries) ? event.industries : Array.isArray(event.industry) ? event.industry : [];
  const lowerIndustries = industries.map((i) => String(i).toLowerCase());
  const highMatches = HIGH_RELEVANCE_INDUSTRIES.filter((h) => lowerIndustries.includes(h.toLowerCase()));
  let techRatio = 0.25;
  let techReason = 'Limited technology category metadata';
  if (highMatches.length >= 2) {
    techRatio = 1.0;
    techReason = `Strong software/AI alignment: ${highMatches.slice(0, 3).join(', ')}`;
  } else if (highMatches.length === 1) {
    techRatio = 0.85;
    techReason = `High relevance category: ${highMatches[0]}`;
  } else if (industries.length > 0) {
    techRatio = 0.6;
    techReason = `Technology sector: ${industries.slice(0, 2).join(', ')}`;
  } else if (event.isTechnologyStartup) {
    techRatio = 0.5;
    techReason = 'Identified as a technology startup';
  }
  const techRelevance = { ...scale(techRatio, rawWeights.techRelevance), reason: techReason };

  // 4. Verified Hiring Signals (default 15) — unknown is treated neutrally, not negatively
  const hiringSignals = Array.isArray(event.hiringSignals) ? event.hiringSignals.filter(Boolean) : [];
  let hiringRatio = 0.45;
  let hiringReason = 'Hiring status unknown (not penalized as no hiring)';
  if (hiringSignals.length >= 2) {
    hiringRatio = 1.0;
    hiringReason = `Multiple verified hiring signals (${hiringSignals.length})`;
  } else if (hiringSignals.length === 1) {
    hiringRatio = 0.82;
    hiringReason = `Verified signal: ${hiringSignals[0]}`;
  }
  const hiringSignalsScore = { ...scale(hiringRatio, rawWeights.hiringSignals), reason: hiringReason };

  // 5. Geographic Preference (default 10)
  const india = event.isIndia || isIndiaLocation(event.location);
  let geoRatio = 0.65;
  let geoReason = event.location
    ? `International hub (${event.location}) — eligible`
    : 'Location undisclosed — eligible globally';
  if (india) {
    geoRatio = 1.0;
    geoReason = `Preferred India location${event.location ? ` (${event.location})` : ''}`;
  }
  const geography = { ...scale(geoRatio, rawWeights.geography), reason: geoReason };

  // 6. Source Reliability & Information Completeness (default 10)
  const sources = Array.isArray(event.sources) ? event.sources : [];
  const avgReliability = sources.length
    ? sources.reduce((sum, s) => sum + (s.reliabilityScore ?? 70), 0) / sources.length
    : event.sourceReliability ?? 70;
  let completeness = 0;
  if (event.fundingAmount) completeness += 0.25;
  if (event.fundingStage && event.fundingStage !== 'Undisclosed') completeness += 0.2;
  if ((event.investors || []).length > 0) completeness += 0.2;
  if ((event.founders || []).length > 0) completeness += 0.15;
  if (event.companyWebsite) completeness += 0.1;
  if (event.location) completeness += 0.1;

  const sourceBonus = Math.min(0.15, Math.max(0, (sources.length - 1) * 0.08));
  const relRatio = Math.min(1, (avgReliability / 100) * 0.6 + completeness * 0.35 + sourceBonus);
  const relReason = `${sources.length || 1} source(s), avg reliability ${Math.round(avgReliability)}/100, completeness ${Math.round(completeness * 100)}%`;
  const sourceReliability = { ...scale(relRatio, rawWeights.sourceReliability), reason: relReason };

  const breakdown = {
    recency,
    stage,
    techRelevance,
    hiringSignals: hiringSignalsScore,
    geography,
    sourceReliability,
  };

  const totalScore = Math.max(
    0,
    Math.min(
      100,
      recency.score +
        stage.score +
        techRelevance.score +
        hiringSignalsScore.score +
        geography.score +
        sourceReliability.score
    )
  );

  return {
    priorityScore: totalScore,
    priorityBand: getPriorityBand(totalScore),
    scoreBreakdown: breakdown,
  };
}
