import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

if (env.trustProxy) {
  app.set('trust proxy', 1);
}

app.use(helmet());

const allowedOrigins = env.frontendUrl
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || !env.isProduction) {
        return callback(null, true);
      }
      const corsErr = new Error('CORS origin not allowed');
      corsErr.statusCode = 403;
      return callback(corsErr);
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'x-fundflow-token'],
  })
);

app.use(express.json({ limit: '1mb' }));
app.use('/api', apiRateLimiter, apiRoutes);

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    name: 'FundFlow — Startup Funding Radar',
    version: '3.0.0',
    docs: '/api/ping',
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
