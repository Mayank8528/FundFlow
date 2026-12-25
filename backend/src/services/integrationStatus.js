import { env, hasSecret } from '../config/env.js';
import { getDbStatus } from '../config/db.js';

const runtimeStatus = {
  gemini: {
    status: hasSecret(env.geminiApiKey) ? 'Configured' : 'Not Configured',
    lastTestedAt: null,
    lastError: hasSecret(env.geminiApiKey) ? null : 'GEMINI_API_KEY not set — using heuristic fallback',
  },
  gmail: {
    status:
      hasSecret(env.brevoApiKey) ||
      hasSecret(env.resendApiKey) ||
      (hasSecret(env.gmailUser) && hasSecret(env.gmailAppPassword))
        ? 'Configured'
        : 'Not Configured',
    lastTestedAt: null,
    lastError:
      hasSecret(env.brevoApiKey) ||
      hasSecret(env.resendApiKey) ||
      (hasSecret(env.gmailUser) && hasSecret(env.gmailAppPassword))
        ? null
        : 'Set BREVO_API_KEY (recommended for Render Free) or GMAIL_USER / GMAIL_APP_PASSWORD',
    lastSuccessfulDelivery: null,
  },
  newsApi: {
    status: hasSecret(env.newsApiKey) ? 'Configured' : 'Not Configured',
    lastTestedAt: null,
    lastError: hasSecret(env.newsApiKey) ? null : 'NEWS_API_KEY not set (optional)',
  },
  gdelt: {
    status: env.gdeltEnabled ? 'Configured' : 'Not Configured',
    lastTestedAt: null,
    lastError: env.gdeltEnabled ? null : 'GDELT_ENABLED=false',
  },
};

export function markIntegrationStatus(key, status, error = null) {
  if (!runtimeStatus[key]) return;
  runtimeStatus[key].status = status;
  runtimeStatus[key].lastTestedAt = new Date().toISOString();
  runtimeStatus[key].lastError = error ? String(error).slice(0, 300) : null;
  if (key === 'gmail' && status === 'Tested') {
    runtimeStatus[key].lastSuccessfulDelivery = new Date().toISOString();
  }
}

export function getIntegrationsOverview() {
  const db = getDbStatus();
  return {
    mongodb: {
      name: 'MongoDB Atlas / Local',
      status: db.status,
      configured: hasSecret(env.mongodbUri),
      connected: db.connected,
      databaseName: db.databaseName,
      lastConnectedAt: db.lastConnectedAt,
      lastError: db.lastError,
      envVars: ['MONGODB_URI'],
      helpUrl: 'https://www.mongodb.com/atlas',
    },
    gemini: {
      name: 'Google Gemini API',
      status: runtimeStatus.gemini.status,
      configured: hasSecret(env.geminiApiKey),
      model: env.geminiModel,
      lastTestedAt: runtimeStatus.gemini.lastTestedAt,
      lastError: runtimeStatus.gemini.lastError,
      envVars: ['GEMINI_API_KEY', 'GEMINI_MODEL'],
      helpUrl: 'https://aistudio.google.com/app/apikey',
    },
    gmail: {
      name: hasSecret(env.brevoApiKey)
        ? 'Email Alerts (Brevo HTTPS API)'
        : hasSecret(env.resendApiKey)
        ? 'Email Alerts (Resend HTTPS API)'
        : 'Gmail SMTP Notifications',
      status: runtimeStatus.gmail.status,
      configured:
        hasSecret(env.brevoApiKey) ||
        hasSecret(env.resendApiKey) ||
        (hasSecret(env.gmailUser) && hasSecret(env.gmailAppPassword)),
      recipientConfigured: hasSecret(env.notificationEmail),
      lastTestedAt: runtimeStatus.gmail.lastTestedAt,
      lastSuccessfulDelivery: runtimeStatus.gmail.lastSuccessfulDelivery,
      lastError: runtimeStatus.gmail.lastError,
      envVars: ['BREVO_API_KEY', 'EMAIL_FROM', 'NOTIFICATION_EMAIL', 'GMAIL_USER', 'GMAIL_APP_PASSWORD'],
      helpUrl: 'https://www.brevo.com/',
    },
    newsApi: {
      name: 'NewsAPI.org (Optional)',
      status: runtimeStatus.newsApi.status,
      configured: hasSecret(env.newsApiKey),
      lastTestedAt: runtimeStatus.newsApi.lastTestedAt,
      lastError: runtimeStatus.newsApi.lastError,
      envVars: ['NEWS_API_KEY'],
      helpUrl: 'https://newsapi.org/',
    },
    gdelt: {
      name: 'GDELT DOC 2.0 API (Public)',
      status: runtimeStatus.gdelt.status,
      configured: env.gdeltEnabled,
      lastTestedAt: runtimeStatus.gdelt.lastTestedAt,
      lastError: runtimeStatus.gdelt.lastError,
      envVars: ['GDELT_ENABLED'],
      helpUrl: 'https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/',
    },
  };
}
