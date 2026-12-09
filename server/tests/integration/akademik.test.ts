import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak endpoint Profil Universitas & Jurusan (READ-ONLY):
 * - butuh login (401 tanpa session) dan izin `universitas|jurusan: list`,
 * - baris soft-deleted tidak pernah muncul,
 * - pencarian mencakup relasi (nama universitas) pada daftar jurusan,
 * - detail memuat seluruh jurusan aktif,
 * - ringkasan menghitung baris aktif.
 */
describe('Akademik API (universitas & jurusan)', () => {
  const adminEmail = uniqueEmail('admin-akademik');
  const siswaEmail = uniqueEmail('siswa-akademik');
  const PASS = 'Admin123!';

  let app: ReturnType<typeof buildApp>;
  let universitasId: bigint;
  let universitasDihapusId: bigint;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({ email: siswaEmail, password: PASS, roles: 'siswa' });

    const kampus = await prisma.universitas.create({
      data: {
        nama_universitas: 'Universitas Cenderawasih',
        status_universitas: 'Negeri',
        negara: 'Indonesia',
        negara_bagian: 'Papua',
      },
    });
    universitasId = kampus.id;

    await prisma.jurusan.createMany({
      data: [
        { universitas_id: kampus.id, jurusan: 'Teknik Informatika' },
        { universitas_id: kampus.id, jurusan: 'Ilmu Hukum' },
        { universitas_id: kampus.id, jurusan: 'Jurusan Terhapus', deleted_at: new Date() },
      ],
    });

    const terhapus = await prisma.universitas.create({
      data: {
        nama_universitas: 'Kampus Sudah Dihapus',
        negara: 'Indonesia',
        deleted_at: new Date(),
      },
    });
    universitasDihapusId = terhapus.id;

    await prisma.jurusan.create({
      data: { universitas_id: terhapus.id, jurusan: 'Jurusan Kampus Terhapus' },
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menolak akses tanpa login', async () => {
    const response = await request(app).get('/api/universitas');
    expect(response.status).toBe(401);
  });

  it('mengizinkan role `siswa` membaca (paritas ACL list/view), tetapi hanya baca', async () => {
    const { agent } = await loginAgent(app, siswaEmail, PASS);
    const response = await agent.get('/api/universitas');

    expect(response.status).toBe(200);
    // Jalur tulis kini ada untuk administrator (CRUD universitas), tetapi
    // role `siswa` ditolak RBAC — tetap hanya-baca baginya.
    const tulis = await agent.post('/api/universitas').send({ nama_universitas: 'X' });
    expect(tulis.status).toBe(403);
  });

  it('mendaftar universitas aktif beserta jurusan aktifnya', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/universitas?limit=50');

    expect(response.status).toBe(200);
    const nama = response.body.data.map((row: { nama_universitas: string }) => row.nama_universitas);
    expect(nama).toContain('Universitas Cenderawasih');
    expect(nama).not.toContain('Kampus Sudah Dihapus');

    const kampus = response.body.data.find(
      (row: { id: number | string }) => String(row.id) === String(universitasId),
    );
    expect(kampus.jumlahJurusan).toBe(2);
    expect(kampus.jurusan.map((item: { jurusan: string }) => item.jurusan)).toEqual([
      'Ilmu Hukum',
      'Teknik Informatika',
    ]);
  });

  it('mendetailkan universitas dengan jurusan aktif saja', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get(`/api/universitas/${universitasId}`);

    expect(response.status).toBe(200);
    expect(response.body.data.nama_universitas).toBe('Universitas Cenderawasih');
    expect(response.body.data.jumlahJurusan).toBe(2);
  });

  it('membalas 404 untuk universitas yang dihapus atau id tidak sah', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const dihapus = await agent.get(`/api/universitas/${universitasDihapusId}`);
    expect(dihapus.status).toBe(404);

    const bukanAngka = await agent.get('/api/universitas/abc');
    expect(bukanAngka.status).toBe(404);
  });

  it('mencari jurusan lewat nama universitasnya', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/jurusan?limit=50&search=Cenderawasih');

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBe(2);
    expect(
      response.body.data.every(
        (row: { universitas: string }) => row.universitas === 'Universitas Cenderawasih',
      ),
    ).toBe(true);
  });

  it('menyaring jurusan per universitas dan menolak id non-angka (422)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const valid = await agent.get(`/api/jurusan?universitas_id=${universitasId}`);
    expect(valid.status).toBe(200);
    expect(valid.body.data.length).toBe(2);

    const tidakValid = await agent.get('/api/jurusan?universitas_id=abc');
    expect(tidakValid.status).toBe(422);
    expect(tidakValid.body.error.fields).toHaveProperty('universitas_id');
  });

  it('meringkas total universitas & jurusan aktif', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/akademik/ringkasan');

    expect(response.status).toBe(200);
    expect(response.body.data.totalUniversitas).toBe(1);
    expect(response.body.data.totalJurusan).toBe(2);
    expect(response.body.data.perNegara[0]).toEqual({ negara: 'Indonesia', total: 1 });
  });

  it('mencocokkan nama kampus & jurusan dengan mahasiswa aktif', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const emailSiswa = uniqueEmail('mhs-cocok');
    const siswa = await prisma.siswa.create({
      data: { nama: 'Mahasiswa Cocok', email: emailSiswa },
    });
    await prisma.beasiswa.create({
      data: {
        siswa_id: siswa.id,
        nama_siswa: siswa.nama,
        universitas: 'Universitas  Cenderawasih',
        jurusan: 'teknik informatika',
        status_siswa: 'Aktif',
      },
    });

    const response = await agent.get('/api/akademik/cocok').query({
      nama: 'universitas cenderawasih',
      jurusan: 'Teknik Informatika',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.kampus).toMatchObject({ ditemukan: true, jumlahMahasiswa: 1 });
    expect(response.body.data.kampus.katalog[0]).toMatchObject({ id: Number(universitasId) });
    expect(response.body.data.jurusan).toMatchObject({
      ditemukan: true,
      jumlahMahasiswa: 1,
      kampus: 'Universitas Cenderawasih',
    });
  });
});
