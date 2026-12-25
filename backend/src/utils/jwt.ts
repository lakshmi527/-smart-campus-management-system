import jwt, { type SignOptions } from 'jsonwebtoken';
import { AppError } from '../middleware/errorHandler.js';
import type { AuthJwtPayload, UserRole } from '../types/auth.js';

/**
 * Reads and validates JWT_SECRET from environment variables at call time.
 * Never falls back to a hardcoded or predictable secret.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 32 || secret.startsWith('replace_with_')) {
    throw new AppError(
      503,
      'Authentication is not configured yet. Set a strong JWT_SECRET (32+ chars) in backend/.env.',
    );
  }
  return secret;
}

export function getJwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN?.trim() || '1d';
}

export function signAccessToken(userId: string, role: UserRole, tokenVersion: number): string {
  const secret = getJwtSecret();
  const payload: AuthJwtPayload = {
    sub: userId,
    role,
    tv: tokenVersion,
  };
  const options: SignOptions = {
    expiresIn: getJwtExpiresIn() as SignOptions['expiresIn'],
    algorithm: 'HS256',
  };
  return jwt.sign(payload, secret, options);
}

export function verifyAccessToken(token: string): AuthJwtPayload {
  const secret = getJwtSecret();
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.role !== 'string' ||
    typeof decoded.tv !== 'number'
  ) {
    throw new AppError(401, 'Invalid authentication session. Please sign in again.');
  }

  return decoded as AuthJwtPayload;
}
