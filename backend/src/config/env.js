import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env first, falling back to root .env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function toBool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: toInt(process.env.PORT, 5000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  backendUrl: process.env.BACKEND_URL || 'http://localhost:5000',

  mongodbUri: (process.env.MONGODB_URI || '').trim(),

  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),

  newsApiKey: (process.env.NEWS_API_KEY || '').trim(),
  gdeltEnabled: toBool(process.env.GDELT_ENABLED, true),

  gmailUser: (process.env.GMAIL_USER || '').trim(),
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || '').trim(),
  notificationEmail: (process.env.NOTIFICATION_EMAIL || process.env.GMAIL_USER || '').trim(),
  smtpHost: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  smtpPort: toInt(process.env.SMTP_PORT, 465),
  smtpSecure: toBool(process.env.SMTP_SECURE, true),

  // HTTPS Email API providers (bypass Render Free SMTP port blocks — port 443)
  brevoApiKey: (process.env.BREVO_API_KEY || '').trim(),
  resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
  emailFrom: (process.env.EMAIL_FROM || process.env.GMAIL_USER || '').trim(),

  // V3.1 Gmail OAuth 2.0 (for personalized startup outreach from user's Gmail)
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  googleOauthRedirectUri: (
    process.env.GOOGLE_OAUTH_REDIRECT_URI ||
    `${process.env.BACKEND_URL || 'http://localhost:5000'}/api/gmail/callback`
  ).trim(),
  gmailTokenEncryptionKey: (process.env.GMAIL_TOKEN_ENCRYPTION_KEY || '').trim(),
  gmailEnableReplySync: toBool(process.env.GMAIL_ENABLE_REPLY_SYNC, false),

  schedulerEnabled: toBool(process.env.SCHEDULER_ENABLED, true),
  scanIntervalMinutes: Math.max(1, toInt(process.env.SCAN_INTERVAL_MINUTES, 5)),
  scanOnStartup: toBool(process.env.SCAN_ON_STARTUP, true),
  maxAiArticlesPerScan: toInt(process.env.MAX_AI_ARTICLES_PER_SCAN, 25),
  requestTimeoutMs: toInt(process.env.REQUEST_TIMEOUT_MS, 15000),
  dailyDigestHourUtc: Math.min(23, Math.max(0, Number.parseInt(process.env.DAILY_DIGEST_HOUR_UTC ?? '3', 10) || 3)),

  demoModeAllowed: toBool(process.env.DEMO_MODE_ALLOWED, true),
  trustProxy: toBool(process.env.TRUST_PROXY, true),

  // V2 Hiring Intelligence
  hiringScanEnabled: toBool(process.env.HIRING_SCAN_ENABLED, true),
  hiringScanIntervalMinutes: Math.max(5, toInt(process.env.HIRING_SCAN_INTERVAL_MINUTES, 30)),
  minJobMatchScore: Math.min(100, Math.max(0, Number.parseInt(process.env.MIN_JOB_MATCH_SCORE ?? '65', 10) || 65)),
  hiringScanConcurrency: Math.min(5, Math.max(1, toInt(process.env.HIRING_SCAN_CONCURRENCY, 2))),
  hiringCompanyCooldownMinutes: Math.max(5, toInt(process.env.HIRING_COMPANY_COOLDOWN_MINUTES, 60)),
  maxAiJobsPerScan: toInt(process.env.MAX_AI_JOBS_PER_SCAN, 15),

  // Optional API protection token for write/private endpoints in public deployments
  apiAccessToken: (process.env.API_ACCESS_TOKEN || '').trim(),

  // Single-user browser session auth (backend-only — NEVER expose in VITE_*)
  adminPassword: (process.env.ADMIN_PASSWORD || '').trim(),
  sessionSecret: (process.env.SESSION_SECRET || '').trim(),
  sessionTtlHours: Math.max(1, toInt(process.env.SESSION_TTL_HOURS, 168)),
  cookieSameSite: ['lax', 'strict', 'none'].includes(String(process.env.COOKIE_SAMESITE || 'lax').toLowerCase())
    ? String(process.env.COOKIE_SAMESITE || 'lax').toLowerCase()
    : 'lax',
};

export function hasSecret(value) {
  return Boolean(value && String(value).trim().length > 0);
}

/**
 * Returns non-secret configuration presence flags. Never returns raw credentials.
 */
export function getSafeConfigFlags() {
  return {
    mongodbConfigured: hasSecret(env.mongodbUri),
    geminiConfigured: hasSecret(env.geminiApiKey),
    geminiModel: env.geminiModel,
    newsApiConfigured: hasSecret(env.newsApiKey),
    gdeltEnabled: env.gdeltEnabled,
    gmailConfigured:
      hasSecret(env.brevoApiKey) ||
      hasSecret(env.resendApiKey) ||
      (hasSecret(env.gmailUser) && hasSecret(env.gmailAppPassword)),
    emailProvider: hasSecret(env.brevoApiKey)
      ? 'brevo_api'
      : hasSecret(env.resendApiKey)
      ? 'resend_api'
      : 'gmail_smtp',
    notificationRecipientConfigured: hasSecret(env.notificationEmail),
    schedulerEnabled: env.schedulerEnabled,
    scanIntervalMinutes: env.scanIntervalMinutes,
    hiringScanEnabled: env.hiringScanEnabled,
    hiringScanIntervalMinutes: env.hiringScanIntervalMinutes,
    minJobMatchScore: env.minJobMatchScore,
    demoModeAllowed: env.demoModeAllowed,
    authEnabled: hasSecret(env.adminPassword) || hasSecret(env.apiAccessToken),
    sessionLoginEnabled: hasSecret(env.adminPassword),
    apiTokenEnabled: hasSecret(env.apiAccessToken),
    gmailOauthConfigured: hasSecret(env.googleClientId) && hasSecret(env.googleClientSecret),
    gmailReplySyncEnabled: env.gmailEnableReplySync,
  };
}
