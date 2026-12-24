const SECRET_KEY_PATTERN = /(api[_-]?key|password|secret|token|authorization|mongodb_uri|gmail_app_password)/i;

function redactValue(value) {
  if (typeof value === 'string') {
    return value
      .replace(/(mongodb(\+srv)?:\/\/[^:]+:)[^@]+(@)/gi, '$1***$3')
      .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '***REDACTED***')
      .replace(/(key=)[^&\s]+/gi, '$1***REDACTED***');
  }
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      clean[k] = SECRET_KEY_PATTERN.test(k) ? '***REDACTED***' : redactValue(v);
    }
    return clean;
  }
  return value;
}

function log(level, message, meta) {
  const timestamp = new Date().toISOString();
  const payload = {
    ts: timestamp,
    level,
    app: 'FundFlow',
    msg: redactValue(message),
  };
  if (meta !== undefined) {
    payload.meta = redactValue(meta);
  }
  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (msg, meta) => log('info', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  error: (msg, meta) => log('error', msg, meta),
  debug: (msg, meta) => {
    if (process.env.LOG_LEVEL === 'debug') log('debug', msg, meta);
  },
};
