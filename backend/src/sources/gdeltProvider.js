import axios from 'axios';
import { env } from '../config/env.js';
import { withRetry, isTransientHttpError } from '../utils/retry.js';
import { standardizeArticle } from './baseProvider.js';

/**
 * Fetches funding announcements from the public GDELT DOC 2.0 API (no API key required).
 */
export async function fetchGdeltSource(source) {
  if (!env.gdeltEnabled) {
    return [];
  }

  const query = source.query || '(startup AND (raises OR funding OR "Series A" OR "seed round"))';
  const endpoint = 'https://api.gdeltproject.org/api/v2/doc/doc';

  const response = await withRetry(
    () =>
      axios.get(endpoint, {
        params: {
          query,
          mode: 'artlist',
          maxrecords: 25,
          format: 'json',
          sort: 'datedesc',
          timespan: '24h',
        },
        timeout: env.requestTimeoutMs,
        headers: {
          'User-Agent': 'FundFlowBot/1.0 (GDELT API Client)',
        },
      }),
    {
      retries: 2,
      baseDelayMs: 1200,
      label: `GDELT:${source.name}`,
      shouldRetry: isTransientHttpError,
    }
  );

  const articles = Array.isArray(response.data?.articles) ? response.data.articles : [];
  const normalized = [];

  for (const item of articles) {
    // GDELT seendate format: YYYYMMDDTHHMMSSZ
    let publishedAt = null;
    if (item.seendate && /^\d{8}T\d{6}Z$/.test(item.seendate)) {
      const s = item.seendate;
      publishedAt = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`;
    }

    const article = standardizeArticle(
      {
        url: item.url,
        title: item.title,
        snippet: item.domain ? `Published via ${item.domain}` : '',
        content: item.title || '',
        publishedAt,
        sourceName: item.domain || source.name,
      },
      source
    );
    if (article) normalized.push(article);
  }

  return normalized;
}
