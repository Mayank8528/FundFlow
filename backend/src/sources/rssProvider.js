import Parser from 'rss-parser';
import { env } from '../config/env.js';
import { withRetry, isTransientHttpError } from '../utils/retry.js';
import { isUrlAllowedByRobots } from '../utils/robotsCheck.js';
import { standardizeArticle } from './baseProvider.js';

const parser = new Parser({
  timeout: env.requestTimeoutMs,
  headers: {
    'User-Agent': 'FundFlowBot/1.0 (+https://github.com/fundflow; startup funding RSS reader)',
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  },
  customFields: {
    item: [
      ['content:encoded', 'contentEncoded'],
      ['media:content', 'mediaContent'],
      ['dc:creator', 'creator'],
    ],
  },
});

export async function fetchRssSource(source) {
  const allowed = await isUrlAllowedByRobots(source.url);
  if (!allowed) {
    throw new Error(`Blocked by robots.txt policy for ${source.url}`);
  }

  const feed = await withRetry(() => parser.parseURL(source.url), {
    retries: 2,
    baseDelayMs: 900,
    label: `RSS:${source.name}`,
    shouldRetry: (err) => isTransientHttpError(err) || /timeout|ETIMEDOUT|ECONNRESET/i.test(err?.message || ''),
  });

  const items = Array.isArray(feed?.items) ? feed.items : [];
  const normalized = [];

  for (const item of items.slice(0, 40)) {
    const article = standardizeArticle(
      {
        url: item.link || item.guid,
        title: item.title,
        snippet: item.contentSnippet || item.summary || item.content || '',
        content: item.contentEncoded || item.content || item.contentSnippet || item.summary || '',
        publishedAt: item.isoDate || item.pubDate || null,
        sourceName: source.name,
      },
      source
    );
    if (article) normalized.push(article);
  }

  return normalized;
}
