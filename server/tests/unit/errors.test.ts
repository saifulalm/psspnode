import { describe, it, expect } from 'vitest';
import { AppError, notFound, unauthorized, forbidden, validationError, conflict } from '../../src/lib/errors';

/**
 * Kontrak error global API.
 * Semua error harus punya `statusCode`, `code` stabil, dan `message` Bahasa Indonesia.
 */
describe('AppError & factory error', () => {
  it('AppError menyimpan statusCode, code, message', () => {
    const err = new AppError(422, 'VALIDATION_ERROR', 'Data tidak valid');
    expect(err).toBeInstanceOf(Error);
    expect(err.statusCode).toBe(422);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toBe('Data tidak valid');
  });

  it('AppError bisa membawa errors per-field', () => {
    const err = validationError('Data tidak valid', { nama: 'Wajib diisi' });
    expect(err.statusCode).toBe(422);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.fields).toEqual({ nama: 'Wajib diisi' });
  });

  it('factory error menghasilkan kode yang konsisten', () => {
    expect(notFound().statusCode).toBe(404);
    expect(notFound().code).toBe('NOT_FOUND');
    expect(unauthorized().statusCode).toBe(401);
    expect(unauthorized().code).toBe('UNAUTHORIZED');
    expect(forbidden().statusCode).toBe(403);
    expect(forbidden().code).toBe('FORBIDDEN');
    expect(conflict().statusCode).toBe(409);
    expect(conflict().code).toBe('CONFLICT');
  });

  it('pesan default berbahasa Indonesia', () => {
    expect(unauthorized().message).toContain('login');
    expect(forbidden().message).toContain('akses');
    expect(notFound().message).toContain('ditemukan');
  });
});
