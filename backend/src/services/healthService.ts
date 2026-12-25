import { getSafeDatabaseErrorMessage, isDatabaseConfigured, query } from '../config/database.js';
import { env } from '../config/env.js';
import type { DatabaseHealthPayload, HealthStatusPayload } from '../types/api.js';

/**
 * Probes PostgreSQL using a lightweight real query.
 * Never returns passwords, connection strings, or raw internal stack traces.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealthPayload> {
  const checkedAt = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    return {
      status: 'not_configured',
      configured: false,
      database: env.DB_NAME,
      host: env.DB_HOST,
      port: env.DB_PORT,
      checkedAt,
      note: 'Database credentials are not configured yet. Complete local setup using docs/DATABASE.md.',
    };
  }

  const startedAt = performance.now();

  try {
    const result = await query<{
      db_name: string;
      pg_version: string;
      table_count: string;
    }>(`
      SELECT
        current_database() AS db_name,
        current_setting('server_version') AS pg_version,
        (
          SELECT COUNT(*)::text
          FROM information_schema.tables
          WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        ) AS table_count
    `);

    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const row = result.rows[0];

    return {
      status: 'connected',
      configured: true,
      database: row?.db_name ?? env.DB_NAME,
      host: env.DB_HOST,
      port: env.DB_PORT,
      latencyMs,
      postgresVersion: row?.pg_version,
      tableCount: Number(row?.table_count ?? 0),
      checkedAt,
      note: 'PostgreSQL connection verified via live query.',
    };
  } catch (error) {
    return {
      status: 'unavailable',
      configured: true,
      database: env.DB_NAME,
      host: env.DB_HOST,
      port: env.DB_PORT,
      checkedAt,
      note: getSafeDatabaseErrorMessage(error),
    };
  }
}

/**
 * Builds the API health payload while reporting lightweight database readiness.
 */
export async function getHealthStatus(): Promise<HealthStatusPayload> {
  const configured = isDatabaseConfigured();
  let dbStatus: HealthStatusPayload['database']['status'] = 'not_configured';

  if (configured) {
    try {
      await query('SELECT 1');
      dbStatus = 'connected';
    } catch {
      dbStatus = 'unavailable';
    }
  }

  return {
    status: 'ok',
    service: 'smart-campus-utility-hub-api',
    version: '0.2.0',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      configured,
      status: dbStatus,
      expectedDatabase: env.DB_NAME,
      host: env.DB_HOST,
      port: env.DB_PORT,
    },
    academicDefaults: {
      department: env.DEFAULT_DEPARTMENT,
      workingDays: env.DEFAULT_WORKING_DAYS,
      periodsPerDay: env.DEFAULT_PERIODS_PER_DAY,
      periodDurationMinutes: env.DEFAULT_PERIOD_DURATION_MINUTES,
      morningBreak: 'Configured by admin (default enabled)',
      lunchBreak: 'Configured by admin (default enabled)',
      electivePreferenceLimit: env.DEFAULT_ELECTIVE_PREFERENCE_LIMIT,
      configurableByAdmin: true,
    },
  };
}
