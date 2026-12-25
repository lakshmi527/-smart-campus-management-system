import { apiClient } from './api';
import type {
  AdminOverviewSummary,
  AuthUser,
  ChangePasswordPayload,
  RegistrationOptions,
  StudentRegisterPayload,
} from '@/types/auth';
import type { ApiSuccessResponse } from '@/types/health';

export async function loginRequest(email: string, password: string): Promise<AuthUser> {
  const { data } = await apiClient.post<ApiSuccessResponse<{ user: AuthUser }>>('/auth/login', {
    email,
    password,
  });
  return data.data.user;
}

export async function registerStudentRequest(
  payload: StudentRegisterPayload,
): Promise<{ message: string; registerNumber: string }> {
  const { data } = await apiClient.post<
    ApiSuccessResponse<{ registerNumber: string; email: string; accountStatus: string }>
  >('/auth/register', payload);
  return {
    message: data.message,
    registerNumber: data.data.registerNumber,
  };
}

export async function logoutRequest(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const { data } = await apiClient.get<ApiSuccessResponse<{ user: AuthUser }>>('/auth/me');
  return data.data.user;
}

export async function changePasswordRequest(payload: ChangePasswordPayload): Promise<string> {
  const { data } = await apiClient.post<ApiSuccessResponse<null>>('/auth/change-password', payload);
  return data.message;
}

export async function fetchRegistrationOptions(): Promise<RegistrationOptions> {
  const { data } = await apiClient.get<ApiSuccessResponse<RegistrationOptions>>('/auth/options');
  return data.data;
}

export async function fetchAdminOverview(): Promise<{
  user: AuthUser;
  summary: AdminOverviewSummary;
}> {
  const { data } =
    await apiClient.get<ApiSuccessResponse<{ user: AuthUser; summary: AdminOverviewSummary }>>(
      '/admin/overview',
    );
  return data.data;
}
