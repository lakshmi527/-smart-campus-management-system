import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:5000/api';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Shared Axios instance for all backend communication.
 * - `withCredentials: true` sends HTTP-only JWT cookies automatically.
 * - Request interceptor adds `X-CSRF-Token` from the `scuh_csrf` cookie
 *   on state-changing requests (POST/PUT/PATCH/DELETE).
 * - Auth tokens are NEVER stored in localStorage.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const method = (config.method ?? 'get').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrfToken = readCookie('scuh_csrf');
    if (csrfToken) {
      config.headers.set('X-CSRF-Token', csrfToken);
    }
  }
  return config;
});

/**
 * Extracts a friendly message and optional field errors from an Axios error.
 */
export function extractApiError(error: unknown): {
  message: string;
  fieldErrors: Record<string, string>;
  status?: number;
} {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as
      { message?: string; errors?: Record<string, string> } | undefined;

    if (data?.message) {
      return {
        message: data.message,
        fieldErrors: data.errors && typeof data.errors === 'object' ? data.errors : {},
        status,
      };
    }

    if (error.code === 'ERR_NETWORK') {
      return {
        message: 'Cannot reach the server. Please verify the backend API is running.',
        fieldErrors: {},
      };
    }
  }

  return {
    message: 'Something went wrong. Please try again.',
    fieldErrors: {},
  };
}
