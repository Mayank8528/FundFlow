import axios from 'axios';
import Parser from 'rss-parser';
import { env } from '../../config/env.js';
import { isUrlAllowedByRobots } from '../../utils/robotsCheck.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';
import { normalizeStartupName, stripHtml } from '../../utils/textUtils.js';
import { withRetry, isTransientHttpError } from '../../utils/retry.js';
import { buildGoogleNewsRssUrl } from '../../sources/googleNewsProvider.js';
import { logger } from '../../utils/logger.js';

const rssParser = new Parser({
  timeout: env.requestTimeoutMs,
  headers: {
    'User-Agent': 'FundFlowBot/1.0 (Startup Hiring Discovery)',
    Accept: 'application/rss+xml, application/xml, text/xml',
  },
});

const ENG_TITLE_FILTER =
  /\b(sde|swe|software|backend|back-end|full[\s-]?stack|developer|engineer|node\.?js|java|python|ai|ml|machine\s+learning|intern|internship|trainee|devops|platform|api)\b/i;

/**
 * Probes official public ATS JSON APIs when a startup's careersUrl points to
 * Greenhouse, Lever, or Ashby. Zero scraping bypasses — uses official public endpoints.
 */
export async function fetchFromOfficialAts(careersUrl, companyName) {
  if (!isValidHttpUrl(careersUrl)) return null;

  try {
    const parsed = new URL(careersUrl);
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split('/').filter(Boolean);

    // Greenhouse: boards.greenhouse.io/<slug>
    if (host.includes('greenhouse.io') && parts.length >= 1) {
      const slug = parts[0] === 'embed' && parts[1] ? parts[1] : parts[0];
      const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`;
      const res = await withRetry(() => axios.get(apiUrl, { timeout: env.requestTimeoutMs }), {
        retries: 1,
        label: `Greenhouse:${slug}`,
        shouldRetry: isTransientHttpError,
      });
      const jobs = Array.isArray(res.data?.jobs) ? res.data.jobs : [];
      return jobs
        .filter((j) => ENG_TITLE_FILTER.test(j.title || ''))
        .slice(0, 25)
        .map((j) => ({
          companyName,
          title: j.title,
          description: stripHtml(j.content || '').slice(0, 2000),
          location: j.location?.name || null,
          applicationUrl: j.absolute_url || null,
          sourceUrl: j.absolute_url || careersUrl,
          publishedAt: j.updated_at || null,
          sourceType: 'greenhouse_ats',
          sourceReliability: 96,
          isOfficialAts: true,
        }));
    }

    // Lever: jobs.lever.co/<slug>
    if (host.includes('lever.co') && parts.length >= 1) {
      const slug = parts[0];
      const apiUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
      const res = await withRetry(() => axios.get(apiUrl, { timeout: env.requestTimeoutMs }), {
        retries: 1,
        label: `Lever:${slug}`,
        shouldRetry: isTransientHttpError,
      });
      const jobs = Array.isArray(res.data) ? res.data : [];
      return jobs
        .filter((j) => ENG_TITLE_FILTER.test(j.text || ''))
        .slice(0, 25)
        .map((j) => ({
          companyName,
          title: j.text,
          description: stripHtml(j.descriptionPlain || j.description || '').slice(0, 2000),
          location: j.categories?.location || null,
          applicationUrl: j.applyUrl || j.hostedUrl || null,
          sourceUrl: j.hostedUrl || careersUrl,
          publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
          sourceType: 'lever_ats',
          sourceReliability: 96,
          isOfficialAts: true,
        }));
    }

    // Ashby: jobs.ashbyhq.com/<slug>
    if (host.includes('ashbyhq.com') && parts.length >= 1) {
      const slug = parts[0];
      const apiUrl = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`;
      const res = await withRetry(() => axios.get(apiUrl, { timeout: env.requestTimeoutMs }), {
        retries: 1,
        label: `Ashby:${slug}`,
        shouldRetry: isTransientHttpError,
      });
      const jobs = Array.isArray(res.data?.jobs) ? res.data.jobs : [];
      return jobs
        .filter((j) => ENG_TITLE_FILTER.test(j.title || ''))
        .slice(0, 25)
        .map((j) => ({
          companyName,
          title: j.title,
          description: stripHtml(j.descriptionPlain || j.descriptionHtml || '').slice(0, 2000),
          location: j.location || null,
          applicationUrl: j.applyUrl || j.jobUrl || null,
          sourceUrl: j.jobUrl || careersUrl,
          publishedAt: j.publishedAt || null,
          sourceType: 'ashby_ats',
          sourceReliability: 96,
          isOfficialAts: true,
        }));
    }

    return null;
  } catch (error) {
    logger.warn('Official ATS fetch failed', { careersUrl, error: error.message });
    return { error: error.message };
  }
}

/**
 * Checks a startup's official careers page (HTML) for public job links while honoring robots.txt.
 */
export async function fetchFromCareersPage(careersUrl, companyName) {
  if (!isValidHttpUrl(careersUrl)) return { items: [], error: null, skipped: true };

  // Try official ATS API first if applicable
  const atsResult = await fetchFromOfficialAts(careersUrl, companyName);
  if (Array.isArray(atsResult)) {
    return { items: atsResult, error: null, source: 'official_ats', succeeded: true };
  }
  if (atsResult?.error) {
    return { items: [], error: atsResult.error, source: 'official_ats', succeeded: false };
  }

  const allowed = await isUrlAllowedByRobots(careersUrl);
  if (!allowed) {
    return { items: [], error: 'Blocked by robots.txt policy', source: 'official_careers', succeeded: false };
  }

  try {
    const res = await axios.get(careersUrl, {
      timeout: Math.min(12000, env.requestTimeoutMs),
      headers: {
        'User-Agent': 'FundFlowBot/1.0 (+https://github.com/fundflow; careers checker)',
        Accept: 'text/html',
      },
      maxContentLength: 2 * 1024 * 1024,
    });

    const html = String(res.data || '');
    const anchorRegex = /<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const seen = new Set();
    const items = [];
    let match;

    while ((match = anchorRegex.exec(html)) !== null && items.length < 20) {
      const hrefRaw = match[1].trim();
      const linkText = stripHtml(match[2]).slice(0, 140);
      if (!linkText || linkText.length < 6) continue;
      if (!ENG_TITLE_FILTER.test(linkText)) continue;

      let resolvedUrl;
      try {
        resolvedUrl = new URL(hrefRaw, careersUrl).toString();
      } catch {
        continue;
      }
      if (!isValidHttpUrl(resolvedUrl) || seen.has(resolvedUrl)) continue;
      seen.add(resolvedUrl);

      items.push({
        companyName,
        title: linkText,
        description: `Listing discovered on official careers page: ${careersUrl}`,
        location: null,
        applicationUrl: resolvedUrl,
        sourceUrl: resolvedUrl,
        publishedAt: null,
        sourceType: 'official_careers',
        sourceReliability: 92,
        isOfficialVerified: true,
      });
    }

    return { items, error: null, source: 'official_careers', succeeded: true };
  } catch (error) {
    const status = error.response?.status;
    return {
      items: [],
      error: status ? `HTTP ${status}` : error.message,
      source: 'official_careers',
      succeeded: false,
    };
  }
}

/**
 * Discovers public hiring announcements, job board links (Greenhouse, Lever, Ashby, Wellfound,
 * LinkedIn public pages), and founder hiring posts via Google News RSS — no login/scraping bypass.
 */
export async function fetchPublicHiringSignalsForStartup(startup) {
  const cleanName = String(startup.name || '').trim();
  if (!cleanName || cleanName.length < 2) {
    return { items: [], error: 'Invalid startup name', succeeded: false };
  }

  const query = `"${cleanName}" (hiring OR careers OR "software engineer" OR "backend" OR "full stack" OR intern OR greenhouse OR lever OR wellfound)`;
  const region = startup.isIndia ? 'India' : 'Global';
  const rssUrl = buildGoogleNewsRssUrl(query, region);

  try {
    const feed = await withRetry(() => rssParser.parseURL(rssUrl), {
      retries: 1,
      baseDelayMs: 900,
      label: `HiringRSS:${cleanName}`,
      shouldRetry: (err) => isTransientHttpError(err) || /timeout|ETIMEDOUT|ECONNRESET/i.test(err?.message || ''),
    });

    const rawItems = Array.isArray(feed?.items) ? feed.items : [];
    const items = [];
    for (const item of rawItems.slice(0, 10)) {
      const title = stripHtml(item.title || '');
      const snippet = stripHtml(item.contentSnippet || item.content || '');
      if (!title || !item.link) continue;

      const isJobSignal = /\b(hiring|hire|careers?|opening|vacancy|job|intern|software\s+engineer|backend|full[\s-]?stack|developer|team\s+expansion|wellfound|greenhouse|lever|ashby)\b/i.test(
        `${title} ${snippet}`
      );
      if (!isJobSignal) continue;

      // Ensure article genuinely refers to this startup
      const normCompany = normalizeStartupName(cleanName);
      if (normCompany && !`${title} ${snippet}`.toLowerCase().includes(normCompany.split(' ')[0])) {
        continue;
      }

      const isPublicAtsLink = /greenhouse\.io|lever\.co|ashbyhq\.com|wellfound\.com/i.test(item.link);

      items.push({
        companyName: cleanName,
        title,
        description: snippet || title,
        location: startup.location || null,
        applicationUrl: isPublicAtsLink ? item.link : null,
        sourceUrl: item.link,
        publishedAt: item.isoDate || item.pubDate || null,
        sourceType: 'public_hiring_news',
        sourceReliability: 72,
        isOfficialVerified: false,
      });
    }

    return { items, error: null, source: 'public_hiring_rss', succeeded: true };
  } catch (error) {
    return { items: [], error: error.message, source: 'public_hiring_rss', succeeded: false };
  }
}

/**
 * Queries public job board APIs (Arbeitnow & Remotive — no API key required)
 * and matches roles against tracked FundFlow startups.
 */
export async function fetchPublicJobBoardsForStartups(startups = []) {
  const nameMap = new Map();
  for (const s of startups) {
    const norm = normalizeStartupName(s.name);
    if (norm && norm.length >= 3) nameMap.set(norm, s);
  }
  if (nameMap.size === 0) return { items: [], errors: [], sourcesAttempted: 0, sourcesFailed: 0 };

  const items = [];
  const errors = [];
  let sourcesAttempted = 0;
  let sourcesFailed = 0;

  // 1. Remotive public API (Software Dev category)
  sourcesAttempted += 1;
  try {
    const res = await axios.get('https://remotive.com/api/remote-jobs', {
      params: { category: 'software-dev', limit: 60 },
      timeout: env.requestTimeoutMs,
      headers: { 'User-Agent': 'FundFlowBot/1.0' },
    });
    const jobs = Array.isArray(res.data?.jobs) ? res.data.jobs : [];
    for (const j of jobs) {
      const matched = nameMap.get(normalizeStartupName(j.company_name));
      if (!matched) continue;
      items.push({
        companyId: matched._id,
        companyName: matched.name,
        title: j.title,
        description: stripHtml(j.description || '').slice(0, 2000),
        location: j.candidate_required_location || 'Remote',
        applicationUrl: j.url || null,
        sourceUrl: j.url,
        publishedAt: j.publication_date || null,
        sourceType: 'remotive_api',
        sourceReliability: 84,
        isOfficialVerified: false,
      });
    }
  } catch (err) {
    sourcesFailed += 1;
    errors.push(`[Remotive API] ${err.message}`);
  }

  // 2. Arbeitnow public API
  sourcesAttempted += 1;
  try {
    const res = await axios.get('https://www.arbeitnow.com/api/job-board-api', {
      timeout: env.requestTimeoutMs,
      headers: { 'User-Agent': 'FundFlowBot/1.0' },
    });
    const jobs = Array.isArray(res.data?.data) ? res.data.data : [];
    for (const j of jobs) {
      const matched = nameMap.get(normalizeStartupName(j.company_name));
      if (!matched || !ENG_TITLE_FILTER.test(j.title || '')) continue;
      items.push({
        companyId: matched._id,
        companyName: matched.name,
        title: j.title,
        description: stripHtml(j.description || '').slice(0, 2000),
        location: j.location || (j.remote ? 'Remote' : null),
        applicationUrl: j.url || null,
        sourceUrl: j.url,
        publishedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null,
        sourceType: 'arbeitnow_api',
        sourceReliability: 80,
        isOfficialVerified: false,
      });
    }
  } catch (err) {
    sourcesFailed += 1;
    errors.push(`[Arbeitnow API] ${err.message}`);
  }

  return { items, errors, sourcesAttempted, sourcesFailed };
}
