import type { UserRole } from './auth.js';

export interface RequestAuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  tokenVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: RequestAuthUser;
    }
  }
}
