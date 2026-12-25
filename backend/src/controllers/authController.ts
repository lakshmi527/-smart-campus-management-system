import type { Request, Response } from 'express';
import {
  changeUserPassword,
  fetchRegistrationOptions,
  getCurrentUserProfile,
  loginUser,
  registerStudent,
} from '../services/authService.js';
import { logAuditEvent } from '../repositories/authRepository.js';
import type { ApiSuccessResponse } from '../types/api.js';
import type { AuthenticatedUser, RegistrationOptions } from '../types/auth.js';
import { clearAuthCookies, setAuthCookies } from '../utils/cookies.js';
import type {
  ChangePasswordInput,
  LoginInput,
  StudentRegisterInput,
} from '../validators/authValidators.js';

/**
 * GET /api/auth/options
 * Returns public academic options (departments, semesters, sections) for student registration.
 */
export async function getAuthOptions(_req: Request, res: Response): Promise<void> {
  const options = await fetchRegistrationOptions();
  const body: ApiSuccessResponse<RegistrationOptions> = {
    success: true,
    message: 'Academic registration options loaded.',
    data: options,
  };
  res.status(200).json(body);
}

/**
 * POST /api/auth/register
 * Public student-only registration (created with PENDING status; CGPA=0, role=STUDENT).
 */
export async function handleRegister(req: Request, res: Response): Promise<void> {
  const input = req.body as StudentRegisterInput;
  const result = await registerStudent(input);
  res.status(201).json({
    success: true,
    message: result.message,
    data: {
      userId: result.userId,
      email: result.email,
      registerNumber: result.registerNumber,
      accountStatus: result.accountStatus,
    },
  });
}

/**
 * POST /api/auth/login
 * Authenticates credentials against PostgreSQL, sets HTTP-only JWT cookie + CSRF cookie.
 */
export async function handleLogin(req: Request, res: Response): Promise<void> {
  const input = req.body as LoginInput;
  const { user, accessToken } = await loginUser(input);

  setAuthCookies(res, accessToken);

  const body: ApiSuccessResponse<{ user: AuthenticatedUser }> = {
    success: true,
    message: `Welcome back, ${user.fullName}!`,
    data: { user },
  };
  res.status(200).json(body);
}

/**
 * POST /api/auth/logout
 * Clears authentication and CSRF cookies cleanly.
 */
export async function handleLogout(req: Request, res: Response): Promise<void> {
  if (req.authUser) {
    await logAuditEvent({
      actorUserId: req.authUser.id,
      action: 'USER_LOGOUT',
      entityType: 'USER',
      entityId: req.authUser.id,
    });
  }
  clearAuthCookies(res);
  res.status(200).json({
    success: true,
    message: 'You have been signed out securely.',
    data: null,
  });
}

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's safe profile.
 */
export async function handleMe(req: Request, res: Response): Promise<void> {
  const user = await getCurrentUserProfile(req.authUser!.id);
  const body: ApiSuccessResponse<{ user: AuthenticatedUser }> = {
    success: true,
    message: 'Authenticated session verified.',
    data: { user },
  };
  res.status(200).json(body);
}

/**
 * POST /api/auth/change-password
 * Updates password hash, bumps token_version (invalidating all existing sessions),
 * and clears cookies so the user signs in fresh with their new password.
 */
export async function handleChangePassword(req: Request, res: Response): Promise<void> {
  const input = req.body as ChangePasswordInput;
  await changeUserPassword(req.authUser!.id, input);
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: 'Password updated successfully. Please sign in again with your new password.',
    data: null,
  });
}
