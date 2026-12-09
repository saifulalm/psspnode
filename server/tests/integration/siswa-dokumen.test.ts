import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Integrasi endpoint `GET /api/siswa/:id/dokumen` (R15).
 *
 * Endpoint ini dipakai tab "Arsip & Dokumen" pada halaman profil
 * beasiswa. Row-scope WAJIB: peserta di luar wilayah user tak boleh
 * terbaca — bukan hanya "data kosong", tapi juga tak boleh bocor lewat
 * ID yang ditebak.
 *
 * Konvensi server yang dipakai (lihat `getSiswaDetail`): baris di luar
 * scope menghasilkan `null` → controller melempar 404. Ini konsisten
 * dengan `GET /api/siswa/:id` yang sudah ada.
 */

describe('GET /api/siswa/:id/dokumen (R15)', () => {
  let app: ReturnType<typeof buildApp>;

  const PASS = 'Admin123!';

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menolak akses tanpa login (F26)', async () => {
    const response = await request(app).get('/api/siswa/1/dokumen');

    expect(response.status).toBe(401);
  });

  it('administrator melihat dokumen siswa (F26)', async () => {
    const adminEmail = uniqueEmail('admin');
    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });

    const siswaId = await createSiswa({
      nama: 'Andi Prasetyo',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    await prisma.dokumen.create({
      data: {
        siswa_id: BigInt(siswaId),
        ktp: 'KTP-001',
        ferpa: 'FERPA-001',
        tahun_akademik: '2024/2025',
        status_transkrip: 'Selesai',
      },
    });

    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(`/api/siswa/${siswaId}/dokumen`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].ktp).toBe('KTP-001');
    expect(response.body.data[0].ferpa).toBe('FERPA-001');
    expect(response.body.data[0].status_transkrip).toBe('Selesai');
  });

  it('role provinsi melihat dokumen siswa di wilayahnya (F26)', async () => {
    const provEmail = uniqueEmail('prov');
    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
    });

    const siswaId = await createSiswa({
      nama: 'Budi Santoso',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    await prisma.dokumen.create({
      data: { siswa_id: BigInt(siswaId), ktp: 'KTP-PAPUA' },
    });

    const { agent } = await loginAgent(app, provEmail, PASS);
    const response = await agent.get(`/api/siswa/${siswaId}/dokumen`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].ktp).toBe('KTP-PAPUA');
  });

  it('role provinsi tidak boleh membaca dokumen siswa luar wilayah (F26)', async () => {
    const provEmail = uniqueEmail('prov');
    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
    });

    const siswaMaluku = await createSiswa({
      nama: 'Citrawati',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
    });

    await prisma.dokumen.create({
      data: { siswa_id: BigInt(siswaMaluku), ktp: 'KTP-RAHASIA' },
    });

    const { agent } = await loginAgent(app, provEmail, PASS);
    const response = await agent.get(`/api/siswa/${siswaMaluku}/dokumen`);

    // 404 (bukan 403) — konsisten dengan `GET /api/siswa/:id`: baris di
    // luar scope dianggap tak ada, supaya keberadaan siswa tak bocor.
    expect(response.status).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain('KTP-RAHASIA');
  });

  it('mengembalikan 404 untuk siswa yang tak ada (F26)', async () => {
    const adminEmail = (await prisma.users.findFirst({ where: { roles: 'administrator' } }))?.email;
    const { agent } = await loginAgent(app, adminEmail as string, PASS);

    const response = await agent.get('/api/siswa/999999/dokumen');

    expect(response.status).toBe(404);
  });

  it('mengembalikan array kosong bila siswa ada tapi tak punya dokumen (F26)', async () => {
    const adminEmail = (await prisma.users.findFirst({ where: { roles: 'administrator' } }))?.email;
    const siswaId = await createSiswa({
      nama: 'Tanpa Dokumen',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const { agent } = await loginAgent(app, adminEmail as string, PASS);
    const response = await agent.get(`/api/siswa/${siswaId}/dokumen`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });
});
