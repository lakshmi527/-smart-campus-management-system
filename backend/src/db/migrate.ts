import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createStandalonePool,
  getSafeDatabaseErrorMessage,
  isDatabaseConfigured,
} from '../config/database.js';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');

async function runMigrations(): Promise<void> {
  if (!isDatabaseConfigured()) {
    console.error(
      'Database credentials are missing. Copy backend/.env.example to backend/.env and configure DB_USER and DB_PASSWORD first.',
    );
    process.exit(1);
  }

  // Optional CLI flag `--db=<name>` allows migrating the separate test database safely.
  const dbArg = process.argv.find((arg) => arg.startsWith('--db='));
  const targetDb = dbArg ? dbArg.slice('--db='.length).trim() : env.DB_NAME;

  const pool = createStandalonePool(targetDb);
  const client = await pool.connect();

  try {
    console.log(`Connecting to database "${targetDb}" at ${env.DB_HOST}:${env.DB_PORT}...`);

    // Create migration tracking table without touching any existing application tables.
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRes = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename ASC',
    );
    const appliedSet = new Set(appliedRes.rows.map((row) => row.filename));

    const entries = await readdir(MIGRATIONS_DIR);
    const sqlFiles = entries.filter((file) => file.endsWith('.sql')).sort();

    if (sqlFiles.length === 0) {
      console.log('No SQL migration files found.');
      return;
    }

    let appliedCount = 0;

    for (const file of sqlFiles) {
      if (appliedSet.has(file)) {
        console.log(`  [SKIP] Already applied: ${file}`);
        continue;
      }

      const fullPath = path.join(MIGRATIONS_DIR, file);
      const sql = await readFile(fullPath, 'utf8');

      console.log(`  [RUN]  Applying migration: ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        appliedCount += 1;
        console.log(`  [DONE] Applied: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    console.log(
      appliedCount === 0
        ? `Database "${targetDb}" is already up to date.`
        : `Successfully applied ${appliedCount} migration(s) to "${targetDb}".`,
    );
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations().catch((error) => {
  console.error('Migration failed:', getSafeDatabaseErrorMessage(error));
  if (error instanceof Error && error.message && !('code' in error)) {
    console.error('Detail:', error.message);
  }
  process.exit(1);
});
