import {
  createStandalonePool,
  getSafeDatabaseErrorMessage,
  isDatabaseConfigured,
} from '../config/database.js';
import { env } from '../config/env.js';

/**
 * Read-only database verification script.
 * Prints table record counts and validates key foreign key integrity.
 */
async function verifyDatabase(): Promise<void> {
  if (!isDatabaseConfigured()) {
    console.error('Database credentials are missing in backend/.env.');
    process.exit(1);
  }

  const dbArg = process.argv.find((arg) => arg.startsWith('--db='));
  const targetDb = dbArg ? dbArg.slice('--db='.length).trim() : env.DB_NAME;

  const pool = createStandalonePool(targetDb);

  try {
    const info = await pool.query<{ db: string; pg_version: string }>(
      `SELECT current_database() AS db, current_setting('server_version') AS pg_version`,
    );
    console.log(`Connected to "${info.rows[0].db}" (PostgreSQL ${info.rows[0].pg_version})`);

    const expectedCounts: Array<{ table: string; expected: number }> = [
      { table: 'departments', expected: 3 },
      { table: 'students', expected: 30 },
      { table: 'faculty', expected: 8 },
      { table: 'subjects', expected: 10 },
      { table: 'classrooms', expected: 6 },
      { table: 'electives', expected: 5 },
      { table: 'events', expected: 5 },
      { table: 'clubs', expected: 3 },
      { table: 'time_slots', expected: 60 },
      { table: 'campus_settings', expected: 6 },
    ];

    console.log('\nRow Count Verification:');
    for (const item of expectedCounts) {
      const res = await pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM ${item.table}`,
      );
      const count = Number(res.rows[0].count);
      const status = count === item.expected ? 'OK' : `CHECK (expected ${item.expected})`;
      console.log(`  ${item.table.padEnd(20)} : ${String(count).padStart(4)}  [${status}]`);
    }

    const adminCount = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users WHERE role = 'ADMIN'`,
    );
    console.log(
      `  ${'admin_users'.padEnd(20)} : ${adminCount.rows[0].count.padStart(4)}  [${Number(adminCount.rows[0].count) >= 1 ? 'OK' : 'CHECK'}]`,
    );

    const orphanStudents = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM students s
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN departments d ON d.id = s.department_id
       WHERE u.id IS NULL OR d.id IS NULL`,
    );
    console.log(`\nForeign key orphan check (students): ${orphanStudents.rows[0].count} issues`);
  } finally {
    await pool.end();
  }
}

verifyDatabase().catch((error) => {
  console.error('Verification failed:', getSafeDatabaseErrorMessage(error));
  process.exit(1);
});
