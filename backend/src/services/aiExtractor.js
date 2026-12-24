import axios from 'axios';
import { env, hasSecret } from '../config/env.js';
import {
  EXCLUSION_KEYWORDS_REGEX,
  FUNDING_KEYWORDS_REGEX,
  RUMOR_KEYWORDS_REGEX,
  TECH_INDUSTRIES,
} from '../config/constants.js';
import { isValidHttpUrl } from '../utils/urlNormalizer.js';
import { normalizeFundingStage, stripHtml } from '../utils/textUtils.js';
import { withRetry, isTransientHttpError } from '../utils/retry.js';
import { markIntegrationStatus } from './integrationStatus.js';
import { logger } from '../utils/logger.js';

const EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    startupName: { type: 'STRING' },
    companyWebsite: { type: 'STRING', nullable: true },
    companyLinkedIn: { type: 'STRING', nullable: true },
    founders: { type: 'ARRAY', items: { type: 'STRING' } },
    fundingAmount: { type: 'STRING', nullable: true },
    fundingCurrency: { type: 'STRING', nullable: true },
    fundingStage: { type: 'STRING', nullable: true },
    announcementDate: { type: 'STRING', nullable: true },
    articlePublicationDate: { type: 'STRING', nullable: true },
    investors: { type: 'ARRAY', items: { type: 'STRING' } },
    location: { type: 'STRING', nullable: true },
    industry: { type: 'ARRAY', items: { type: 'STRING' } },
    description: { type: 'STRING' },
    isTechnologyStartup: { type: 'BOOLEAN' },
    isFundingAnnouncement: { type: 'BOOLEAN' },
    isNewAnnouncement: { type: 'BOOLEAN' },
    isRumorOnly: { type: 'BOOLEAN' },
    hiringSignals: { type: 'ARRAY', items: { type: 'STRING' } },
    confidenceScore: { type: 'NUMBER' },
  },
  required: [
    'startupName',
    'isTechnologyStartup',
    'isFundingAnnouncement',
    'confidenceScore',
    'description',
  ],
};

function parseValidDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function cleanStringArray(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const val = String(item || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  return out.slice(0, 15);
}

/**
 * Validates and sanitizes extracted JSON from either Gemini or fallback heuristic.
 */
export function validateExtractionResult(raw, article) {
  const safe = raw && typeof raw === 'object' ? raw : {};

  const startupName = stripHtml(String(safe.startupName || '')).slice(0, 140);
  const companyWebsite = safe.companyWebsite && isValidHttpUrl(safe.companyWebsite) ? safe.companyWebsite.trim() : null;
  let companyLinkedIn = null;
  if (safe.companyLinkedIn && isValidHttpUrl(safe.companyLinkedIn)) {
    try {
      const host = new URL(safe.companyLinkedIn.trim()).hostname.toLowerCase();
      if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
        companyLinkedIn = safe.companyLinkedIn.trim();
      }
    } catch {
      companyLinkedIn = null;
    }
  }

  const fundingStage = normalizeFundingStage(safe.fundingStage);
  const fundingAmount = safe.fundingAmount ? String(safe.fundingAmount).trim().slice(0, 60) : null;
  const fundingCurrency = safe.fundingCurrency ? String(safe.fundingCurrency).trim().toUpperCase().slice(0, 10) : null;

  const confidenceRaw = Number(safe.confidenceScore);
  const confidenceScore = Number.isFinite(confidenceRaw)
    ? Math.max(0, Math.min(100, Math.round(confidenceRaw)))
    : 40;

  const isFundingAnnouncement =
    Boolean(safe.isFundingAnnouncement) && !Boolean(safe.isRumorOnly) && safe.isNewAnnouncement !== false;

  return {
    startupName,
    companyWebsite,
    companyLinkedIn,
    founders: cleanStringArray(safe.founders),
    fundingAmount: fundingAmount && !/^(null|none|unknown|n\/a)$/i.test(fundingAmount) ? fundingAmount : null,
    fundingCurrency: fundingCurrency && !/^(NULL|NONE|N\/A)$/.test(fundingCurrency) ? fundingCurrency : null,
    fundingStage,
    announcementDate: parseValidDate(safe.announcementDate),
    articlePublicationDate: parseValidDate(safe.articlePublicationDate || article.publishedAt),
    investors: cleanStringArray(safe.investors),
    location: safe.location && !/^(null|none|unknown|n\/a)$/i.test(String(safe.location))
      ? String(safe.location).trim().slice(0, 100)
      : null,
    industry: cleanStringArray(safe.industry),
    description: stripHtml(String(safe.description || '')).slice(0, 600),
    isTechnologyStartup: Boolean(safe.isTechnologyStartup),
    isFundingAnnouncement,
    hiringSignals: cleanStringArray(safe.hiringSignals),
    sourceUrl: article.url,
    sourceName: article.sourceName,
    confidenceScore,
  };
}

function buildGeminiPrompt(article) {
  return `You are FundFlow's structured startup funding analyst.
Analyze the following news article and determine whether it reports a REAL, NEW, CONFIRMED venture funding announcement for a TECHNOLOGY startup.

Strict rules:
- Never invent missing facts. Return null for any unavailable field.
- Distinguish announcementDate (when the round was announced) from articlePublicationDate (when published).
- Set isFundingAnnouncement = false for acquisitions, mergers, IPOs, revenue milestones, grants, loans-only, layoffs, listicles, or rumors.
- Set isRumorOnly = true if the article only says "in talks to raise", "reportedly seeking", "plans to raise", or "likely to raise".
- Set isNewAnnouncement = false if the article is a retrospective or references a funding round older than 30 days.
- Do NOT fabricate companyWebsite, companyLinkedIn, founders, investors, or hiringSignals.
- Only include hiringSignals when the article explicitly states the startup is hiring engineers / expanding its tech team / using funds to hire developers.
- Normalize industry tags to standard tech categories where applicable: ${TECH_INDUSTRIES.join(', ')}.
- Normalize fundingStage to one of: Pre-Seed, Seed, Series A, Series B, Series C, Series D+, Undisclosed.
- Provide confidenceScore between 0 and 100.

Article metadata:
- Source: ${article.sourceName}
- URL: ${article.url}
- Publication Date: ${article.publishedAt ? new Date(article.publishedAt).toISOString() : 'unknown'}
- Title: ${article.title}
- Snippet: ${article.snippet || ''}
- Content: ${(article.content || '').slice(0, 3500)}

Return valid JSON matching the requested schema.`;
}

/**
 * Deterministic fallback extractor when GEMINI_API_KEY is missing or Gemini API fails.
 */
export function heuristicExtractFunding(article) {
  const title = stripHtml(article.title || '').replace(/\s+-\s+[^-]+$/, '');
  const text = `${title}. ${stripHtml(article.snippet || '')} ${stripHtml(article.content || '')}`.slice(0, 4000);

  const hasFundingKeyword = FUNDING_KEYWORDS_REGEX.test(title) || FUNDING_KEYWORDS_REGEX.test(text);
  const isExcluded = EXCLUSION_KEYWORDS_REGEX.test(title);
  const isRumor = RUMOR_KEYWORDS_REGEX.test(title) || RUMOR_KEYWORDS_REGEX.test(text.slice(0, 300));

  // Extract startup name from common headline patterns: "<Name> raises $5M ..."
  let startupName = '';
  const nameMatch = title.match(
    /^([A-Z][A-Za-z0-9&.'\-\s]{1,42}?)\s+(?:raises?|raised|secures?|secured|closes?|closed|bags?|bagged|nabs?|nabbed|lands?|locks?|emerges?\s+from\s+stealth)\b/
  );
  if (nameMatch) {
    startupName = nameMatch[1]
      .replace(/^(Exclusive|Breaking|Report|Indian|US|UK|AI|SaaS|Fintech|Deeptech|Startup)\s*[:\-]?\s+/i, '')
      .trim();
  }

  // Extract funding amount
  const amountMatch = text.match(
    /((?:\$|USD\s?|₹|Rs\.?\s?|INR\s?|€|EUR\s?|£|GBP\s?|S\$\s?)\d+(?:,\d{3})*(?:\.\d+)?\s*(?:billion|bn|million|mn|crore|cr|lakh|thousand|[BMK])?)/i
  );
  let fundingAmount = amountMatch ? amountMatch[1].trim() : null;
  let fundingCurrency = null;
  if (fundingAmount) {
    if (/₹|rs|inr|crore|\bcr\b|lakh/i.test(fundingAmount)) fundingCurrency = 'INR';
    else if (/€|eur/i.test(fundingAmount)) fundingCurrency = 'EUR';
    else if (/£|gbp/i.test(fundingAmount)) fundingCurrency = 'GBP';
    else if (/s\$/i.test(fundingAmount)) fundingCurrency = 'SGD';
    else fundingCurrency = 'USD';
  }

  // Extract stage
  let fundingStage = 'Undisclosed';
  if (/pre[\s-]?seed/i.test(text)) fundingStage = 'Pre-Seed';
  else if (/\bseed\b/i.test(text)) fundingStage = 'Seed';
  else if (/series\s*a\b/i.test(text)) fundingStage = 'Series A';
  else if (/series\s*b\b/i.test(text)) fundingStage = 'Series B';
  else if (/series\s*c\b/i.test(text)) fundingStage = 'Series C';
  else if (/series\s*[d-z]\b/i.test(text)) fundingStage = 'Series D+';

  // Detect tech industries
  const industry = [];
  const rules = [
    ['Generative AI', /\b(gen\s?ai|generative ai|llm|large language model|ai agent)\b/i],
    ['Artificial Intelligence', /\b(artificial intelligence|\bai\b|ai-powered|ai startup)\b/i],
    ['Machine Learning', /\b(machine learning|\bml\b|deep learning|computer vision)\b/i],
    ['SaaS', /\bsaas\b/i],
    ['Developer Tools', /\b(developer tools?|devtools?|sdk|api platform|coding assistant)\b/i],
    ['Backend Infrastructure', /\b(backend|infrastructure|database|distributed systems|observability)\b/i],
    ['Cloud Computing', /\b(cloud|kubernetes|serverless|devops)\b/i],
    ['Cybersecurity', /\b(cybersecurity|security startup|infosec|zero trust)\b/i],
    ['FinTech', /\b(fintech|payments?|neobank|lending|wealthtech|insurtech)\b/i],
    ['DeepTech', /\b(deeptech|deep-tech|semiconductor|quantum|spacetech)\b/i],
    ['Data Analytics', /\b(data analytics|bi platform|data platform|analytics)\b/i],
    ['Robotics', /\b(robotics|autonomous|drone|humanoid)\b/i],
    ['Enterprise Software', /\b(enterprise software|workflow automation|erp|b2b software)\b/i],
    ['HealthTech', /\b(healthtech|health-tech|medtech|digital health|biotech)\b/i],
    ['EdTech', /\b(edtech|ed-tech|learning platform)\b/i],
    ['Web3', /\b(web3|blockchain|crypto|defi)\b/i],
    ['B2B Technology', /\bb2b\b/i],
    ['E-commerce Technology', /\b(e-?commerce|d2c tech|retail tech|logistics tech)\b/i],
  ];
  for (const [label, regex] of rules) {
    if (regex.test(text)) industry.push(label);
  }

  // Detect location
  let location = null;
  const locationMatch = text.match(
    /\b(Bengaluru|Bangalore|Noida|Gurugram|Gurgaon|New Delhi|Delhi NCR|Delhi|Hyderabad|Pune|Mumbai|Chennai|Kolkata|India|San Francisco|New York|Austin|Seattle|Boston|London|Berlin|Paris|Singapore|Toronto|Tel Aviv)\b/i
  );
  if (locationMatch) location = locationMatch[1];

  // Extract lead investor heuristic
  const investors = [];
  const invMatch = text.match(/\bled by\s+([A-Z][A-Za-z0-9&\s.\-]{2,45}?)(?:,|\.|with|alongside|and\s+other|\s+at\s+|\s+to\s+)/);
  if (invMatch) investors.push(invMatch[1].trim());

  // Explicit hiring signals only
  const hiringSignals = [];
  if (/\b(hiring|expand\w*\s+(?:its\s+)?engineering|grow\w*\s+(?:its\s+)?tech\s+team|recruit\w*\s+developers|build\w*\s+out\s+engineering)\b/i.test(text)) {
    hiringSignals.push('Article mentions hiring or team expansion');
  }

  const isTech = industry.length > 0 || /\b(software|tech|platform|app|startup|cloud|data|digital|cyber)\b/i.test(text);
  const isFunding = Boolean(hasFundingKeyword && !isExcluded && !isRumor && startupName.length >= 2);

  let confidenceScore = 35;
  if (startupName) confidenceScore += 15;
  if (fundingAmount) confidenceScore += 15;
  if (fundingStage !== 'Undisclosed') confidenceScore += 10;
  if (industry.length > 0) confidenceScore += 10;
  if (location) confidenceScore += 5;

  return {
    data: validateExtractionResult(
      {
        startupName,
        companyWebsite: null,
        companyLinkedIn: null,
        founders: [],
        fundingAmount,
        fundingCurrency,
        fundingStage,
        announcementDate: article.publishedAt ? new Date(article.publishedAt).toISOString() : null,
        articlePublicationDate: article.publishedAt ? new Date(article.publishedAt).toISOString() : null,
        investors,
        location,
        industry,
        description: (article.snippet || title).slice(0, 320),
        isTechnologyStartup: isTech,
        isFundingAnnouncement: isFunding,
        isNewAnnouncement: true,
        isRumorOnly: isRumor,
        hiringSignals,
        confidenceScore: Math.min(78, confidenceScore),
      },
      article
    ),
    method: 'heuristic',
    error: null,
  };
}

/**
 * Extracts structured startup funding data using Google Gemini API with fallback.
 */
export async function extractFundingInfo(article) {
  if (!hasSecret(env.geminiApiKey)) {
    return heuristicExtractFunding(article);
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent`;

  try {
    const response = await withRetry(
      () =>
        axios.post(
          endpoint,
          {
            contents: [{ role: 'user', parts: [{ text: buildGeminiPrompt(article) }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: EXTRACTION_SCHEMA,
            },
          },
          {
            timeout: env.requestTimeoutMs,
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': env.geminiApiKey,
            },
          }
        ),
      {
        retries: 2,
        baseDelayMs: 1200,
        label: 'GeminiExtraction',
        shouldRetry: isTransientHttpError,
      }
    );

    const textPayload =
      response.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!textPayload) {
      throw new Error('Gemini returned empty candidate text');
    }

    const parsed = JSON.parse(textPayload);
    const validated = validateExtractionResult(parsed, article);

    markIntegrationStatus('gemini', 'Tested', null);
    return {
      data: validated,
      method: 'gemini',
      error: null,
    };
  } catch (error) {
    const errorMsg = error.response?.data?.error?.message || error.message;
    logger.warn('Gemini extraction failed; falling back to heuristic extractor', {
      articleUrl: article.url,
      error: errorMsg,
    });
    markIntegrationStatus('gemini', 'Failed', errorMsg);

    const fallback = heuristicExtractFunding(article);
    return {
      ...fallback,
      error: errorMsg,
    };
  }
}

/**
 * Lightweight connectivity test for the Gemini API (invoked manually from Settings).
 */
export async function testGeminiConnection() {
  if (!hasSecret(env.geminiApiKey)) {
    markIntegrationStatus('gemini', 'Not Configured', 'GEMINI_API_KEY is not set');
    return { ok: false, status: 'Not Configured', message: 'GEMINI_API_KEY is not set in backend/.env' };
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
    )}:generateContent`;
    const response = await axios.post(
      endpoint,
      {
        contents: [{ role: 'user', parts: [{ text: 'Return JSON: {"ok": true}' }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      },
      {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiApiKey },
      }
    );

    const ok = Boolean(response.data?.candidates?.length);
    if (ok) {
      markIntegrationStatus('gemini', 'Tested', null);
      return { ok: true, status: 'Tested', model: env.geminiModel, message: 'Gemini API connected successfully.' };
    }
    throw new Error('Unexpected empty response from Gemini API');
  } catch (error) {
    const msg = error.response?.data?.error?.message || error.message;
    markIntegrationStatus('gemini', 'Failed', msg);
    return { ok: false, status: 'Failed', message: msg };
  }
}
