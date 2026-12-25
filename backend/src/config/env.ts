import dotenv from 'dotenv';
import { z } from 'zod';

// Load variables from backend/.env if present.
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // PostgreSQL settings (use dedicated non-superuser app user `smart_campus_app` locally).
  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_NAME: z.string().min(1).default('smart_campus_db'),
  DB_USER: z.string().optional(),
  DB_PASSWORD: z.string().optional(),
  DB_SSL: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),

  // Optional separate test database name for automated tests that mutate data.
  TEST_DB_NAME: z.string().min(1).default('smart_campus_test'),

  // Authentication settings (NEVER hardcoded; required at runtime for auth routes).
  JWT_SECRET: z.string().min(32).optional(),
  JWT_EXPIRES_IN: z.string().min(1).default('1d'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === 'true')),

  // Optional development-only seed password override (never used in production).
  SEED_DEFAULT_PASSWORD: z.string().min(8).optional(),

  // Temporary configurable academic defaults (Admin manages these in campus_settings table).
  DEFAULT_DEPARTMENT: z.string().default('CSBS'),
  DEFAULT_WORKING_DAYS: z.string().default('Monday-Saturday'),
  DEFAULT_PERIODS_PER_DAY: z.coerce.number().int().min(1).max(12).default(8),
  DEFAULT_PERIOD_DURATION_MINUTES: z.coerce.number().int().min(30).max(120).default(50),
  DEFAULT_ELECTIVE_PREFERENCE_LIMIT: z.coerce.number().int().min(1).max(10).default(3),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
