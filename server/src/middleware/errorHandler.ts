import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import { AppError, validationError } from '../lib/errors';
import { logger } from '../lib/logger';

/**
 * Middleware validasi berbasis zod.
 * Kegagalan validasi dibungkus jadi `AppError` 422 dengan errors per-field
 * supaya frontend bisa menandai field yang bermasalah.
 */
export function validateBody<T extends ZodType>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(validationError('Data yang dikirim tidak valid', flattenZodError(result.error)));
      return;
    }
    // Simpan hasil parse supaya controller tidak parse ulang.
    (req as Request & { validatedBody?: unknown }).validatedBody = result.data;
    next();
  };
}

export function validateQuery<T extends ZodType>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(validationError('Parameter query tidak valid', flattenZodError(result.error)));
      return;
    }
    (req as Request & { validatedQuery?: unknown }).validatedQuery = result.data;
    next();
  };
}

/** Ubah ZodError menjadi peta `{ field: pesan }`. */
export function flattenZodError(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

/**
 * Error handler global.
 * - `AppError` -> status + code + message (+fields).
 * - error lain  -> 500 `INTERNAL_ERROR` tanpa detail internal (security).
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    });
    return;
  }

  logger.error(
    { err, path: req.originalUrl, method: req.method },
    'Kesalahan tidak tertangani pada endpoint',
  );
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Terjadi kesalahan pada server. Silakan coba lagi.',
    },
  });
}

/** Handler 404 untuk route yang tidak terdaftar. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
    },
  });
}
