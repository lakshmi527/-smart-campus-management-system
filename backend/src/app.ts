import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import apiRouter from './routes/index.js';

/**
 * Creates and configures the Express application without starting the HTTP server.
 * Keeping `createApp()` separate from `server.ts` lets automated tests run via Supertest
 * without binding a real network port.
 */
export function createApp() {
  const app = express();

  // Security headers (XSS/clickjacking/MIME-sniffing protections).
  app.use(helmet());

  // Allow requests from our configured frontend origin with cookies enabled.
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    }),
  );

  // Basic API rate limiting to protect against accidental floods and brute force.
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: env.NODE_ENV === 'test' ? 1000 : 200,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Too many requests. Please wait a few minutes and try again.',
      },
    }),
  );

  // Parse JSON payloads and cookies.
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Root info endpoint (friendly check when someone opens http://localhost:5000).
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: 'Smart Campus Utility Hub Backend API',
      data: {
        healthEndpoint: '/api/health',
      },
    });
  });

  // All REST API routes live under /api.
  app.use('/api', apiRouter);

  // Fallback 404 and centralized error handling.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
