import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Endpoint `GET /api/siswa/:id/beasiswa` (R26).
 *
 * Dua hal yang dijaga test ini:
 * 1. `univ` — profil kampus dari tabel `universitas` (alamat, website,
 *    status) ditempel ke tiap baris. Tanpa ini kartu "Informasi
 *    Universitas" selalu kosong.
 * 2. `status_akademik` — dinormalisasi dari kolom `notes` (importer
 *    staging memetakan kolom "Status Akademik" ke `notes`).
 */
describe('Detail beasiswa peserta (R26)', () => {
  let app: ReturnType<typeof buildApp>;
  let cookieAdmin: string;
  let siswaId: number;

  beforeAll(async () => {
    await resetDatabase();
    app = buildApp();

    await prisma.universitas.create({
      data: {
        nama_universitas: 'Universitas Test R26',
        negara: 'Indonesia',
        negara_bagian: 'Papua',
        website_universitas: 'https://unc.test',
        alamat_pos_universitas: 'Jl. Test No. 1',
        status_universitas: 'Aktif',
      },
    });

    siswaId = await createSiswa({
      nama: 'Siswa R26',
      email: uniqueEmail('r26'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaId),
        nama_siswa: 'Siswa R26',
        provinsi: 'Papua',
        universitas: 'Universitas Test R26',
        jenjang_pendidikan: 'S1',
        status_siswa: 'Aktif',
        status_beasiswa: 'Aktif',
        status_akademik: null,
        notes: 'Sangat Baik',
      },
    });

    const admin = await createUser({
      email: uniqueEmail('r26-admin'),
      password: 'Admin123!',
      roles: 'administrator',
    });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ username: admin.email, password: admin.password });
    cookieAdmin = (login.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menempelkan profil universitas pada baris beasiswa', async () => {
    const response = await request(app)
      .get(`/api/siswa/${siswaId}/beasiswa`)
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    const baris = response.body.data[0];
    expect(baris.univ).toBeTruthy();
    expect(baris.univ.nama).toBe('Universitas Test R26');
    expect(baris.univ.website).toBe('https://unc.test');
    expect(baris.univ.alamat).toBe('Jl. Test No. 1');
    expect(baris.univ.status).toBe('Aktif');
    expect(baris.univ.negara_bagian).toBe('Papua');
  });

  it('menormalisasi status akademik dari kolom notes', async () => {
    const response = await request(app)
      .get(`/api/siswa/${siswaId}/beasiswa`)
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(response.body.data[0].status_akademik).toBe('Sangat Baik');
  });
});
