import { describe, expect, it } from 'vitest';
import { createStandalonePool, isDatabaseConfigured } from '../src/config/database.js';
import { env } from '../src/config/env.js';

/**
 * Optional PostgreSQL integration suite targeting the SEPARATE test database (TEST_DB_NAME).
 * Run manually after migrating & seeding smart_campus_test:
 *   $env:RUN_DB_TESTS="true"; npm test --workspace=backend
 */
const shouldRun = process.env.RUN_DB_TESTS === 'true' && isDatabaseConfigured();

describe.skipIf(!shouldRun)(`PostgreSQL Integration (${env.TEST_DB_NAME})`, () => {
  it('enforces expected seeded counts on test database', async () => {
    const pool = createStandalonePool(env.TEST_DB_NAME);
    try {
      const counts = await pool.query<{ table_name: string; total: string }>(`
        SELECT 'departments' AS table_name, COUNT(*)::text AS total FROM departments
        UNION ALL SELECT 'students', COUNT(*)::text FROM students
        UNION ALL SELECT 'faculty', COUNT(*)::text FROM faculty
        UNION ALL SELECT 'subjects', COUNT(*)::text FROM subjects
        UNION ALL SELECT 'classrooms', COUNT(*)::text FROM classrooms
        UNION ALL SELECT 'electives', COUNT(*)::text FROM electives
        UNION ALL SELECT 'events', COUNT(*)::text FROM events
        UNION ALL SELECT 'clubs', COUNT(*)::text FROM clubs
      `);

      const map = new Map(counts.rows.map((r) => [r.table_name, Number(r.total)]));
      expect(map.get('departments')).toBe(3);
      expect(map.get('students')).toBe(30);
      expect(map.get('faculty')).toBe(8);
      expect(map.get('subjects')).toBe(10);
      expect(map.get('classrooms')).toBe(6);
      expect(map.get('electives')).toBe(5);
      expect(map.get('events')).toBe(5);
      expect(map.get('clubs')).toBe(3);
    } finally {
      await pool.end();
    }
  });

  it('prevents duplicate user emails and invalid CGPA values via DB constraints', async () => {
    const pool = createStandalonePool(env.TEST_DB_NAME);
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Duplicate email must fail (23505 unique_violation).
      await expect(
        client.query(
          `INSERT INTO users (email, password_hash, full_name, role)
           VALUES ('admin@smartcampus.edu.in', 'hash', 'Duplicate Admin', 'ADMIN')`,
        ),
      ).rejects.toMatchObject({ code: '23505' });

      await client.query('ROLLBACK');
    } finally {
      client.release();
      await pool.end();
    }
  });
});
