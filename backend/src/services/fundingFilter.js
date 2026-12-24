import {
  EXCLUSION_KEYWORDS_REGEX,
  FUNDING_KEYWORDS_REGEX,
  RUMOR_KEYWORDS_REGEX,
} from '../config/constants.js';

/**
 * Fast pre-filter before sending an article to Gemini (saves API quota and cost).
 */
export function preFilterArticleForFunding(article) {
  const title = String(article.title || '');
  const snippet = String(article.snippet || '');
  const combined = `${title} ${snippet}`;

  if (EXCLUSION_KEYWORDS_REGEX.test(title)) {
    return { relevant: false, reason: 'Excluded non-VC event (acquisition/merger/revenue/grant/layoff)' };
  }

  if (RUMOR_KEYWORDS_REGEX.test(title)) {
    return { relevant: false, reason: 'Unconfirmed funding rumor' };
  }

  if (!FUNDING_KEYWORDS_REGEX.test(combined)) {
    return { relevant: false, reason: 'No funding announcement keywords detected' };
  }

  // Filter out very old articles (> 30 days old)
  if (article.publishedAt) {
    const ageMs = Date.now() - new Date(article.publishedAt).getTime();
    const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
    if (ageMs > maxAgeMs) {
      return { relevant: false, reason: 'Article older than 30 days' };
    }
  }

  return { relevant: true, reason: null };
}

/**
 * Evaluates whether a saved FundingEvent qualifies for an email notification
 * based on the user's configured notification preferences.
 */
export function doesEventMatchNotificationPrefs(event, prefs = {}) {
  if (prefs.enabled === false) {
    return { matches: false, reason: 'Notifications are disabled' };
  }

  const minScore = Number.isFinite(prefs.minPriorityScore) ? prefs.minPriorityScore : 60;
  if (event.priorityScore < minScore) {
    return { matches: false, reason: `Priority score ${event.priorityScore} below minimum ${minScore}` };
  }

  if (prefs.indiaOnly && !event.isIndia) {
    return { matches: false, reason: 'India-only alerts enabled' };
  }

  if (!prefs.indiaOnly && prefs.includeGlobal === false && !event.isIndia) {
    return { matches: false, reason: 'Global alerts disabled' };
  }

  if (prefs.seedAndSeriesAOnly && !['Pre-Seed', 'Seed', 'Series A'].includes(event.fundingStage)) {
    return { matches: false, reason: `Stage ${event.fundingStage} excluded by Seed/Series A filter` };
  }

  if (prefs.aiAndSaasOnly) {
    const industries = (event.industries || []).map((i) => i.toLowerCase());
    const matchesAiSaas = industries.some((i) =>
      ['artificial intelligence', 'generative ai', 'machine learning', 'saas'].includes(i)
    );
    if (!matchesAiSaas) {
      return { matches: false, reason: 'AI & SaaS only filter enabled' };
    }
  }

  const minAmountUsd = Number(prefs.minFundingAmountUsd) || 0;
  if (minAmountUsd > 0 && (event.fundingAmountUsd === null || event.fundingAmountUsd < minAmountUsd)) {
    return { matches: false, reason: `Funding amount below minimum $${minAmountUsd.toLocaleString()}` };
  }

  return { matches: true, reason: null };
}
