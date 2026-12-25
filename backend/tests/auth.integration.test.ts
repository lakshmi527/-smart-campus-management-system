import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  closeDatabasePool,
  createStandalonePool,
  isDatabaseConfigured,
} from '../src/config/database.js';
import { env } from '../src/config/env.js';

/**
 * Full Auth & RBAC integration test suite targeting the SEPARATE test database (`smart_campus_test`).
 * Never modifies `smart_campus_db`.
 *
 * Run locally after migrating `002_auth_security.sql` on `smart_campus_test`:
 *   npm run db:migrate --workspace=backend -- --db=smart_campus_test
 *   $env:RUN_DB_TESTS="true"; npm test --workspace=backend; Remove-Item Env:RUN_DB_TESTS
 */
const shouldRun = process.env.RUN_DB_TESTS === 'true' && isDatabaseConfigured();

function extractCookieValue(cookies: string[] | string | undefined, name: string): string {
  const list = Array.isArray(cookies) ? cookies : cookies ? [cookies] : [];
  const row = list.find((c) => c.startsWith(`${name}=`));
  if (!row) return '';
  return row.split(';')[0].slice(name.length + 1);
}

describe.skipIf(!shouldRun)(`Auth & RBAC Integration (${env.TEST_DB_NAME})`, () => {
  const originalDbName = process.env.DB_NAME;
  const originalJwtSecret = process.env.JWT_SECRET;
  const devPassword = env.SEED_DEFAULT_PASSWORD ?? 'Campus@Dev2026';
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    process.env.DB_NAME = env.TEST_DB_NAME;
    process.env.JWT_SECRET = 'vitest-integration-secret-key-minimum-32-characters-ok';
    env.DB_NAME = env.TEST_DB_NAME;
    app = createApp();
  });

  afterAll(async () => {
    await closeDatabasePool();
    if (originalDbName) {
      process.env.DB_NAME = originalDbName;
      env.DB_NAME = originalDbName;
    }
    if (originalJwtSecret) {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it('logs in student, faculty, and admin with HTTP-only cookies and enforces RBAC', async () => {
    // 1. Student login
    const studentLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'aarav.sharma@smartcampus.edu.in', password: devPassword });
    expect(studentLogin.status).toBe(200);
    expect(studentLogin.body.data.user.role).toBe('STUDENT');
    expect(JSON.stringify(studentLogin.body)).not.toContain('password_hash');

    const studentCookies = studentLogin.headers['set-cookie'];
    const studentCsrf = extractCookieValue(studentCookies, 'scuh_csrf');
    expect(String(studentCookies)).toContain('HttpOnly');

    // Student can access own portal, blocked from faculty & admin
    expect(
      (await request(app).get('/api/student/profile').set('Cookie', studentCookies)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/faculty/profile').set('Cookie', studentCookies)).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/admin/overview').set('Cookie', studentCookies)).status,
    ).toBe(403);

    // Logout with CSRF clears session
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', studentCookies)
      .set('X-CSRF-Token', studentCsrf);
    expect(logoutRes.status).toBe(200);

    // 2. Faculty login & RBAC
    const facultyLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'aravind.nair@smartcampus.edu.in', password: devPassword });
    expect(facultyLogin.status).toBe(200);
    expect(facultyLogin.body.data.user.role).toBe('FACULTY');
    const facultyCookies = facultyLogin.headers['set-cookie'];
    expect(
      (await request(app).get('/api/faculty/profile').set('Cookie', facultyCookies)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/admin/overview').set('Cookie', facultyCookies)).status,
    ).toBe(403);

    // 3. Admin login & RBAC
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@smartcampus.edu.in', password: devPassword });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.data.user.role).toBe('ADMIN');
    const adminCookies = adminLogin.headers['set-cookie'];
    expect((await request(app).get('/api/admin/overview').set('Cookie', adminCookies)).status).toBe(
      200,
    );
  });

  it('rejects wrong password with 401 and prevents duplicate student registration', async () => {
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'aarav.sharma@smartcampus.edu.in', password: 'WrongPassword!1' });
    expect(wrong.status).toBe(401);

    const opts = await request(app).get('/api/auth/options');
    expect(opts.status).toBe(200);
    const dept = opts.body.data.departments.find((d: { code: string }) => d.code === 'CSBS');
    const sec = opts.body.data.sections.find(
      (s: { departmentId: string }) => s.departmentId === dept.id,
    );

    // Duplicate email
    const dupEmail = await request(app).post('/api/auth/register').send({
      fullName: 'Duplicate Test',
      registerNumber: '24CSBS888',
      email: 'aarav.sharma@smartcampus.edu.in',
      departmentId: dept.id,
      semesterId: sec.semesterId,
      sectionId: sec.id,
      yearOfStudy: 3,
      password: 'Strong@Password1',
      confirmPassword: 'Strong@Password1',
    });
    expect(dupEmail.status).toBe(409);

    // Duplicate register number
    const dupReg = await request(app).post('/api/auth/register').send({
      fullName: 'Duplicate Reg',
      registerNumber: '24CSBS001',
      email: 'unique.dup.reg@smartcampus.edu.in',
      departmentId: dept.id,
      semesterId: sec.semesterId,
      sectionId: sec.id,
      yearOfStudy: 3,
      password: 'Strong@Password1',
      confirmPassword: 'Strong@Password1',
    });
    expect(dupReg.status).toBe(409);
  });

  it('creates pending student registration, blocks login until approved, and cleans up', async () => {
    const pool = createStandalonePool(env.TEST_DB_NAME);
    const email = 'vitest.pending.student@smartcampus.edu.in';
    const regNo = '24CSBS777';

    try {
      const opts = await request(app).get('/api/auth/options');
      const dept = opts.body.data.departments.find((d: { code: string }) => d.code === 'CSBS');
      const sec = opts.body.data.sections.find(
        (s: { departmentId: string }) => s.departmentId === dept.id,
      );

      const regRes = await request(app).post('/api/auth/register').send({
        fullName: 'Vitest Pending Student',
        registerNumber: regNo,
        email,
        departmentId: dept.id,
        semesterId: sec.semesterId,
        sectionId: sec.id,
        yearOfStudy: 3,
        password: 'Strong@Password1',
        confirmPassword: 'Strong@Password1',
      });
      expect(regRes.status).toBe(201);
      expect(regRes.body.data.accountStatus).toBe('PENDING');

      // Pending user cannot sign in yet
      const loginPending = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'Strong@Password1' });
      expect(loginPending.status).toBe(403);

      // Verify password stored securely with bcrypt (not plaintext)
      const userRow = await pool.query<{ password_hash: string }>(
        `SELECT password_hash FROM users WHERE email = $1`,
        [email],
      );
      expect(userRow.rows[0].password_hash).not.toBe('Strong@Password1');
      expect(await bcrypt.compare('Strong@Password1', userRow.rows[0].password_hash)).toBe(true);
    } finally {
      await pool.query(`DELETE FROM users WHERE email = $1`, [email]);
      await pool.end();
    }
  });
});
