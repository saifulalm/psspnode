import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Row-scope toleran awalan wilayah (R21 / cacat C2).
 *
 * Data impor `pssp_v2` menyimpan `siswa.provinsi` = "Provinsi Papua",
 * sedangkan user role `provinsi` menyimpan `users.provinsi` = "Papua".
 * Dengan `equals` polos, user provinsi hanya melihat 4 dari 547 baris
 * wilayahnya sendiri.
 *
 * Ruling R21:
 * - toleransi HANYA soal ejaan (awalan "Provinsi "/"Kabupaten "/"Kota "),
 * - fail-closed tetap berlaku (role lain tetap 0 baris, wilayah NULL → 0),
 * - "Kabupaten Jayapura" dan "Kota Jayapura" TIDAK digabung.
 */
describe('Row-scope toleran awalan wilayah', () => {
  const PASS = 'Admin123!';
  const provEmail = uniqueEmail('prov');
  const kabEmail = uniqueEmail('kab');

  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    await createUser({
      email: kabEmail,
      password: PASS,
      roles: 'kabkota',
      provinsi: 'Papua',
      kabkota: 'Kabupaten Jayapura',
    });

    // 3 siswa berprefiks "Provinsi Papua" + 1 siswa polos "Papua".
    for (let i = 1; i <= 3; i += 1) {
      const siswaId = await createSiswa({
        nama: `Siswa Prefiks ${i}`,
        email: uniqueEmail('prefiks'),
        provinsi: 'Provinsi Papua',
        kabkota: 'Kabupaten Jayapura',
      });
      await createBeasiswa({
        siswa_id: siswaId,
        nama_siswa: `Siswa Prefiks ${i}`,
        provinsi: 'Provinsi Papua',
        status_siswa: 'Aktif',
        status_beasiswa: 'Aktif',
        jenjang_pendidikan: 'S1',
      });
    }

    const siswaPolos = await createSiswa({
      nama: 'Siswa Polos',
      email: uniqueEmail('polos'),
      provinsi: 'Papua',
      kabkota: 'Kabupaten Jayapura',
    });
    await createBeasiswa({
      siswa_id: siswaPolos,
      nama_siswa: 'Siswa Polos',
      provinsi: 'Papua',
      status_siswa: 'Aktif',
      status_beasiswa: 'Aktif',
      jenjang_pendidikan: 'S1',
    });

    // Siswa kota — harus TIDAK ikut territory "Kabupaten Jayapura".
    const siswaKota = await createSiswa({
      nama: 'Siswa Kota',
      email: uniqueEmail('kota'),
      provinsi: 'Provinsi Papua',
      kabkota: 'Kota Jayapura',
    });
    await createBeasiswa({
      siswa_id: siswaKota,
      nama_siswa: 'Siswa Kota',
      provinsi: 'Provinsi Papua',
      status_siswa: 'Aktif',
      status_beasiswa: 'Aktif',
      jenjang_pendidikan: 'S1',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('role provinsi melihat baris berprefiks DAN polos (bukan cuma 1 dari 4)', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    // 5 siswa di Papua: 3 berprefiks "Provinsi Papua", 1 polos "Papua",
    // dan 1 lagi "Provinsi Papua" di "Kota Jayapura" (masih wilayah Papua).
    expect(response.body.data.totalSiswa).toBe(5);
    expect(response.body.data.totalBeasiswa).toBe(5);
  });

  it('label provinsi pada agregasi tak terpecah jadi dua ejaan', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    const daftarProvinsi: string[] = response.body.data.perProvinsi.map(
      (item: { provinsi: string }) => item.provinsi,
    );
    expect(daftarProvinsi).toHaveLength(1);
  });

  it('role kabkota tidak melihat baris "Kota Jayapura"', async () => {
    const { agent } = await loginAgent(app, kabEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    // 4 baris "Kabupaten Jayapura" (3 prefiks + 1 polos), minus 1 baris kota.
    expect(response.body.data.totalBeasiswa).toBe(4);
  });
});
