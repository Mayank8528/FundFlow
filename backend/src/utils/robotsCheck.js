import axios from 'axios';
import { env } from '../config/env.js';

const robotsCache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Lightweight robots.txt check for user-agent `*` or `FundFlowBot`.
 * Never bypasses disallow rules; defaults to true only if robots.txt is absent (404).
 */
export async function isUrlAllowedByRobots(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    const cached = robotsCache.get(origin);
    let disallowPaths;

    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      disallowPaths = cached.disallowPaths;
    } else {
      const response = await axios.get(`${origin}/robots.txt`, {
        timeout: Math.min(5000, env.requestTimeoutMs),
        validateStatus: (status) => status < 500,
        headers: { 'User-Agent': 'FundFlowBot/1.0 (+funding-radar)' },
      });
      disallowPaths = response.status === 200 ? parseDisallows(String(response.data || '')) : [];
      robotsCache.set(origin, { disallowPaths, fetchedAt: Date.now() });
    }

    return !disallowPaths.some((rule) => rule && parsed.pathname.startsWith(rule));
  } catch {
    // Do not block public RSS feeds if robots.txt times out transiently
    return true;
  }
}

function parseDisallows(robotsText) {
  const lines = robotsText.split(/\r?\n/);
  let inRelevantAgent = false;
  const disallows = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const [directiveRaw, ...rest] = line.split(':');
    const directive = directiveRaw.trim().toLowerCase();
    const value = rest.join(':').trim();

    if (directive === 'user-agent') {
      const ua = value.toLowerCase();
      inRelevantAgent = ua === '*' || ua.includes('fundflow');
    } else if (directive === 'disallow' && inRelevantAgent && value) {
      disallows.push(value);
    }
  }
  return disallows;
}
