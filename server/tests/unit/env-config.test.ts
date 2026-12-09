import { describe, it, expect } from 'vitest';
import { envSchema } from '../../src/config/env';

/**
 * Konfigurasi environment server.
 *
 * Fokus: `WEB_ORIGIN` building block tautan reset password. Nilai bawaan
 * `http://localhost:5173` tidak boleh dipakai di produksi — tautan yang
 * diserahkan ke user akan menunjuk ke localhost dan reset mustahil.
 */
describe('validasi environment server', () => {
  const dasar = {
    DATABASE_URL: 'postgresql://localhost:5432/pssp_v2',
    SESSION_SECRET: 'rahasia-yang-cukup-panjang',
  };

  it('NODE_ENV=production dengan WEB_ORIGIN localhost ditolak', () => {
    const hasil = envSchema.safeParse({
      ...dasar,
      NODE_ENV: 'production',
      WEB_ORIGIN: 'http://localhost:5173',
    });

    expect(hasil.success).toBe(false);
  });

  it('NODE_ENV=production dengan host publik diterima', () => {
    const hasil = envSchema.safeParse({
      ...dasar,
      NODE_ENV: 'production',
      WEB_ORIGIN: 'https://pssp.go.id',
    });

    expect(hasil.success).toBe(true);
  });

  it('NODE_ENV=development tetap boleh memakai localhost', () => {
    const hasil = envSchema.safeParse({
      ...dasar,
      NODE_ENV: 'development',
    });

    expect(hasil.success).toBe(true);
  });
});
