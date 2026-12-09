import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Rate limiter pada `POST /api/auth/login`.
 *
 * Tanpa pembatasan, penyerang bisa mencoba thousands kredensial per menit.
 * Batas: 5 percobaan GAGAL per 15 menit per kombinasi IP + username.
 *
 * Percobaan BERHASIL dihitung juga terhadap kuota — supaya penyerang tidak
 * bisa mencampur percobaan berhasil (yang ia tahu) dengan tebakan.
 */
describe('Rate limit login', () => {
  const PASS = 'Admin123!';
  const email = uniqueEmail('ratelimit');

  beforeAll(async () => {
    await resetDatabase();
    await createUser({ email, password: PASS, roles: 'administrator' });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menolak percobaan login berlebihan dengan status 429', async () => {
    const app = buildApp();

    // 5 percobaan gagal → percobaan ke-6 harus diblokir.
    for (let i = 1; i <= 5; i += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: email, password: 'salah-sekali' });

      expect(response.status, `percobaan ke-${i} seharusnya 401`).toBe(401);
    }

    const diblokir = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: 'salah-sekali' });

    expect(diblokir.status).toBe(429);
    expect(diblokir.body.error.code).toBe('RATE_LIMITED');
  });

  it('password yang benar juga diblokir setelah kuota habis', async () => {
    const app = buildApp();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: PASS });

    // Kuota Username+IP yang sama sudah habis dari test sebelumnya.
    expect(response.status).toBe(429);
  });

  it('username berbeda punya kuota sendiri', async () => {
    const app = buildApp();

    // Email lain → key rate limit berbeda → belum tersentuh kuota.
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: uniqueEmail('lain'), password: 'apa-saja' });

    expect(response.status).toBe(401);
  });

  it('header Retry-AfterJKITDA diberikan saat diblokir', async () => {
    const app = buildApp();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: 'salah' });

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBeDefined();
  });
});
