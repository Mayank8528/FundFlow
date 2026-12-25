import axios from 'axios';
import { env } from '../../config/env.js';
import { isValidHttpUrl } from '../../utils/urlNormalizer.js';
import { isUrlAllowedByRobots } from '../../utils/robotsCheck.js';

const CLOSED_PHRASES_REGEX =
  /\b(job\s+(?:is\s+)?(?:no\s+longer\s+available|has\s+expired|closed)|position\s+(?:has\s+been\s+)?filled|no\s+longer\s+accepting\s+applications|this\s+role\s+is\s+closed|listing\s+has\s+ended|404\s+not\s+found)\b/i;

/**
 * Checks whether an official application URL or careers page still responds with an open listing.
 * Never treats timeouts, 429s, 403s, or 5xx errors as proof that a job expired!
 */
export async function verifyJobUrlLive(targetUrl) {
  if (!isValidHttpUrl(targetUrl)) {
    return { outcome: 'unknown', reason: 'No valid application URL to verify', httpStatus: null };
  }

  const allowed = await isUrlAllowedByRobots(targetUrl);
  if (!allowed) {
    return { outcome: 'unknown', reason: 'Verification skipped due to robots.txt', httpStatus: null };
  }

  try {
    const response = await axios.get(targetUrl, {
      timeout: Math.min(10000, env.requestTimeoutMs),
      maxRedirects: 5,
      validateStatus: () => true,
      headers: {
        'User-Agent': 'FundFlowBot/1.0 (+https://github.com/fundflow; job verification)',
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
      },
    });

    const status = response.status;
    if (status === 404 || status === 410) {
      return { outcome: 'expired', reason: `Official page returned HTTP ${status}`, httpStatus: status };
    }

    if (status === 401 || status === 403 || status === 429 || status >= 500) {
      return { outcome: 'unknown', reason: `Temporary/restricted HTTP ${status}`, httpStatus: status };
    }

    if (status >= 200 && status < 300) {
      const bodyStr = typeof response.data === 'string' ? response.data.slice(0, 20000) : '';
      if (bodyStr && CLOSED_PHRASES_REGEX.test(bodyStr)) {
        return { outcome: 'expired', reason: 'Official page indicates position is closed/filled', httpStatus: status };
      }
      return { outcome: 'verified', reason: 'Official application page returned HTTP 200 OK', httpStatus: status };
    }

    return { outcome: 'unknown', reason: `Unhandled HTTP ${status}`, httpStatus: status };
  } catch (error) {
    return { outcome: 'unknown', reason: `Network/timeout error: ${error.message}`, httpStatus: null };
  }
}

/**
 * Pure hiring status calculator obeying FundFlow V2 rules:
 * - Failed scan NEVER overwrites status to "No Current Opening Found".
 * - Actively Hiring: >= 1 open verified job listing.
 * - Hiring Signal Found: credible public hiring announcement or unverified role, no verified vacancy yet.
 * - No Current Opening Found: recent successful scan found 0 open jobs/signals.
 * - Hiring Status Unknown: no reliable scan or insufficient info.
 */
export function computeStartupHiringStatus({
  verifiedOpenCount = 0,
  unverifiedOpenCount = 0,
  hasHiringSignal = false,
  lastScanSucceeded = false,
  previousStatus = 'Hiring Status Unknown',
}) {
  if (verifiedOpenCount > 0) return 'Actively Hiring';
  if (unverifiedOpenCount > 0 || hasHiringSignal) return 'Hiring Signal Found';
  if (lastScanSucceeded) return 'No Current Opening Found';
  return previousStatus || 'Hiring Status Unknown';
}

/**
 * Determines whether a previously open job should transition to Expired.
 * Requires either explicit confirmed HTTP 404/410/closed text OR >= 2 consecutive
 * successful scans where the job was absent.
 */
export function shouldMarkJobExpired({
  urlCheckOutcome = 'unknown',
  consecutiveMissingScans = 0,
  minMissingThreshold = 2,
}) {
  if (urlCheckOutcome === 'verified') return false;
  if (urlCheckOutcome === 'expired') return true;
  if (consecutiveMissingScans >= minMissingThreshold) return true;
  return false;
}
