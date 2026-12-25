import axios from 'axios';
import Parser from 'rss-parser';
import { env } from '../../config/env.js';
import { FundingEvent, Startup } from '../../models/index.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';
import { normalizeStartupName } from '../../utils/textUtils.js';
import { buildGoogleNewsRssUrl } from '../../sources/googleNewsProvider.js';
import { logger } from '../../utils/logger.js';

const rssParser = new Parser({
  timeout: Math.min(10000, env.requestTimeoutMs),
  headers: { 'User-Agent': 'FundFlowBot/1.0 (Careers Discovery)' },
});

function buildSlugCandidates(companyName) {
  const clean = normalizeStartupName(companyName);
  if (!clean) return [];
  const compact = clean.replace(/\s+/g, '');
  const hyphen = clean.replace(/\s+/g, '-');
  const firstWord = clean.split(/\s+/)[0];
  const rawLower = String(companyName || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  const set = new Set();
  for (const s of [compact, hyphen, rawLower, firstWord]) {
    if (s && s.length >= 3 && s.length <= 36) set.add(s);
  }
  return [...set].slice(0, 3);
}

/**
 * Checks whether a candidate Greenhouse, Lever, or Ashby slug is a real, active
 * public board AND matches the startup name (prevents false slug collisions).
 */
async function probePublicAtsForStartup(startup) {
  const slugs = buildSlugCandidates(startup.name);
  const normStartup = normalizeStartupName(startup.name);

  for (const slug of slugs) {
    // Greenhouse public boards API
    try {
      const ghUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}`;
      const res = await axios.get(ghUrl, {
        timeout: 6000,
        validateStatus: () => true,
        headers: { 'User-Agent': 'FundFlowBot/1.0' },
      });
      if (res.status === 200 && res.data?.name) {
        const boardNorm = normalizeStartupName(res.data.name);
        if (boardNorm === normStartup || boardNorm.includes(normStartup) || normStartup.includes(boardNorm)) {
          return {
            found: true,
            provider: 'greenhouse',
            careersUrl: `https://boards.greenhouse.io/${slug}`,
            verificationStatus: 'verified',
            note: `Verified Greenhouse board: "${res.data.name}"`,
          };
        }
      }
    } catch {
      // continue probing next ATS
    }

    // Ashby public posting API
    try {
      const ashbyUrl = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`;
      const res = await axios.get(ashbyUrl, {
        timeout: 6000,
        validateStatus: () => true,
        headers: { 'User-Agent': 'FundFlowBot/1.0' },
      });
      if (res.status === 200 && Array.isArray(res.data?.jobs)) {
        // Ashby API doesn't always return company name, so only verify if exact slug match >= 4 chars
        if (slug.length >= 4 && (slug === normStartup.replace(/\s+/g, '') || slug === normStartup.replace(/\s+/g, '-'))) {
          return {
            found: true,
            provider: 'ashby',
            careersUrl: `https://jobs.ashbyhq.com/${slug}`,
            verificationStatus: 'unverified',
            note: `Candidate Ashby board found (${res.data.jobs.length} postings) — verify company identity manually`,
          };
        }
      }
    } catch {
      // continue
    }

    // Lever public postings API
    try {
      const leverUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
      const res = await axios.get(leverUrl, {
        timeout: 6000,
        validateStatus: () => true,
        headers: { 'User-Agent': 'FundFlowBot/1.0' },
      });
      if (res.status === 200 && Array.isArray(res.data) && res.data.length > 0) {
        if (slug.length >= 4 && (slug === normStartup.replace(/\s+/g, '') || slug === normStartup.replace(/\s+/g, '-'))) {
          return {
            found: true,
            provider: 'lever',
            careersUrl: `https://jobs.lever.co/${slug}`,
            verificationStatus: 'unverified',
            note: `Candidate Lever board found (${res.data.length} postings) — verify company identity manually`,
          };
        }
      }
    } catch {
      // continue
    }
  }

  return { found: false };
}

/**
 * Inspects public funding articles attached to the startup for explicit company website
 * or ATS links already stored by FundFlow V1.
 */
async function checkArticleMetadataForLinks(startup) {
  const events = await FundingEvent.find({ startup: startup._id }).select('companyWebsite companyLinkedIn');
  for (const ev of events) {
    if (isValidHttpUrl(ev.companyWebsite)) {
      return { website: ev.companyWebsite.trim(), linkedIn: isValidHttpUrl(ev.companyLinkedIn) ? ev.companyLinkedIn : null };
    }
  }
  return { website: null, linkedIn: null };
}

/**
 * Attempts to discover a startup's official website and Greenhouse/Lever/Ashby careers URL.
 * STRICT RULE: Never overwrites manually configured URLs with unverified discoveries.
 */
export async function discoverCareersForStartup(startupId) {
  const startup = await Startup.findById(startupId);
  if (!startup) throw new Error('Startup not found');

  const result = {
    startupId: String(startup._id),
    name: startup.name,
    websiteStatus: startup.website ? 'existing' : 'not_found',
    careersStatus: startup.careersUrl ? startup.careersVerificationStatus : 'needs_review',
    careersUrl: startup.careersUrl,
    atsProvider: startup.careersAtsProvider || 'none',
    note: '',
  };

  // Skip noisy heuristic names gracefully and flag for manual review
  if (/\b(founder who|ex-special|rollup startup|search startup|dutch ai startup)\b/i.test(startup.name)) {
    if (startup.careersUrlSource !== 'manual') {
      startup.careersVerificationStatus = 'needs_review';
      startup.careersDiscoveryNote = 'Startup name contains headline descriptor; clean name and add official URL manually.';
      startup.lastCareersDiscoveryAt = new Date();
      await startup.save();
    }
    return {
      ...result,
      careersStatus: 'needs_review',
      note: startup.careersDiscoveryNote,
    };
  }

  // 1. Fill missing website from V1 article metadata only if not manually set
  if (!startup.website && startup.websiteSource !== 'manual') {
    const meta = await checkArticleMetadataForLinks(startup);
    if (meta.website) {
      startup.website = meta.website;
      startup.websiteSource = 'article';
      result.websiteStatus = 'discovered_from_article';
    }
    if (meta.linkedIn && !startup.linkedIn) {
      startup.linkedIn = meta.linkedIn;
    }
  }

  // 2. Respect manually configured careers URLs — never overwrite!
  if (startup.careersUrlSource === 'manual' && startup.careersUrl) {
    startup.lastCareersDiscoveryAt = new Date();
    await startup.save();
    return {
      ...result,
      careersStatus: 'manual',
      note: 'Kept manually configured careers URL (never overwritten).',
    };
  }

  // 3. Probe public Greenhouse / Lever / Ashby ATS endpoints
  const atsMatch = await probePublicAtsForStartup(startup);
  if (atsMatch.found) {
    // Only overwrite if existing URL is empty or unverified
    if (!startup.careersUrl || startup.careersVerificationStatus !== 'verified') {
      startup.careersUrl = atsMatch.careersUrl;
      startup.careersUrlSource = 'ats_probe';
      startup.careersAtsProvider = atsMatch.provider;
      startup.careersVerificationStatus = atsMatch.verificationStatus;
      startup.careersDiscoveryNote = atsMatch.note;
      result.careersUrl = atsMatch.careersUrl;
      result.atsProvider = atsMatch.provider;
      result.careersStatus = atsMatch.verificationStatus;
      result.note = atsMatch.note;
    }
    startup.lastCareersDiscoveryAt = new Date();
    await startup.save();
    return result;
  }

  // 4. Lightweight public RSS hint for ATS links (no prohibited scraping)
  try {
    const q = `"${startup.name}" (site:greenhouse.io OR site:lever.co OR site:ashbyhq.com OR site:wellfound.com)`;
    const feed = await rssParser.parseURL(buildGoogleNewsRssUrl(q, startup.isIndia ? 'India' : 'Global'));
    const items = Array.isArray(feed?.items) ? feed.items : [];
    const hit = items.find((it) => /greenhouse\.io|lever\.co|ashbyhq\.com|wellfound\.com/i.test(it.link || ''));
    if (hit?.link && !startup.careersUrl) {
      startup.careersUrl = hit.link;
      startup.careersUrlSource = 'discovered';
      startup.careersVerificationStatus = 'unverified';
      startup.careersDiscoveryNote = `Unverified ATS/job-board reference from public search: ${hit.title || hit.link}`;
      result.careersUrl = hit.link;
      result.careersStatus = 'unverified';
      result.note = startup.careersDiscoveryNote;
      startup.lastCareersDiscoveryAt = new Date();
      await startup.save();
      return result;
    }
  } catch (err) {
    logger.debug('Careers RSS hint skipped', { startup: startup.name, error: err.message });
  }

  // 5. Mark explicitly as needs_review (do NOT invent URLs!)
  startup.careersVerificationStatus = 'needs_review';
  startup.careersDiscoveryNote = 'No verified public ATS board or careers URL found automatically. Add manually via Startup Details.';
  startup.lastCareersDiscoveryAt = new Date();
  await startup.save();

  return {
    ...result,
    careersStatus: 'needs_review',
    note: startup.careersDiscoveryNote,
  };
}

/**
 * Runs careers & ATS discovery across all tracked real startups with concurrency limits.
 */
export async function discoverCareersForAllStartups({ concurrency = 3 } = {}) {
  const startups = await Startup.find({ isDemo: false }).sort({ saved: -1, latestPriorityScore: -1 });
  const results = [];

  for (let i = 0; i < startups.length; i += concurrency) {
    const batch = startups.slice(i, i + concurrency);
    if (i > 0) await new Promise((r) => setTimeout(r, 400));
    const batchRes = await Promise.all(
      batch.map((s) =>
        discoverCareersForStartup(s._id).catch((err) => ({
          startupId: String(s._id),
          name: s.name,
          careersStatus: 'failed',
          note: err.message,
        }))
      )
    );
    results.push(...batchRes);
  }

  const summary = {
    total: results.length,
    verified: results.filter((r) => r.careersStatus === 'verified').length,
    unverified: results.filter((r) => r.careersStatus === 'unverified').length,
    manual: results.filter((r) => r.careersStatus === 'manual').length,
    needsReview: results.filter((r) => r.careersStatus === 'needs_review').length,
    failed: results.filter((r) => r.careersStatus === 'failed').length,
  };

  return { summary, results };
}
