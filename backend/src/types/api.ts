export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors?: unknown;
}

export type DatabaseHealthState = 'connected' | 'not_configured' | 'unavailable';

export interface DatabaseHealthPayload {
  status: DatabaseHealthState;
  configured: boolean;
  database: string;
  host: string;
  port: number;
  latencyMs?: number;
  postgresVersion?: string;
  tableCount?: number;
  checkedAt: string;
  note: string;
}

export interface HealthStatusPayload {
  status: 'ok';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    configured: boolean;
    status: DatabaseHealthState;
    expectedDatabase: string;
    host: string;
    port: number;
  };
  academicDefaults: {
    department: string;
    workingDays: string;
    periodsPerDay: number;
    periodDurationMinutes: number;
    morningBreak: string;
    lunchBreak: string;
    electivePreferenceLimit: number;
    configurableByAdmin: true;
  };
}
