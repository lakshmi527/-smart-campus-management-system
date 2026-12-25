import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import type { ApiErrorResponse } from '../types/api.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/**
 * Handles requests to routes that do not exist.
 */
export function notFoundHandler(req: Request, res: Response): void {
  const body: ApiErrorResponse = {
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  };
  res.status(404).json(body);
}

/**
 * Centralized error handler so every API error returns a consistent JSON shape.
 */
export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    const body: ApiErrorResponse = {
      success: false,
      message: err.message,
      ...(err.details !== undefined ? { errors: err.details } : {}),
    };
    res.status(err.statusCode).json(body);
    return;
  }

  console.error('[API Error]', err);

  const body: ApiErrorResponse = {
    success: false,
    message:
      env.NODE_ENV === 'production'
        ? 'An unexpected server error occurred.'
        : err.message || 'Internal server error.',
  };

  res.status(500).json(body);
}
