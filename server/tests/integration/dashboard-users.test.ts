import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak dashboard, users, dan permissions:
 * - statistik dashboard dibatasi row-scope user,
 * - `/api/users` hanya untuk role berizin `users.list`,
 * - `/api/permissions/me` mengembalikan peta halaman -> aksi.
 */
describe('Dashboard, Users & Permissions API', () => {
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');
  const siswaEmail = uniqueEmail('siswa-akun');
  const PASS = 'Admin123!';

  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    await createUser({ email: siswaEmail, password: PASS, roles: 'siswa' });

    // 3 siswa di Papua, 2 siswa di Jawa Barat.
    for (let i = 1; i <= 3; i += 1) {
      const siswaId = await createSiswa({
        nama: `Siswa Papua ${i}`,
        email: uniqueEmail('papua'),
        provinsi: 'Papua',
        kabkota: 'Jayapura',
      });
      await createBeasiswa({ siswa_id: siswaId, nama_siswa: `Siswa Papua ${i}`, provinsi: 'Papua' });
    }

    for (let i = 1; i <= 2; i += 1) {
      const siswaId = await createSiswa({
        nama: `Siswa Jawa Barat ${i}`,
        email: uniqueEmail('jabar'),
        provinsi: 'Jawa Barat',
        kabkota: 'Bandung',
      });
      await createBeasiswa({
        siswa_id: siswaId,
        nama_siswa: `Siswa Jawa Barat ${i}`,
        provinsi: 'Jawa Barat',
      });
    }
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('GET /api/dashboard/stats untuk administrator melihat seluruh data', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/stats');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(5);
    expect(response.body.data.totalBeasiswa).toBe(5);
    expect(Array.isArray(response.body.data.perProvinsi)).toBe(true);
  });

  it('GET /api/dashboard/stats untuk role provinsi dibatasi wilayahnya', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/stats');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(3);
    expect(response.body.data.totalBeasiswa).toBe(3);

    const provinsi = response.body.data.perProvinsi.map((row: { provinsi: string }) => row.provinsi);
    expect(provinsi).toEqual(['Papua']);
  });

  it('GET /api/dashboard/stats tanpa login ditolak 401', async () => {
    const response = await request(app).get('/api/dashboard/stats');
    expect(response.status).toBe(401);
  });

  it('GET /api/users mengikuti ACL legacy (semua role punya users.list)', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const adminResponse = await admin.agent.get('/api/users');
    expect(adminResponse.status).toBe(200);
    expect(Array.isArray(adminResponse.body.data)).toBe(true);
    expect(adminResponse.body.data.length).toBeGreaterThanOrEqual(2);

    // Role `provinsi` juga punya `list` pada halaman `users` (paritas ACL
    // legacy), jadi endpoint ini boleh diakses — hanya mutasinya yang dibatasi.
    const prov = await loginAgent(app, provEmail, PASS);
    const provResponse = await prov.agent.get('/api/users');
    expect(provResponse.status).toBe(200);
  });

  it('GET /api/users tanpa login ditolak 401', async () => {
    const response = await request(app).get('/api/users');
    expect(response.status).toBe(401);
  });

  it('role siswa ditolak pada endpoint administrasi akun', async () => {
    // ACL legacy memberi role `siswa` `list` pada halaman `users`. Karena
    // semua mahasiswa satu role, jalur itu bocorkan daftar seluruh akun —
    // jadi guard `requireNotSiswa` menutupnya tanpa mengubah matriks ACL.
    const siswa = await loginAgent(app, siswaEmail, PASS);
    expect((await siswa.agent.get('/api/users')).status).toBe(403);
    expect((await siswa.agent.get('/api/users/permissions')).status).toBe(403);
    expect((await siswa.agent.get('/api/users/students/options?search=a')).status).toBe(403);
  });

  it('GET /api/permissions/me mengembalikan peta halaman -> aksi', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/permissions/me');

    expect(response.status).toBe(200);
    expect(response.body.data.permissions.siswa).toContain('list');
    expect(response.body.data.permissions.siswa).not.toContain('delete');
    expect(response.body.data.permissions.beasiswa).toContain('printpreview');
  });

  it('GET /api/permissions/me tanpa login ditolak 401', async () => {
    const response = await request(app).get('/api/permissions/me');
    expect(response.status).toBe(401);
  });

  it('payload permissions memuat halaman exclude (home) agar menu Dashboard tampil', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/auth/me');

    expect(response.status).toBe(200);
    // 'home' adalah halaman exclude — wajib ada supaya menu Dashboard lolos
    // saringan ACL di frontend (filterNavItems -> can('home','list')).
    expect(response.body.data.permissions.home).toEqual(['list', 'view']);
  });

  it('payload permissions role provinsi juga memuat halaman exclude', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/auth/me');

    expect(response.status).toBe(200);
    expect(response.body.data.permissions.home).toEqual(['list', 'view']);
  });

  it('payload permissions dari login juga memuat halaman exclude', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.post('/api/auth/login').send({
      username: adminEmail,
      password: PASS,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.permissions.home).toEqual(['list', 'view']);
  });
});
