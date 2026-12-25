import crypto from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { env } from '../config/env.js';

export const ACCESS_COOKIE_NAME = 'scuh_access';
export const CSRF_COOKIE_NAME = 'scuh_csrf';

function shouldUseSecureCookies(): boolean {
  if (env.COOKIE_SECURE !== undefined) return env.COOKIE_SECURE;
  return env.NODE_ENV === 'production';
}

function getBaseCookieOptions(maxAgeMs: number): CookieOptions {
  return {
    sameSite: 'lax',
    secure: shouldUseSecureCookies(),
    path: '/',
    maxAge: maxAgeMs,
  };
}

/**
 * Parses short duration strings like "1d", "12h", "30m" into milliseconds for cookie maxAge.
 */
function parseDurationMs(value: string): number {
  const match = value.trim().match(/^(\d+)([smhd])$/);
  if (!match) return 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case 's':
      return amount * 1000;
    case 'm':
      return amount * 60 * 1000;
    case 'h':
      return amount * 60 * 60 * 1000;
    case 'd':
      return amount * 24 * 60 * 60 * 1000;
    default:
      return 24 * 60 * 60 * 1000;
  }
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function setAuthCookies(res: Response, accessToken: string): string {
  const maxAgeMs = parseDurationMs(process.env.JWT_EXPIRES_IN || env.JWT_EXPIRES_IN);
  const csrfToken = generateCsrfToken();

  // HTTP-only cookie prevents JavaScript/XSS from reading the JWT.
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...getBaseCookieOptions(maxAgeMs),
    httpOnly: true,
  });

  // Double-submit CSRF cookie readable by frontend Axios interceptor.
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...getBaseCookieOptions(maxAgeMs),
    httpOnly: false,
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  const base: CookieOptions = {
    sameSite: 'lax',
    secure: shouldUseSecureCookies(),
    path: '/',
  };
  res.clearCookie(ACCESS_COOKIE_NAME, { ...base, httpOnly: true });
  res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false });
}

export function timingSafeTokenEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
