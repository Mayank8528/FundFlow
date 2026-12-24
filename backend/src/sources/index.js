import { fetchRssSource } from './rssProvider.js';
import { fetchGoogleNewsSource } from './googleNewsProvider.js';
import { fetchGdeltSource } from './gdeltProvider.js';
import { fetchNewsApiSource } from './newsApiProvider.js';

const PROVIDERS = {
  rss: fetchRssSource,
  google_news: fetchGoogleNewsSource,
  gdelt: fetchGdeltSource,
  newsapi: fetchNewsApiSource,
};

/**
 * Fetches normalized articles from any configured source using its provider module.
 */
export async function fetchFromSource(source) {
  const handler = PROVIDERS[source.provider];
  if (!handler) {
    throw new Error(`Unsupported source provider: ${source.provider}`);
  }
  return handler(source);
}

export function getRegisteredProviders() {
  return Object.keys(PROVIDERS);
}
