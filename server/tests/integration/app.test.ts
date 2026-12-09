import { describe, it, expect } from 'vitest';
import { Router } from 'express';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { AppError } from '../../src/lib/errors';

/**
 * Kontrak dasar aplikasi Express:
 * - health endpoint hidup,
 * - 404 & error handler mengembalikan bentuk body yang seragam,
 * - error internal tidak membocorkan stack trace.
 */
describe('buildApp — kontrak dasar', () => {
  it('GET /api/health mengembalikan status ok', async () => {
    const app = buildApp();
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('route tidak dikenal menghasilkan 404 dengan bentuk error standar', async () => {
    const app = buildApp();
    const response = await request(app).get('/api/tidak-ada');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(typeof response.body.error.message).toBe('string');
  });

  it('AppError dikembalikan dengan status, code, dan fields', async () => {
    const router = Router();
    router.get('/test-validasi', () => {
      throw new AppError(422, 'VALIDATION_ERROR', 'Data tidak valid', { nama: 'Wajib diisi' });
    });
    const app = buildApp(router);

    const response = await request(app).get('/api/test-validasi');
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.fields).toEqual({ nama: 'Wajib diisi' });
  });

  it('error tak dikenal menjadi 500 tanpa membocorkan stack trace', async () => {
    const router = Router();
    router.get('/test-boom', () => {
      throw new Error('rahasia internal');
    });
    const app = buildApp(router);

    const response = await request(app).get('/api/test-boom');
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.body.error.message).not.toContain('rahasia internal');
    expect(response.body.error.stack).toBeUndefined();
  });
});
