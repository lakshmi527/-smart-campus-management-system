import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getSafeDatabaseErrorMessage } from '../src/config/database.js';

const app = createApp();

describe('Health & Fallback API', () => {
  it('GET /api/health returns 200 with healthy API status and configurable defaults', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('smart-campus-utility-hub-api');
    expect(res.body.data.database.expectedDatabase).toBe('smart_campus_db');
    expect(['connected', 'not_configured', 'unavailable']).toContain(res.body.data.database.status);
    expect(res.body.data.academicDefaults.department).toBe('CSBS');
    expect(res.body.data.academicDefaults.periodsPerDay).toBe(8);
    expect(res.body.data.academicDefaults.periodDurationMinutes).toBe(50);
    expect(res.body.data.academicDefaults.electivePreferenceLimit).toBe(3);
  });

  it('GET /api/health/database returns safe status metadata without leaking secrets', async () => {
    const res = await request(app).get('/api/health/database');

    expect([200, 503]).toContain(res.status);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.database).toBe('smart_campus_db');
    expect(['connected', 'not_configured', 'unavailable']).toContain(res.body.data.status);

    const rawText = JSON.stringify(res.body).toLowerCase();
    expect(rawText).not.toContain('password');
    expect(rawText).not.toContain('postgres://');
  });

  it('maps PostgreSQL error codes to safe beginner-friendly messages', () => {
    expect(getSafeDatabaseErrorMessage({ code: '28P01' })).toContain('authentication failed');
    expect(getSafeDatabaseErrorMessage({ code: '3D000' })).toContain('does not exist');
    expect(getSafeDatabaseErrorMessage({ code: 'ECONNREFUSED' })).toContain('PostgreSQL');
    expect(getSafeDatabaseErrorMessage({ code: '42501' })).toContain('permissions');
  });

  it('GET /api/does-not-exist returns 404 with consistent error shape', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('/api/does-not-exist');
  });

  it('GET / returns friendly API pointer message', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.healthEndpoint).toBe('/api/health');
  });
});
