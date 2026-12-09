import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Kontrak list Siswa:
 * - pagination benar untuk total > 100,
 * - `meta.total` mencerminkan jumlah SETELAH row-scope,
 * - search multi-kolom bekerja,
 * - wildcard `%`/`_` diperlakukan sebagai literal,
 * - filter per-field bekerja.
 */
describe('List Siswa API', () => {
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');
  const provKabkotaEmail = uniqueEmail('provkb');
  const PASS = 'Admin123!';

  beforeAll(async () => {
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    await createUser({
      email: provKabkotaEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: null,
      kabkota: null,
    });

    // 120 siswa supaya total > 100 (default limit).
    for (let i = 1; i <= 120; i += 1) {
      const provinsi = i % 3 === 0 ? 'Papua' : i % 3 === 1 ? 'Jawa Barat' : 'Maluku';
      const kabkota = i % 3 === 0 ? 'Jayapura' : i % 3 === 1 ? 'Bandung' : 'Ambon';
      await createSiswa({
        nama: `Siswa Uji ${i}`,
        email: `siswa-${i}@pssp.test`,
        provinsi,
        kabkota,
        nik: `NIK${String(i).padStart(6, '0')}`,
      });
    }

    // Baris khusus untuk menguji wildcard sebagai literal.
    await createSiswa({ nama: 'Beasiswa 100% Bejana', email: 'wildcard-persen@pssp.test', provinsi: 'Papua' });
    await createSiswa({ nama: 'Budi underscore a_b', email: 'wildcard-us@pssp.test', provinsi: 'Papua' });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  /** Login dan mengembalikan agent yang menyimpan cookie session. */
  async function loginAs(email: string) {
    const app = buildApp();
    const agent = request.agent(app);
    const response = await agent
      .post('/api/auth/login')
      .send({ username: email, password: PASS });
    expect(response.status).toBe(200);
    return agent;
  }

  it('mengembalikan meta pagination yang benar untuk total > 100', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/siswa');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(122);
    expect(response.body.meta.limit).toBe(100);
    expect(response.body.meta.page).toBe(1);
    expect(response.body.meta.pages).toBe(2);
    expect(response.body.data.length).toBe(100);
  });

  it('halaman 2 berisi baris berbeda dari halaman 1', async () => {
    const agent = await loginAs(adminEmail);
    const page1 = await agent.get('/api/siswa?page=1&limit=50');
    const page2 = await agent.get('/api/siswa?page=2&limit=50');

    expect(page1.body.data.length).toBe(50);
    expect(page2.body.data.length).toBe(50);

    const ids1 = page1.body.data.map((row: { id: number }) => row.id);
    const ids2 = page2.body.data.map((row: { id: number }) => row.id);
    expect(ids1.some((id: number) => ids2.includes(id))).toBe(false);
  });

  it('search multi-kolom menemukan baris yang cocok', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/siswa?search=NIK000001');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nik).toBe('NIK000001');
  });

  it('wildcard % pada term search diperlakukan sebagai literal', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/siswa?search=100%25');

    expect(response.status).toBe(200);
    // Hanya baris yang benar-benar memuat "100%" — bukan seluruh tabel.
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nama).toBe('Beasiswa 100% Bejana');
  });

  it('wildcard _ pada term search diperlakukan sebagai literal', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/siswa?search=a_b');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nama).toBe('Budi underscore a_b');
  });

  it('filter per-field provinsi bekerja', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/siswa?provinsi=Papua');

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(
      response.body.data.every((row: { provinsi: string }) => row.provinsi === 'Papua'),
    ).toBe(true);
  });

  it('row-scope user provinsi membatasi hasil dan meta.total', async () => {
    const agent = await loginAs(provEmail);
    const response = await agent.get('/api/siswa');

    expect(response.status).toBe(200);
    expect(
      response.body.data.every((row: { provinsi: string }) => row.provinsi === 'Papua'),
    ).toBe(true);

    const totalPapua = await prisma.siswa.count({ where: { provinsi: 'Papua', deleted_at: null } });
    expect(response.body.meta.total).toBe(totalPapua);
    expect(response.body.meta.total).toBeLessThan(122);
  });

  it('user provinsi tanpa wilayah terdaftar mendapat 0 baris, bukan error', async () => {
    const agent = await loginAs(provKabkotaEmail);
    const response = await agent.get('/api/siswa');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(0);
    expect(response.body.data.length).toBe(0);
  });
});
