import axios from 'axios';
import Parser from 'rss-parser';
import { env, hasSecret } from '../../config/env.js';
import { FundingEvent, NewsArticle, Startup } from '../../models/index.js';
import { Contact } from './contact.model.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';
import { stripHtml } from '../../utils/textUtils.js';
import { withRetry, isTransientHttpError } from '../../utils/retry.js';
import { buildGoogleNewsRssUrl } from '../../sources/googleNewsProvider.js';
import { markIntegrationStatus } from '../../services/integrationStatus.js';
import { logger } from '../../utils/logger.js';

const rssParser = new Parser({
  timeout: Math.min(12000, env.requestTimeoutMs),
  headers: {
    'User-Agent': 'FundFlowBot/1.0 (Public Founder/Leadership Discovery)',
    Accept: 'application/rss+xml, application/xml, text/xml',
  },
});

const EMAIL_REGEX = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
const INVALID_NAMES_REGEX =
  /^(unknown|n\/a|none|null|founder|co-?founder|ceo|cto|team|staff|anonymous|spokesperson|admin|editor|reporter|author)$/i;

const CONTACT_EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    contacts: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          designation: { type: 'STRING', nullable: true },
          roleType: {
            type: 'STRING',
            enum: ['founder', 'cto', 'engineering_head', 'hiring_manager', 'recruiter', 'other'],
          },
          linkedInUrl: { type: 'STRING', nullable: true },
          publicEmail: { type: 'STRING', nullable: true },
          confidenceScore: { type: 'NUMBER' },
        },
        required: ['name', 'roleType', 'confidenceScore'],
      },
    },
  },
  required: ['contacts'],
};

export function normalizePersonName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildNormalizedContactKey(startupId, name) {
  return `${String(startupId)}::${normalizePersonName(name)}`;
}

export function isValidPersonName(name) {
  const clean = stripHtml(String(name || '')).trim();
  if (clean.length < 3 || clean.length > 80) return false;
  if (INVALID_NAMES_REGEX.test(clean)) return false;
  if (/\d/.test(clean)) return false;
  const parts = clean.split(/\s+/).filter(Boolean);
  return parts.length >= 2 && parts.length <= 5;
}

export function isValidLinkedInProfileUrl(rawUrl) {
  if (!isValidHttpUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (host === 'linkedin.com' || host.endsWith('.linkedin.com')) && /\/in\//i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function isValidPublicEmail(rawEmail) {
  if (!rawEmail || typeof rawEmail !== 'string') return false;
  const trimmed = rawEmail.trim().toLowerCase();
  if (!EMAIL_REGEX.test(trimmed)) return false;
  // Exclude obvious placeholder/non-personal emails
  if (/example\.com|test\.com|noreply@|no-reply@|donotreply@|privacy@|support@/.test(trimmed)) return false;
  return true;
}

export function classifyRoleTypeFromDesignation(designation = '') {
  const d = String(designation || '').toLowerCase();
  if (/\b(cto|chief\s+technology\s+officer|chief\s+technical\s+officer)\b/.test(d)) return 'cto';
  if (/\b(co[\s-]?founder|founder|ceo|chief\s+executive)\b/.test(d)) return 'founder';
  if (/\b(vp\s+engineering|head\s+of\s+engineering|engineering\s+head|director\s+of\s+engineering|principal\s+architect)\b/.test(d)) {
    return 'engineering_head';
  }
  if (/\b(engineering\s+manager|hiring\s+manager|tech\s+lead)\b/.test(d)) return 'hiring_manager';
  if (/\b(recruiter|talent\s+acquisition|people\s+ops|hr\b|human\s+resources)\b/.test(d)) return 'recruiter';
  return 'other';
}

export function validateExtractedContact(raw, sourceMeta = {}) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const name = stripHtml(String(safe.name || '')).trim();
  if (!isValidPersonName(name)) return null;

  const designation = safe.designation && !/^(null|none|unknown|n\/a)$/i.test(String(safe.designation))
    ? stripHtml(String(safe.designation)).slice(0, 120)
    : null;

  const allowedRoles = ['founder', 'cto', 'engineering_head', 'hiring_manager', 'recruiter', 'other'];
  const roleType = allowedRoles.includes(safe.roleType)
    ? safe.roleType
    : classifyRoleTypeFromDesignation(designation);

  // Only keep LinkedIn profile URLs or emails explicitly present & valid
  const linkedInUrl = isValidLinkedInProfileUrl(safe.linkedInUrl) ? safe.linkedInUrl.trim() : null;
  const publicEmail = isValidPublicEmail(safe.publicEmail) ? safe.publicEmail.trim().toLowerCase() : null;

  const rawConf = Number(safe.confidenceScore);
  const confidenceScore = Number.isFinite(rawConf) ? Math.max(0, Math.min(100, Math.round(rawConf))) : 60;

  return {
    name,
    designation,
    roleType,
    linkedInUrl,
    publicEmail,
    sourceUrl: isValidHttpUrl(sourceMeta.sourceUrl) ? sourceMeta.sourceUrl.trim() : null,
    sourceName: String(sourceMeta.sourceName || 'Public News').slice(0, 120),
    sourceType: sourceMeta.sourceType || 'public_news_rss',
    verificationStatus: confidenceScore >= 85 && sourceMeta.isPrimaryArticle ? 'Verified' : 'Unverified',
    confidenceScore,
  };
}

/**
 * Deterministic fallback extractor for headlines/snippets mentioning founders/CTOs.
 */
export function heuristicExtractContacts(text, companyName = '', sourceMeta = {}) {
  const clean = stripHtml(String(text || ''));
  const found = [];
  const patterns = [
    /(?:founded\s+by|co[\s-]?founded\s+by|led\s+by\s+founder)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})(?:\s+(?:and|,)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}))?/g,
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}),?\s+(Co[\s-]?founder(?:\s*&\s*(?:CEO|CTO))?|Founder(?:\s*&\s*(?:CEO|CTO))?|CTO|Chief Technology Officer|VP of Engineering|Head of Engineering)\b/g,
  ];

  for (const regex of patterns) {
    let m;
    while ((m = regex.exec(clean)) !== null && found.length < 6) {
      if (regex.source.startsWith('(?:founded')) {
        if (m[1]) found.push({ name: m[1], designation: 'Founder', roleType: 'founder', confidenceScore: 68 });
        if (m[2]) found.push({ name: m[2], designation: 'Co-Founder', roleType: 'founder', confidenceScore: 68 });
      } else {
        found.push({
          name: m[1],
          designation: m[2],
          roleType: classifyRoleTypeFromDesignation(m[2]),
          confidenceScore: 70,
        });
      }
    }
  }

  return found
    .map((c) => validateExtractedContact(c, sourceMeta))
    .filter(Boolean);
}

/**
 * Uses Gemini structured JSON extraction to pull real, publicly named founders,
 * CTOs, engineering heads, hiring managers, and recruiters strictly from source text.
 */
export async function extractContactsWithGemini(text, companyName, sourceMeta = {}) {
  if (!hasSecret(env.geminiApiKey)) {
    return {
      contacts: heuristicExtractContacts(text, companyName, sourceMeta),
      method: 'heuristic',
      error: null,
    };
  }

  const prompt = `You are FundFlow V3's leadership & recruiting contact analyst.
Extract ONLY real people explicitly named in the text below who hold a founder, co-founder, CEO, CTO, engineering head, hiring manager, or recruiter role at "${companyName}".

STRICT ANTI-HALLUCINATION RULES:
- Never invent people, emails, or LinkedIn URLs.
- Set linkedInUrl = null unless a literal linkedin.com/in/... URL appears in the text.
- Set publicEmail = null unless a literal professional email address appears in the text.
- Ignore investors, journalists, authors, and people from other companies.
- Return an empty contacts array if nobody from "${companyName}" is explicitly named.

Text (Source: ${sourceMeta.sourceName || 'Public article'}):
${stripHtml(text).slice(0, 3500)}

Return valid JSON matching the schema.`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent`;

  try {
    const res = await withRetry(
      () =>
        axios.post(
          endpoint,
          {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: CONTACT_EXTRACTION_SCHEMA,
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
      { retries: 1, baseDelayMs: 1000, label: 'GeminiContactExtraction', shouldRetry: isTransientHttpError }
    );

    const payload = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(payload);
    markIntegrationStatus('gemini', 'Tested', null);

    const validated = (Array.isArray(parsed.contacts) ? parsed.contacts : [])
      .map((c) => validateExtractedContact(c, sourceMeta))
      .filter(Boolean);

    return { contacts: validated, method: 'gemini', error: null };
  } catch (error) {
    const msg = error.response?.data?.error?.message || error.message;
    logger.warn('Gemini contact extraction failed; falling back to heuristic', { companyName, error: msg });
    return {
      contacts: heuristicExtractContacts(text, companyName, sourceMeta),
      method: 'heuristic',
      error: msg,
    };
  }
}

/**
 * Discovers publicly named founders, CTOs, engineering heads, hiring managers,
 * and recruiters for a single tracked startup from permitted public sources:
 * 1) Existing Startup/FundingEvent founder fields
 * 2) Stored V1 NewsArticle text
 * 3) Public Google News RSS queries
 *
 * Strictly NO LinkedIn scraping and NO fabricated emails or profile URLs.
 */
export async function discoverContactsForStartup(startupId) {
  const startup = await Startup.findById(startupId);
  if (!startup) throw new Error('Startup not found');

  const stats = {
    startupId: String(startup._id),
    companyName: startup.name,
    sourcesScanned: 0,
    contactsCreated: 0,
    duplicatesMerged: 0,
    geminiFailures: 0,
    errors: [],
    createdContacts: [],
  };

  const candidates = [];

  // 1. Existing startup / funding event founder records
  const fundingEvents = await FundingEvent.find({ startup: startup._id }).select(
    'founders primarySourceUrl primarySourceName sources'
  );
  const existingFounders = new Set([...(startup.founders || [])]);
  for (const ev of fundingEvents) {
    for (const f of ev.founders || []) existingFounders.add(f);
  }
  for (const founderName of existingFounders) {
    const valid = validateExtractedContact(
      { name: founderName, designation: 'Founder', roleType: 'founder', confidenceScore: 88 },
      {
        sourceUrl: fundingEvents[0]?.primarySourceUrl || null,
        sourceName: fundingEvents[0]?.primarySourceName || 'Startup Record',
        sourceType: 'startup_record',
        isPrimaryArticle: true,
      }
    );
    if (valid) candidates.push(valid);
  }

  // 2. Stored V1 NewsArticle snippets/content linked to funding events
  const articleIds = [];
  for (const ev of fundingEvents) {
    for (const src of ev.sources || []) {
      if (src.articleId) articleIds.push(src.articleId);
    }
  }
  if (articleIds.length > 0) {
    const articles = await NewsArticle.find({ _id: { $in: articleIds } }).limit(5);
    for (const art of articles) {
      stats.sourcesScanned += 1;
      const text = `${art.title}. ${art.snippet || ''} ${art.content || ''}`;
      const res = await extractContactsWithGemini(text, startup.name, {
        sourceUrl: art.url,
        sourceName: art.sourceName,
        sourceType: 'funding_article',
        isPrimaryArticle: true,
      });
      if (res.error) stats.geminiFailures += 1;
      candidates.push(...res.contacts);
    }
  }

  // 3. Public Google News RSS search for founders, CTOs, engineering heads & hiring leaders
  const query = `"${startup.name}" (founder OR "co-founder" OR CTO OR "VP Engineering" OR "Head of Engineering" OR "engineering manager" OR recruiter)`;
  try {
    stats.sourcesScanned += 1;
    const feed = await rssParser.parseURL(buildGoogleNewsRssUrl(query, startup.isIndia ? 'India' : 'Global'));
    const items = (Array.isArray(feed?.items) ? feed.items : []).slice(0, 6);
    if (items.length > 0) {
      const combinedText = items
        .map((it) => `Title: ${stripHtml(it.title || '')}\nSnippet: ${stripHtml(it.contentSnippet || '')}`)
        .join('\n---\n');
      const res = await extractContactsWithGemini(combinedText, startup.name, {
        sourceUrl: items[0].link || null,
        sourceName: 'Google News RSS',
        sourceType: 'public_news_rss',
        isPrimaryArticle: false,
      });
      if (res.error) stats.geminiFailures += 1;
      candidates.push(...res.contacts);
    }
  } catch (err) {
    stats.errors.push(`[PublicNewsRSS] ${err.message}`);
  }

  // Deduplicate & persist strictly validated contacts
  for (const c of candidates) {
    const key = buildNormalizedContactKey(startup._id, c.name);
    const existing = await Contact.findOne({ normalizedContactKey: key });
    if (existing) {
      stats.duplicatesMerged += 1;
      let changed = false;
      if (!existing.designation && c.designation) {
        existing.designation = c.designation;
        changed = true;
      }
      if (existing.roleType === 'other' && c.roleType !== 'other') {
        existing.roleType = c.roleType;
        changed = true;
      }
      if (!existing.linkedInUrl && c.linkedInUrl) {
        existing.linkedInUrl = c.linkedInUrl;
        changed = true;
      }
      if (!existing.publicEmail && c.publicEmail) {
        existing.publicEmail = c.publicEmail;
        changed = true;
      }
      if (c.confidenceScore > existing.confidenceScore) {
        existing.confidenceScore = c.confidenceScore;
        changed = true;
      }
      if (changed) await existing.save();
      continue;
    }

    const created = await Contact.create({
      startupId: startup._id,
      companyName: startup.name,
      normalizedContactKey: key,
      ...c,
    });
    stats.contactsCreated += 1;
    stats.createdContacts.push({
      id: String(created._id),
      name: created.name,
      designation: created.designation,
      roleType: created.roleType,
      verificationStatus: created.verificationStatus,
      sourceName: created.sourceName,
    });
  }

  // Backfill newly discovered founder names onto Startup.founders if empty
  if ((!startup.founders || startup.founders.length === 0) && stats.createdContacts.length > 0) {
    const founderNames = stats.createdContacts
      .filter((c) => c.roleType === 'founder' || c.roleType === 'cto')
      .map((c) => c.name);
    if (founderNames.length > 0) {
      startup.founders = founderNames;
      await startup.save();
    }
  }

  return stats;
}
