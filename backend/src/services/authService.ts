import bcrypt from 'bcrypt';
import { AppError } from '../middleware/errorHandler.js';
import {
  createPendingStudentAccount,
  findFacultyProfileByUserId,
  findStudentProfileByUserId,
  findUserByEmail,
  findUserById,
  getRegistrationOptions,
  logAuditEvent,
  updateLastLogin,
  updatePasswordAndBumpTokenVersion,
} from '../repositories/authRepository.js';
import type { AuthenticatedUser, AuthUserRow } from '../types/auth.js';
import { signAccessToken } from '../utils/jwt.js';
import type {
  ChangePasswordInput,
  LoginInput,
  StudentRegisterInput,
} from '../validators/authValidators.js';

const BCRYPT_ROUNDS = 10;

/**
 * Converts a database user row into a safe API payload (never exposes password_hash or token_version).
 */
export async function toSafeAuthenticatedUser(user: AuthUserRow): Promise<AuthenticatedUser> {
  const base: AuthenticatedUser = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    phone: user.phone,
    accountStatus: user.account_status,
    lastLoginAt: user.last_login_at ? user.last_login_at.toISOString() : null,
    passwordChangedAt: user.password_changed_at ? user.password_changed_at.toISOString() : null,
  };

  if (user.role === 'STUDENT') {
    base.studentProfile = await findStudentProfileByUserId(user.id);
  } else if (user.role === 'FACULTY') {
    base.facultyProfile = await findFacultyProfileByUserId(user.id);
  }

  return base;
}

export async function fetchRegistrationOptions() {
  return getRegistrationOptions();
}

export async function registerStudent(input: StudentRegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const currentYear = new Date().getFullYear();
  const admissionYear = currentYear - (input.yearOfStudy - 1);

  try {
    const created = await createPendingStudentAccount({
      fullName: input.fullName,
      registerNumber: input.registerNumber,
      email: input.email,
      passwordHash,
      departmentId: input.departmentId,
      semesterId: input.semesterId,
      sectionId: input.sectionId,
      admissionYear,
    });

    return {
      userId: created.userId,
      email: created.email,
      registerNumber: created.registerNumber,
      accountStatus: 'PENDING' as const,
      message:
        'Registration submitted successfully. An administrator must verify and approve your student account before you can sign in.',
    };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const detail =
      typeof error === 'object' && error !== null && 'detail' in error
        ? String((error as { detail?: unknown }).detail)
        : '';

    if (code === 'INVALID_SECTION') {
      throw new AppError(
        400,
        'The selected section does not belong to the chosen department and semester.',
      );
    }

    if (code === '23505') {
      if (detail.includes('register_number')) {
        throw new AppError(
          409,
          'An account with this register number already exists. Contact your administrator if you need help.',
        );
      }
      throw new AppError(
        409,
        'An account with this email address already exists. Try signing in instead.',
      );
    }

    if (code === '23503') {
      throw new AppError(400, 'Please select valid department, semester, and section options.');
    }

    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<{
  user: AuthenticatedUser;
  accessToken: string;
}> {
  const user = await findUserByEmail(input.email);

  // Use a constant-ish error message to prevent account enumeration.
  if (!user) {
    throw new AppError(401, 'Invalid email address or password.');
  }

  const passwordMatches = await bcrypt.compare(input.password, user.password_hash);
  if (!passwordMatches) {
    throw new AppError(401, 'Invalid email address or password.');
  }

  if (!user.is_active || user.account_status === 'SUSPENDED') {
    throw new AppError(403, 'Your account has been suspended. Please contact the administrator.');
  }

  if (user.account_status === 'REJECTED') {
    throw new AppError(
      403,
      'Your registration request was rejected. Please contact your department administrator.',
    );
  }

  if (user.account_status === 'PENDING') {
    throw new AppError(
      403,
      'Your student registration is pending administrator approval. Please check back once verified.',
    );
  }

  await updateLastLogin(user.id);
  const accessToken = signAccessToken(user.id, user.role, user.token_version);
  const refreshedUser = (await findUserById(user.id)) ?? user;

  await logAuditEvent({
    actorUserId: user.id,
    action: 'USER_LOGIN',
    entityType: 'USER',
    entityId: user.id,
    metadata: { role: user.role },
  });

  return {
    user: await toSafeAuthenticatedUser(refreshedUser),
    accessToken,
  };
}

export async function getCurrentUserProfile(userId: string): Promise<AuthenticatedUser> {
  const user = await findUserById(userId);
  if (!user || !user.is_active || user.account_status !== 'APPROVED') {
    throw new AppError(401, 'Your session is no longer valid. Please sign in again.');
  }
  return toSafeAuthenticatedUser(user);
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<void> {
  const user = await findUserById(userId);
  if (!user || !user.is_active) {
    throw new AppError(401, 'Your session is no longer valid. Please sign in again.');
  }

  const matchesCurrent = await bcrypt.compare(input.currentPassword, user.password_hash);
  if (!matchesCurrent) {
    throw new AppError(400, 'Current password is incorrect.');
  }

  const newHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  await updatePasswordAndBumpTokenVersion(user.id, newHash);

  await logAuditEvent({
    actorUserId: user.id,
    action: 'PASSWORD_CHANGED',
    entityType: 'USER',
    entityId: user.id,
  });
}
