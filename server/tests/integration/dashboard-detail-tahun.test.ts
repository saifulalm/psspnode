import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak chip "Tahun masuk" pada panel rincian Analysis.
 *
 * - facet tahun dihitung dari irisan penuh (bukan hasil pencarian),
 * - f_tahun menyaring baris dengan tahun_dimulai_beasiswa, "__kosong" untuk
 *   baris yang kolomnya NULL,
 * - nilai selain 4 digit / "__kosong" ditolak sebelum sampai ke query Prisma.
 */
describe('Dashboard detail — tahun masuk', () => {
  const adminEmail = uniqueEmail('admin');
  const PASS = 'Admin123!';
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();
    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });

    const s1 = await createSiswa({
      nama: 'Penerima 2021',
      email: uniqueEmail('s1'),
      provinsi: 'Papua',
    });
    const s2 = await createSiswa({
      nama: 'Penerima 2021 Kedua',
      email: uniqueEmail('s2'),
      provinsi: 'Papua',
    });
    const s3 = await createSiswa({
      nama: 'Penerima 2019',
      email: uniqueEmail('s3'),
      provinsi: 'Papua',
    });
    const s4 = await createSiswa({
      nama: 'Penerima Tanpa Tahun',
      email: uniqueEmail('s4'),
      provinsi: 'Papua',
    });

    await createBeasiswa({
      siswa_id: s1,
      nama_siswa: 'Penerima 2021',
      provinsi: 'Papua',
      jenjang_pendidikan: 'S1',
      tahun_dimulai_beasiswa: 2021,
    });
    await createBeasiswa({
      siswa_id: s2,
      nama_siswa: 'Penerima 2021 Kedua',
      provinsi: 'Papua',
      jenjang_pendidikan: 'S2',
      tahun_dimulai_beasiswa: 2021,
    });
    await createBeasiswa({
      siswa_id: s3,
      nama_siswa: 'Penerima 2019',
      provinsi: 'Papua',
      jenjang_pendidikan: 'S1',
      tahun_dimulai_beasiswa: 2019,
    });
    await createBeasiswa({
      siswa_id: s4,
      nama_siswa: 'Penerima Tanpa Tahun',
      provinsi: 'Papua',
      jenjang_pendidikan: 'S1',
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('mengirim facet tahun urut terbanyak dan tahunMasuk per baris', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua');

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.total).toBe(4);
    expect(data.facet.tahun).toEqual([
      { nilai: '2021', total: 2 },
      { nilai: null, total: 1 },
      { nilai: '2019', total: 1 },
    ]);
    const tahun = Object.fromEntries(
      data.baris.map((row: { nama: string; tahunMasuk: number | null }) => [
        row.nama,
        row.tahunMasuk,
      ]),
    );
    expect(tahun).toEqual({
      'Penerima 2019': 2019,
      'Penerima 2021': 2021,
      'Penerima 2021 Kedua': 2021,
      'Penerima Tanpa Tahun': null,
    });
  });

  it('menyaring baris dengan f_tahun tanpa mengubah total irisan', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&f_tahun=2021',
    );

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.total).toBe(4);
    expect(data.tersaring).toBe(2);
    expect(data.baris.map((row: { nama: string }) => row.nama).sort()).toEqual([
      'Penerima 2021',
      'Penerima 2021 Kedua',
    ]);
    // Facet tahun tetap dari irisan penuh supaya chip lain tidak ikut menyusut.
    expect(data.facet.tahun).toHaveLength(3);
  });

  it('menerjemahkan __kosong menjadi kolom tahun yang NULL', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&f_tahun=__kosong',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.tersaring).toBe(1);
    expect(response.body.data.baris[0].nama).toBe('Penerima Tanpa Tahun');
  });

  it('menolak f_tahun yang bukan 4 digit', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&f_tahun=20x1',
    );

    expect(response.status).toBe(422);
  });

  it('menggabungkan f_tahun dengan chip jenjang', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&f_tahun=2021&f_jenjang=S2',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.tersaring).toBe(1);
    expect(response.body.data.baris[0].nama).toBe('Penerima 2021 Kedua');
  });
});
