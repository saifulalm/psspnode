import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Endpoint detail (`GET /api/siswa/:id`, `GET /api/beasiswa/:id`).
 *
 * Plan R1 (kontrak §6.1) menyebut `GET/PATCH/DELETE /api/siswa/:id` —
 * "read / update / soft-delete" — dan spec `POST/GET/PATCH/DELETE
 * /api/beasiswa[/:id]`. Sebelumnya hanya PATCH & DELETE yang ada, sehingga
 * spec tidak terpenuhi.
 *
 * Detail WAJIB ikut row-scope: baris milik wilayah lain harus 404 (tidak
 * boleh membocorkan keberadaan baris lewat perbedaan status 404 vs 403).
 */
describe('Endpoint detail Siswa & Beasiswa', () => {
  let app: ReturnType<typeof buildApp>;
  let cookieAdmin: string;
  let cookieProvinsi: string;
  let siswaPapuaId: number;
  let siswaJabarId: number;
  let beasiswaPapuaId: number;

  beforeAll(async () => {
    await resetDatabase();
    app = buildApp();

    siswaPapuaId = await createSiswa({
      nama: 'Siswa Papua Detail',
      email: uniqueEmail('detail-papua'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    siswaJabarId = await createSiswa({
      nama: 'Siswa Jawa Barat Detail',
      email: uniqueEmail('detail-jabar'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });

    beasiswaPapuaId = await prisma.beasiswa
      .create({
        data: {
          siswa_id: BigInt(siswaPapuaId),
          nama_siswa: 'Siswa Papua Detail',
          provinsi: 'Papua',
          status_siswa: 'Aktif',
          status_beasiswa: 'Aktif',
        },
      })
      .then((row) => Number(row.id));

    // Administrator.
    const admin = await createUser({
      email: uniqueEmail('detail-admin'),
      password: 'Admin123!',
      roles: 'administrator',
    });
    const loginAdmin = await request(app)
      .post('/api/auth/login')
      .send({ username: admin.email, password: admin.password });
    cookieAdmin = (loginAdmin.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');

    // User provinsi Papua.
    const provinsi = await createUser({
      email: uniqueEmail('detail-prov'),
      password: 'Provinsi123!',
      roles: 'provinsi',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    const loginProvinsi = await request(app)
      .post('/api/auth/login')
      .send({ username: provinsi.email, password: provinsi.password });
    cookieProvinsi = (loginProvinsi.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('GET /api/siswa/:id mengembalikan data siswa', async () => {
    const response = await request(app)
      .get(`/api/siswa/${siswaPapuaId}`)
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(siswaPapuaId);
    expect(response.body.data.nama).toBe('Siswa Papua Detail');
  });

  it('GET /api/siswa/:id untuk id yang tidak ada → 404', async () => {
    const response = await request(app)
      .get('/api/siswa/999999999')
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(404);
  });

  it('GET /api/siswa/:id di luar row-scope → 404', async () => {
    const response = await request(app)
      .get(`/api/siswa/${siswaJabarId}`)
      .set('Cookie', cookieProvinsi);

    // 404, bukan 403 — supaya keberadaan baris tidak bocor.
    expect(response.status).toBe(404);
  });

  it('GET /api/siswa/:id di dalam row-scope → 200', async () => {
    const response = await request(app)
      .get(`/api/siswa/${siswaPapuaId}`)
      .set('Cookie', cookieProvinsi);

    expect(response.status).toBe(200);
    expect(response.body.data.nama).toBe('Siswa Papua Detail');
  });

  it('GET /api/beasiswa/:id mengembalikan data beasiswa', async () => {
    const response = await request(app)
      .get(`/api/beasiswa/${beasiswaPapuaId}`)
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(beasiswaPapuaId);
    expect(response.body.data.siswa.nama).toBe('Siswa Papua Detail');
  });

  it('GET /api/beasiswa/:id di luar row-scope → 404', async () => {
    // Row-scope beasiswa mengikuti wilayah SISWA, jadi siswa Jawa Barat
    // berarti barisolk Beasiswa-nya di luar wilayah user Papua.
    const beasiswaJabar = await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaJabarId),
        nama_siswa: 'Siswa Jawa Barat Detail',
        provinsi: 'Jawa Barat',
      },
    });

    const response = await request(app)
      .get(`/api/beasiswa/${Number(beasiswaJabar.id)}`)
      .set('Cookie', cookieProvinsi);

    expect(response.status).toBe(404);
  });

  it('GET /api/beasiswa/:id di dalam row-scope → 200', async () => {
    const response = await request(app)
      .get(`/api/beasiswa/${beasiswaPapuaId}`)
      .set('Cookie', cookieProvinsi);

    expect(response.status).toBe(200);
  });

  it('detail tanpa login → 401', async () => {
    const response = await request(app).get(`/api/siswa/${siswaPapuaId}`);
    expect(response.status).toBe(401);
  });
});
