import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    ok: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  logger.error('API request error', {
    method: req.method,
    path: req.originalUrl,
    status,
    error: err.message,
  });

  res.status(status).json({
    ok: false,
    error: status >= 500 ? 'Internal server error' : err.message,
  });
}
