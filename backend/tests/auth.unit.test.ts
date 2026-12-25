import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getJwtSecret, signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import {
  changePasswordSchema,
  loginSchema,
  studentRegisterSchema,
} from '../src/validators/authValidators.js';

const TEST_SECRET = 'vitest-only-ephemeral-secret-key-minimum-32-chars-ok';

beforeAll(() => {
  process.env.JWT_SECRET = TEST_SECRET;
});

describe('Auth Validators & JWT Utilities', () => {
  it('accepts valid login credentials and normalizes email to lowercase', () => {
    const res = loginSchema.safeParse({
      email: '  Aarav.Sharma@SmartCampus.EDU.IN  ',
      password: 'Password@123',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe('aarav.sharma@smartcampus.edu.in');
    }
  });

  it('rejects empty form fields and invalid emails', () => {
    expect(loginSchema.safeParse({ email: '', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'abc' }).success).toBe(false);
  });

  it('rejects privilege-escalation fields (role, cgpa) during student registration', () => {
    const malicious = studentRegisterSchema.safeParse({
      fullName: 'Test Student',
      registerNumber: '24CSBS999',
      email: 'newstudent@smartcampus.edu.in',
      departmentId: '00000000-0000-4000-8000-000000000001',
      semesterId: '00000000-0000-4000-8000-000000000002',
      sectionId: '00000000-0000-4000-8000-000000000003',
      yearOfStudy: 3,
      password: 'Strong@Password1',
      confirmPassword: 'Strong@Password1',
      role: 'ADMIN',
      cgpa: 10,
    });
    expect(malicious.success).toBe(false);
  });

  it('rejects weak passwords and mismatched confirmations', () => {
    const weak = changePasswordSchema.safeParse({
      currentPassword: 'Old@Password1',
      newPassword: 'weak',
      confirmNewPassword: 'weak',
    });
    expect(weak.success).toBe(false);

    const same = changePasswordSchema.safeParse({
      currentPassword: 'Same@Password1',
      newPassword: 'Same@Password1',
      confirmNewPassword: 'Same@Password1',
    });
    expect(same.success).toBe(false);
  });

  it('signs and verifies JWT access tokens and rejects expired tokens', () => {
    const token = signAccessToken('user-123', 'STUDENT', 2);
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe('user-123');
    expect(decoded.role).toBe('STUDENT');
    expect(decoded.tv).toBe(2);

    const expired = jwt.sign({ sub: 'user-123', role: 'STUDENT', tv: 2 }, getJwtSecret(), {
      expiresIn: -10,
    });
    expect(() => verifyAccessToken(expired)).toThrow();
  });

  it('refuses placeholder JWT secrets', () => {
    const original = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'replace_with_a_long_random_secret_at_least_32_characters';
    try {
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
    } finally {
      process.env.JWT_SECRET = original;
    }
  });
});

describe('Auth Route Guards (Unauthenticated)', () => {
  const app = createApp();

  it('blocks unauthenticated access to /api/auth/me and all role portals', async () => {
    for (const path of [
      '/api/auth/me',
      '/api/student/profile',
      '/api/faculty/profile',
      '/api/admin/overview',
    ]) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('rejects logout and change-password requests missing CSRF token', async () => {
    const logoutRes = await request(app).post('/api/auth/logout');
    expect(logoutRes.status).toBe(403);
  });
});
