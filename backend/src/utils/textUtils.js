import { CURRENCY_TO_USD_APPROX, INDIA_CITIES } from '../config/constants.js';

const COMPANY_SUFFIXES =
  /\b(inc\.?|incorporated|llc|ltd\.?|limited|pvt\.?|private|corp\.?|corporation|technologies|technology|labs?|ai\s+inc|software|solutions)\b/gi;

/**
 * Strips punctuation, legal suffixes, and extra whitespace for consistent matching.
 */
export function normalizeStartupName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(COMPANY_SUFFIXES, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeFundingStage(stage) {
  if (!stage || typeof stage !== 'string') return 'Undisclosed';
  const s = stage.trim().toLowerCase();
  if (/pre[\s-]?seed/.test(s)) return 'Pre-Seed';
  if (/\bseed\b/.test(s)) return 'Seed';
  if (/series\s*a\b/.test(s)) return 'Series A';
  if (/series\s*b\b/.test(s)) return 'Series B';
  if (/series\s*c\b/.test(s)) return 'Series C';
  if (/series\s*[d-z]\b|series\s*d\+|growth|late[\s-]?stage/.test(s)) return 'Series D+';
  return 'Undisclosed';
}

export function normalizeTitle(title) {
  if (!title || typeof title !== 'string') return '';
  return title
    .toLowerCase()
    .replace(/\s+-\s+[^-]+$/, '') // remove trailing " - Publisher" from Google News titles
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips HTML tags and normalizes whitespace.
 */
export function stripHtml(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Dice coefficient bigram similarity (0..1).
 */
export function stringSimilarity(a, b) {
  const s1 = String(a || '').toLowerCase().trim();
  const s2 = String(b || '').toLowerCase().trim();
  if (!s1 && !s2) return 1;
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;

  const bigrams = new Map();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
  }

  let matches = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams.get(bg) || 0;
    if (count > 0) {
      bigrams.set(bg, count - 1);
      matches++;
    }
  }

  return (2 * matches) / (s1.length + s2.length - 2);
}

/**
 * Parses amounts like "$12M", "₹50 Cr", "Rs 10 crore", "€4.5 million", "$750K" into USD approx.
 */
export function parseFundingAmountToUsd(amount, currency) {
  if (amount === null || amount === undefined) return null;
  if (typeof amount === 'number' && Number.isFinite(amount)) {
    const rate = CURRENCY_TO_USD_APPROX[String(currency || 'USD').toUpperCase()] || 1;
    return Math.round(amount * rate);
  }

  const raw = String(amount).trim();
  if (!raw || /undisclosed|unknown|n\/a/i.test(raw)) return null;

  let detectedCurrency = currency ? String(currency).toUpperCase() : null;
  if (!detectedCurrency) {
    if (/₹|rs\.?|inr|crore|\bcr\b|lakh/i.test(raw)) detectedCurrency = 'INR';
    else if (/€|eur/i.test(raw)) detectedCurrency = 'EUR';
    else if (/£|gbp/i.test(raw)) detectedCurrency = 'GBP';
    else if (/s\$|sgd/i.test(raw)) detectedCurrency = 'SGD';
    else detectedCurrency = 'USD';
  }

  const numMatch = raw.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  let value = Number.parseFloat(numMatch[1]);
  if (!Number.isFinite(value)) return null;

  const lower = raw.toLowerCase();
  if (/\bb\b|billion|\bbn\b/.test(lower)) value *= 1_000_000_000;
  else if (/\bm\b|million|\bmn\b/.test(lower)) value *= 1_000_000;
  else if (/\bk\b|thousand/.test(lower)) value *= 1_000;
  else if (/crore|\bcr\b/.test(lower)) value *= 10_000_000;
  else if (/lakh/.test(lower)) value *= 100_000;

  const rate = CURRENCY_TO_USD_APPROX[detectedCurrency] || 1;
  return Math.round(value * rate);
}

export function isIndiaLocation(location) {
  if (!location || typeof location !== 'string') return false;
  const lower = location.toLowerCase();
  return INDIA_CITIES.some((city) => lower.includes(city.toLowerCase()));
}
