import { Pool, type PoolConfig, type QueryResult, type QueryResultRow } from 'pg';
import { env } from './env.js';

let pool: Pool | null = null;

/**
 * Returns true when local database credentials are provided via environment variables.
 * Never logs or returns secret values.
 */
export function isDatabaseConfigured(): boolean {
  return Boolean(
    env.DB_USER && env.DB_USER.trim() && env.DB_PASSWORD && env.DB_PASSWORD.length > 0,
  );
}

function buildPoolConfig(overrideDatabase?: string): PoolConfig {
  return {
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: overrideDatabase ?? env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl: env.DB_SSL ? { rejectUnauthorized: true } : false,
  };
}

/**
 * Lazily creates and returns the shared PostgreSQL connection pool.
 */
export function getPool(): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'Database credentials are not configured. Copy backend/.env.example to backend/.env and set DB_USER and DB_PASSWORD.',
    );
  }

  if (!pool) {
    pool = new Pool(buildPoolConfig());

    // Log idle client errors without printing sensitive credentials or connection strings.
    pool.on('error', (err) => {
      console.error('[Database Pool Error]', err.message);
    });
  }

  return pool;
}

/**
 * Creates a standalone pool (used by migration/seed scripts or test DB targeting).
 */
export function createStandalonePool(databaseName?: string): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'Database credentials are not configured. Copy backend/.env.example to backend/.env and set DB_USER and DB_PASSWORD.',
    );
  }

  return new Pool(buildPoolConfig(databaseName));
}

/**
 * Runs a parameterized SQL query using the shared pool.
 * Always pass user values in `params` ($1, $2, ...) to prevent SQL injection.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Maps raw PostgreSQL error codes into safe, beginner-friendly messages
 * without exposing passwords, connection strings, or internal stack traces.
 */
export function getSafeDatabaseErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case '28P01':
      return 'Database authentication failed. Verify your local database user credentials.';
    case '3D000':
      return `Database "${env.DB_NAME}" does not exist yet. Create it before running migrations.`;
    case 'ECONNREFUSED':
      return `Could not reach PostgreSQL at ${env.DB_HOST}:${env.DB_PORT}. Ensure the PostgreSQL service is running.`;
    case '42501':
      return 'Database user lacks required permissions. Grant schema privileges to the app user.';
    case 'ENOTFOUND':
      return 'Database host could not be resolved. Check DB_HOST in backend/.env.';
    default:
      return 'Unable to connect to the database. Verify your local PostgreSQL setup and backend/.env.';
  }
}

/**
 * Closes the shared PostgreSQL pool cleanly during server shutdown.
 */
export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    const activePool = pool;
    pool = null;
    await activePool.end();
  }
}
