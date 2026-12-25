import type { Request, Response } from 'express';
import { checkDatabaseHealth, getHealthStatus } from '../services/healthService.js';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  DatabaseHealthPayload,
  HealthStatusPayload,
} from '../types/api.js';

/**
 * GET /api/health
 * Preserves Phase 1 API health response with live database readiness status.
 */
export async function checkHealth(_req: Request, res: Response): Promise<void> {
  const data = await getHealthStatus();
  const response: ApiSuccessResponse<HealthStatusPayload> = {
    success: true,
    message: 'Smart Campus Utility Hub API is running smoothly.',
    data,
  };

  res.status(200).json(response);
}

/**
 * GET /api/health/database
 * Executes a real PostgreSQL query when configured and returns safe status metadata.
 */
export async function checkDatabase(_req: Request, res: Response): Promise<void> {
  const data = await checkDatabaseHealth();

  if (data.status === 'connected') {
    const response: ApiSuccessResponse<DatabaseHealthPayload> = {
      success: true,
      message: 'PostgreSQL database connection is healthy.',
      data,
    };
    res.status(200).json(response);
    return;
  }

  const errorBody: ApiErrorResponse & { data: DatabaseHealthPayload } = {
    success: false,
    message: data.note,
    data,
  };
  res.status(503).json(errorBody);
}
