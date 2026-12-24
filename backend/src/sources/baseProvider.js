import { normalizeTitle, stripHtml } from '../utils/textUtils.js';
import { normalizeUrl } from '../utils/urlNormalizer.js';

/**
 * Standardizes an article item from any source provider into a unified shape.
 */
export function standardizeArticle(raw, source) {
  const url = String(raw.url || raw.link || '').trim();
  const normalizedUrl = normalizeUrl(url);
  const title = stripHtml(raw.title || '').slice(0, 400);
  if (!normalizedUrl || !title) return null;

  const publishedDate = raw.publishedAt ? new Date(raw.publishedAt) : null;
  const validPublishedAt = publishedDate && !Number.isNaN(publishedDate.getTime()) ? publishedDate : null;

  const snippet = stripHtml(raw.snippet || raw.contentSnippet || raw.description || '').slice(0, 1200);
  const content = stripHtml(raw.content || raw['content:encoded'] || raw.summary || snippet).slice(0, 5000);

  return {
    url,
    normalizedUrl,
    title,
    normalizedTitle: normalizeTitle(title),
    snippet,
    content,
    sourceName: raw.sourceName || source.name,
    sourceId: source._id || null,
    sourceType: source.sourceType || 'RSS',
    sourceReliability: source.reliabilityScore ?? 70,
    publishedAt: validPublishedAt,
    fetchedAt: new Date(),
  };
}
