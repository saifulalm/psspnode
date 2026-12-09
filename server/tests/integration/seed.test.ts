import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { seedDatabase } from '../../prisma/seed';

/**
 * Kontrak seed data:
 * - 4 user kunci (administrator, siswa, provinsi, kabkota) dengan password
 *   yang diketahui,
 * - data siswa & beasiswa tersebar di ≥ 3 provinsi & ≥ 3 kabkota,
 * - kamus wilayah & akademis terisi,
 * - `roles` 7 baris + `role_permissions` terisi,
 * - seed idempotent (dijalankan 2× jumlah baris tidak berubah).
 */
describe('Seed data PSSP', () => {
  const app = buildApp();

  beforeAll(async () => {
    await seedDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('membuat 4 user kunci dengan password yang diketahui', async () => {
    const kredensial = [
      { email: 'admin@pssp.ac.id', password: 'Admin123!' },
      { email: 'siswa@pssp.ac.id', password: 'Siswa123!' },
      { email: 'provinsi@pssp.ac.id', password: 'Provinsi123!' },
      { email: 'kabkota@pssp.ac.id', password: 'Kabkota123!' },
    ];

    for (const item of kredensial) {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: item.email, password: item.password });

      expect(response.status, `login ${item.email}`).toBe(200);
      expect(response.body.data.user.email).toBe(item.email);
    }
  });

  it('user provinsi punya provinsi terisi dan user kabkota punya kabkota terisi', async () => {
    // Kolom `users.email` tidak UNIQUE di DDL legacy, jadi pencarian memakai
    // `findFirst` (parity yang sama dipakai `auth.service`).
    const prov = await prisma.users.findFirst({ where: { email: 'provinsi@pssp.ac.id' } });
    const kabkota = await prisma.users.findFirst({ where: { email: 'kabkota@pssp.ac.id' } });

    expect(prov?.roles).toBe('provinsi');
    expect(prov?.provinsi).toBeTruthy();
    expect(kabkota?.roles).toBe('kabkota');
    expect(kabkota?.kabkota).toBeTruthy();
  });

  it('membuat ≥ 8 siswa tersebar di ≥ 3 provinsi & ≥ 3 kabkota', async () => {
    const total = await prisma.siswa.count({ where: { deleted_at: null } });
    expect(total).toBeGreaterThanOrEqual(8);

    const provinsi = await prisma.siswa.groupBy({ by: ['provinsi'] });
    const kabkota = await prisma.siswa.groupBy({ by: ['kabkota'] });
    expect(provinsi.length).toBeGreaterThanOrEqual(3);
    expect(kabkota.length).toBeGreaterThanOrEqual(3);
  });

  it('membuat ≥ 8 beasiswa dengan status_siswa varied', async () => {
    const total = await prisma.beasiswa.count({ where: { deleted_at: null } });
    expect(total).toBeGreaterThanOrEqual(8);

    const status = await prisma.beasiswa.groupBy({ by: ['status_siswa'] });
    expect(status.length).toBeGreaterThanOrEqual(3);
  });

  it('mengisi kamus wilayah & akademis', async () => {
    expect(await prisma.mProvinsi.count()).toBeGreaterThanOrEqual(3);
    expect(await prisma.mKabkota.count()).toBeGreaterThanOrEqual(3);
    expect(await prisma.mSemester.count()).toBeGreaterThanOrEqual(1);
    expect(await prisma.mTahunAkademik.count()).toBeGreaterThanOrEqual(2);
  });

  it('membuat 7 baris roles dan mengisi role_permissions', async () => {
    expect(await prisma.roles.count()).toBe(7);
    expect(await prisma.rolePermission.count()).toBeGreaterThanOrEqual(98);
  });

  it('seed bersifat idempotent — dijalankan dua kali jumlah baris tidak berubah', async () => {
    const sebelum = {
      siswa: await prisma.siswa.count(),
      beasiswa: await prisma.beasiswa.count(),
      users: await prisma.users.count(),
      roles: await prisma.roles.count(),
      rolePermissions: await prisma.rolePermission.count(),
    };

    await seedDatabase();

    const sesudah = {
      siswa: await prisma.siswa.count(),
      beasiswa: await prisma.beasiswa.count(),
      users: await prisma.users.count(),
      roles: await prisma.roles.count(),
      rolePermissions: await prisma.rolePermission.count(),
    };

    expect(sesudah).toEqual(sebelum);
  });
});
