import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createUser, resetDatabase } from '../helpers/db';

/**
 * Parameter query list harus divalidasi.
 *
 * Tanpa validasi, input seperti `page=abc` atau `jkelamin=pria` membuat
 * Prisma melempar error → HTTP 500. Yang benar: 422 dengan pesan per-field
 * (pengguna yang mengetik salah, bukan server yang rusak).
 */
describe('Validasi parameter query list', () => {
  let app: ReturnType<typeof buildApp>;
  let cookie: string;

  beforeAll(async () => {
    await resetDatabase();
    app = buildApp();

    const user = await createUser({
      email: 'query-admin@pssp.test',
      password: 'Admin123!',
      roles: 'administrator',
    });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: user.email, password: user.password });

    const setCookie = response.headers['set-cookie'] as unknown as string[] | undefined;
    cookie = (setCookie ?? []).map((item) => item.split(';')[0]).join('; ');
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('page/limit bukan angka → 422, bukan 500', async () => {
    const response = await request(app)
      .get('/api/siswa?page=abc&limit=25')
      .set('Cookie', cookie);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.fields).toBeDefined();
  });

  it('limit di luar batas → 422', async () => {
    const response = await request(app)
      .get('/api/siswa?limit=abc')
      .set('Cookie', cookie);

    expect(response.status).toBe(422);
  });

  it('nilai enum di luar daftar → 422, bukan 500', async () => {
    const siswa = await request(app)
      .get('/api/siswa?jkelamin=INVALID')
      .set('Cookie', cookie);
    expect(siswa.status).toBe(422);

    const beasiswa = await request(app)
      .get('/api/beasiswa?kelulusan_tepat_waktu=mungkin')
      .set('Cookie', cookie);
    expect(beasiswa.status).toBe(422);
  });

  /**
   * MySQL ENUM bersifat case-insensitive (`utf8_general_ci`), jadi `pria` dan
   * `ya` harus diterima dan dikembalikan sebagai 200, bukan 422.
   */
  it('nilai enum huruf kecil diterima (paritas MySQL case-insensitive)', async () => {
    const siswa = await request(app)
      .get('/api/siswa?jkelamin=pria')
      .set('Cookie', cookie);
    expect(siswa.status).toBe(200);

    const beasiswa = await request(app)
      .get('/api/beasiswa?kelulusan_tepat_waktu=ya')
      .set('Cookie', cookie);
    expect(beasiswa.status).toBe(200);
  });

  it('search berisi angka enorm → tidak 500', async () => {
    const response = await request(app)
      .get('/api/siswa?search=99999999999999999999')
      .set('Cookie', cookie);

    expect(response.status).toBe(200);
  });

  it('search berisi tanggal tak valid → tidak 500', async () => {
    const response = await request(app)
      .get('/api/siswa?search=2026-13-45')
      .set('Cookie', cookie);

    expect(response.status).toBe(200);
  });

  it('query valid tetap berfungsi (regression)', async () => {
    const response = await request(app)
      .get('/api/siswa?page=1&limit=25&orderby=nama&ordertype=asc')
      .set('Cookie', cookie);

    expect(response.status).toBe(200);
    expect(response.body.meta).toBeDefined();
  });
});
