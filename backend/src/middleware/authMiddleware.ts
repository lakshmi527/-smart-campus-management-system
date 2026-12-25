import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler.js';
import { findUserById } from '../repositories/authRepository.js';
import type { UserRole } from '../types/auth.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  clearAuthCookies,
  timingSafeTokenEqual,
} from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Verifies the HTTP-only JWT cookie, checks expiry, confirms user is still active/approved,
 * and ensures `token_version` matches (invalidates sessions immediately after password change).
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[ACCESS_COOKIE_NAME];

  if (!token || typeof token !== 'string') {
    next(new AppError(401, 'Authentication required. Please sign in to continue.'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    const user = await findUserById(payload.sub);

    if (
      !user ||
      !user.is_active ||
      user.account_status !== 'APPROVED' ||
      user.token_version !== payload.tv
    ) {
      clearAuthCookies(res);
      next(new AppError(401, 'Your session has expired or was invalidated. Please sign in again.'));
      return;
    }

    req.authUser = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      tokenVersion: user.token_version,
    };

    next();
  } catch (error) {
    clearAuthCookies(res);
    if (error instanceof AppError) {
      next(error);
      return;
    }
    const name =
      typeof error === 'object' && error !== null && 'name' in error
        ? String((error as { name?: unknown }).name)
        : '';
    if (name === 'TokenExpiredError') {
      next(new AppError(401, 'Your session has expired. Please sign in again.'));
      return;
    }
    next(new AppError(401, 'Invalid authentication session. Please sign in again.'));
  }
}

/**
 * Authorizes only the specified database-verified roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError(401, 'Authentication required. Please sign in to continue.'));
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      next(new AppError(403, 'Access denied. You do not have permission to perform this action.'));
      return;
    }

    next();
  };
}

/**
 * Double-submit CSRF protection for state-changing authenticated requests.
 * Compares the readable `scuh_csrf` cookie with the `X-CSRF-Token` header.
 */
export function requireCsrfToken(req: Request, _res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length === 0 ||
    !timingSafeTokenEqual(cookieToken, headerToken)
  ) {
    next(
      new AppError(
        403,
        'Security check failed (invalid CSRF token). Please refresh and try again.',
      ),
    );
    return;
  }

  next();
}
