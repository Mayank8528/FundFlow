import { logger } from './logger.js';

/**
 * Retries an async operation with exponential backoff + jitter.
 */
export async function withRetry(fn, options = {}) {
  const {
    retries = 2,
    baseDelayMs = 800,
    maxDelayMs = 10000,
    label = 'operation',
    shouldRetry = () => true,
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !shouldRetry(error, attempt)) {
        break;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const jitter = Math.floor(Math.random() * 250);
      const delay = exp + jitter;
      logger.warn(`Retrying ${label} after error`, {
        attempt: attempt + 1,
        maxRetries: retries,
        delayMs: delay,
        error: error.message,
      });
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

export function isTransientHttpError(error) {
  if (!error) return false;
  const status = error.response?.status;
  if (status === 429 || (status >= 500 && status <= 599)) return true;
  const code = error.code;
  return ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ECONNABORTED', 'ENOTFOUND'].includes(code);
}
