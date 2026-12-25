import { apiClient } from './api';
import type {
  ApiDatabaseHealthEnvelope,
  ApiSuccessResponse,
  DatabaseHealthCheckResult,
  HealthCheckResult,
  HealthData,
} from '@/types/health';

/**
 * Calls GET /api/health and measures round-trip response latency.
 */
export async function fetchHealthStatus(): Promise<HealthCheckResult> {
  const startedAt = performance.now();
  const { data } = await apiClient.get<ApiSuccessResponse<HealthData>>('/health');
  const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

  return {
    response: data,
    latencyMs,
    checkedAt: new Date().toLocaleTimeString(),
  };
}

/**
 * Calls GET /api/health/database and reads the safe status payload
 * for both HTTP 200 (connected) and HTTP 503 (not configured / unavailable).
 */
export async function fetchDatabaseHealth(): Promise<DatabaseHealthCheckResult> {
  const { data } = await apiClient.get<ApiDatabaseHealthEnvelope>('/health/database', {
    validateStatus: (status) => status === 200 || status === 503,
  });

  return {
    envelope: data,
    checkedAt: new Date().toLocaleTimeString(),
  };
}
