import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Kontrak list Beasiswa:
 * - row-scope mengikuti `siswa.provinsi` / `siswa.kabkota` (bukan kolom sendiri),
 * - `meta.total` dihitung setelah scoping,
 * - filter per-field gaya legacy dan gaya langsung menghasilkan hasil sama.
 */
describe('List Beasiswa API', () => {
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');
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

    // Siswa di Papua — kolom `beasiswa.provinsi` sengaja dikosongkan supaya
    // scoping diuji lewat relasi `siswa`, bukan kolom milik beasiswa.
    const siswaPapua = await createSiswa({
      nama: 'Siswa Papua',
      email: uniqueEmail('siswapapua'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    await createBeasiswa({ siswa_id: siswaPapua, nama_siswa: 'Siswa Papua' });

    const siswaJabar = await createSiswa({
      nama: 'Siswa Jawa Barat',
      email: uniqueEmail('siswajabar'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });
    await createBeasiswa({ siswa_id: siswaJabar, nama_siswa: 'Siswa Jawa Barat' });

    const siswaMaluku = await createSiswa({
      nama: 'Siswa Maluku',
      email: uniqueEmail('siswamaluku'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
    });
    await createBeasiswa({
      siswa_id: siswaMaluku,
      nama_siswa: 'Siswa Maluku',
      status_siswa: 'Wisuda',
    });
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

  it('admin melihat seluruh baris postgraduate', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/beasiswa');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(3);
  });

  it('row-scope user provinsi mengikuti wilayah siswa', async () => {
    const agent = await loginAs(provEmail);
    const response = await agent.get('/api/beasiswa');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nama_siswa).toBe('Siswa Papua');
  });

  it('filter status_siswa gaya legacy dan gaya langsung menghasilkan hasil sama', async () => {
    const agent = await loginAs(adminEmail);

    const langsung = await agent.get('/api/beasiswa?status_siswa=Wisuda');
    const gayaLegacy = await agent.get('/api/beasiswa?field=status_siswa&value=Wisuda');

    expect(langsung.status).toBe(200);
    expect(gayaLegacy.status).toBe(200);
    expect(langsung.body.meta.total).toBe(1);
    expect(gayaLegacy.body.meta.total).toBe(langsung.body.meta.total);
    expect(gayaLegacy.body.data[0].nama_siswa).toBe('Siswa Maluku');
  });

  it('urutan default adalah nama_siswa ascending', async () => {
    const agent = await loginAs(adminEmail);
    const response = await agent.get('/api/beasiswa');

    const nama = response.body.data.map((row: { nama_siswa: string }) => row.nama_siswa);
    expect(nama).toEqual([...nama].sort((a: string, b: string) => a.localeCompare(b)));
  });
});
