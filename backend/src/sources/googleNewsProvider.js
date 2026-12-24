import Parser from 'rss-parser';
import { env } from '../config/env.js';
import { withRetry, isTransientHttpError } from '../utils/retry.js';
import { standardizeArticle } from './baseProvider.js';

const parser = new Parser({
  timeout: env.requestTimeoutMs,
  headers: {
    'User-Agent': 'FundFlowBot/1.0 (Google News RSS Reader)',
    Accept: 'application/rss+xml, application/xml, text/xml',
  },
});

export function buildGoogleNewsRssUrl(query, region = 'Global') {
  const encoded = encodeURIComponent(query);
  if (region === 'India') {
    return `https://news.google.com/rss/search?q=${encoded}&hl=en-IN&gl=IN&ceid=IN:en`;
  }
  return `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;
}

export async function fetchGoogleNewsSource(source) {
  const feedUrl = source.query
    ? buildGoogleNewsRssUrl(source.query, source.region || 'Global')
    : source.url;

  const feed = await withRetry(() => parser.parseURL(feedUrl), {
    retries: 2,
    baseDelayMs: 900,
    label: `GoogleNews:${source.name}`,
    shouldRetry: (err) => isTransientHttpError(err) || /timeout|ETIMEDOUT|ECONNRESET/i.test(err?.message || ''),
  });

  const items = Array.isArray(feed?.items) ? feed.items : [];
  const normalized = [];

  for (const item of items.slice(0, 25)) {
    // Google News titles often end with " - Publisher Name"
    const rawTitle = String(item.title || '');
    const publisherMatch = rawTitle.match(/\s+-\s+([^-]+)$/);
    const publisher = publisherMatch ? publisherMatch[1].trim() : source.name;

    const article = standardizeArticle(
      {
        url: item.link,
        title: rawTitle,
        snippet: item.contentSnippet || item.content || '',
        content: item.content || item.contentSnippet || '',
        publishedAt: item.isoDate || item.pubDate || null,
        sourceName: publisher || source.name,
      },
      source
    );
    if (article) normalized.push(article);
  }

  return normalized;
}
