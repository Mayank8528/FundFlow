import axios from 'axios';
import { env, hasSecret } from '../config/env.js';
import { withRetry, isTransientHttpError } from '../utils/retry.js';
import { standardizeArticle } from './baseProvider.js';

/**
 * Modular NewsAPI.org integration.
 * Requires NEWS_API_KEY in backend/.env. Gracefully skips if not configured.
 */
export async function fetchNewsApiSource(source) {
  if (!hasSecret(env.newsApiKey)) {
    throw new Error('NEWS_API_KEY is not configured. Add it to backend/.env to enable NewsAPI.');
  }

  const query =
    source.query ||
    '("startup raises" OR "seed funding" OR "Series A" OR "AI startup funding")';

  const fromDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

  const response = await withRetry(
    () =>
      axios.get('https://newsapi.org/v2/everything', {
        params: {
          q: query,
          language: 'en',
          sortBy: 'publishedAt',
          pageSize: 30,
          from: fromDate,
        },
        timeout: env.requestTimeoutMs,
        headers: {
          'X-Api-Key': env.newsApiKey,
          'User-Agent': 'FundFlowBot/1.0',
        },
      }),
    {
      retries: 1,
      baseDelayMs: 1200,
      label: `NewsAPI:${source.name}`,
      shouldRetry: isTransientHttpError,
    }
  );

  const items = Array.isArray(response.data?.articles) ? response.data.articles : [];
  const normalized = [];

  for (const item of items) {
    const article = standardizeArticle(
      {
        url: item.url,
        title: item.title,
        snippet: item.description || '',
        content: item.content || item.description || '',
        publishedAt: item.publishedAt || null,
        sourceName: item.source?.name || source.name,
      },
      source
    );
    if (article) normalized.push(article);
  }

  return normalized;
}
