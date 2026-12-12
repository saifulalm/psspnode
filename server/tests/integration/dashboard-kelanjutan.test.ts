import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Analisis kelanjutan jenjang: agregasi transisi di endpoint analytics dan
 * drill-down `dimensi=kelanjutan` (satu baris per mahasiswa).
 *
 * Data uji:
 * - Andi  : S1 → S2 (lanjut)
 * - Bea   : S1 saja
 * - Cici  : dua baris S1 (bukan lanjut — jenjang sama)
 * - Dodi  : S1 + S3 (lompat jenjang)
 * - Eka   : S1 + "S2/PPDS" (alias tingkat S2)
 * - Fajar : S1 + S2 di Jawa Barat (di luar row-scope user Papua)
 */
describe('Dashboard kelanjutan jenjang', () => {
  const adminEmail = uniqueEmail('admin-kj');
  const provEmail = uniqueEmail('prov-kj');
  const PASS = 'Admin123!';

  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({ email: provEmail, password: PASS, roles: 'provinsi', provinsi: 'Papua' });

    const buatSiswa = async (nama: string, provinsi: string) =>
      createSiswa({ nama, email: uniqueEmail('kj'), provinsi });

    const andi = await buatSiswa('Andi Pratama', 'Papua');
    await createBeasiswa({
      siswa_id: andi, nama_siswa: 'Andi Pratama', provinsi: 'Papua',
      jenjang_pendidikan: 'S1', universitas: 'Univ Cenderawasih', jurusan: 'Biologi',
    });
    await createBeasiswa({
      siswa_id: andi, nama_siswa: 'Andi Pratama', provinsi: 'Papua',
      jenjang_pendidikan: 'S2', universitas: 'Univ Indonesia', jurusan: 'Biologi Terapan', ipk: 3.7,
    });

    const bea = await buatSiswa('Bea Lestari', 'Papua');
    await createBeasiswa({ siswa_id: bea, nama_siswa: 'Bea Lestari', provinsi: 'Papua', jenjang_pendidikan: 'S1' });

    const cici = await buatSiswa('Cici Marlina', 'Papua');
    await createBeasiswa({ siswa_id: cici, nama_siswa: 'Cici Marlina', provinsi: 'Papua', jenjang_pendidikan: 'S1', universitas: 'Univ A' });
    await createBeasiswa({ siswa_id: cici, nama_siswa: 'Cici Marlina', provinsi: 'Papua', jenjang_pendidikan: 'S1', universitas: 'Univ B' });

    const dodi = await buatSiswa('Dodi Saputra', 'Papua');
    await createBeasiswa({ siswa_id: dodi, nama_siswa: 'Dodi Saputra', provinsi: 'Papua', jenjang_pendidikan: 'S1' });
    await createBeasiswa({ siswa_id: dodi, nama_siswa: 'Dodi Saputra', provinsi: 'Papua', jenjang_pendidikan: 'S3' });

    const eka = await buatSiswa('Eka Nurhaliza', 'Papua');
    await createBeasiswa({ siswa_id: eka, nama_siswa: 'Eka Nurhaliza', provinsi: 'Papua', jenjang_pendidikan: 'S1' });
    await createBeasiswa({ siswa_id: eka, nama_siswa: 'Eka Nurhaliza', provinsi: 'Papua', jenjang_pendidikan: 'S2/PPDS' });

    const fajar = await buatSiswa('Fajar Nugroho', 'Jawa Barat');
    await createBeasiswa({ siswa_id: fajar, nama_siswa: 'Fajar Nugroho', provinsi: 'Jawa Barat', jenjang_pendidikan: 'S1' });
    await createBeasiswa({ siswa_id: fajar, nama_siswa: 'Fajar Nugroho', provinsi: 'Jawa Barat', jenjang_pendidikan: 'S2' });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menghitung transisi jenjang secara unik per mahasiswa', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    const kelanjutan = response.body.data.kelanjutanJenjang;

    expect(kelanjutan.totalMahasiswa).toBe(6);
    expect(kelanjutan.totalLanjut).toBe(4);
    expect(kelanjutan.persenLanjut).toBe(66.7);
    expect(kelanjutan.transisi).toEqual([
      { dari: 'S1', ke: 'S2', total: 3 },
      { dari: 'S1', ke: 'S3', total: 1 },
    ]);

    const s1 = kelanjutan.perJenjang.find((item: { jenjang: string }) => item.jenjang === 'S1');
    expect(s1).toEqual({ jenjang: 'S1', total: 6, lanjut: 4 });
    const s2 = kelanjutan.perJenjang.find((item: { jenjang: string }) => item.jenjang === 'S2');
    expect(s2).toEqual({ jenjang: 'S2', total: 3, lanjut: 0 });
  });

  it('membatasi agregasi sesuai row-scope wilayah', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);
    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    const kelanjutan = response.body.data.kelanjutanJenjang;
    expect(kelanjutan.totalMahasiswa).toBe(5);
    expect(kelanjutan.totalLanjut).toBe(3);
    expect(kelanjutan.transisi).toEqual([
      { dari: 'S1', ke: 'S2', total: 2 },
      { dari: 'S1', ke: 'S3', total: 1 },
    ]);
  });

  it('drill-down kelanjutan: satu baris per mahasiswa pada jenjang tujuan', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/dashboard/analytics/detail').query({
      dimensi: 'kelanjutan',
      nilai: 'S1→S2',
    });

    expect(response.status).toBe(200);
    const detail = response.body.data;
    expect(detail.total).toBe(3);
    expect(detail.tersaring).toBe(3);
    expect(detail.baris).toHaveLength(3);
    expect(detail.baris.every((baris: { jenjangAwal: string }) => baris.jenjangAwal === 'S1')).toBe(true);
    expect(detail.baris.map((baris: { nama: string }) => baris.nama)).toEqual([
      'Andi Pratama',
      'Eka Nurhaliza',
      'Fajar Nugroho',
    ]);
    // Eka memakai ejaan "S2/PPDS" — tetap masuk jenjang tujuan S2.
    expect(detail.baris[1].jenjang).toBe('S2/PPDS');
    expect(detail.baris[1].universitas).toBeNull();
  });

  it('drill-down kelanjutan mendukung pencarian dan facet', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/dashboard/analytics/detail').query({
      dimensi: 'kelanjutan',
      nilai: 'S1→S2',
      q: 'Biologi Terapan',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(3);
    expect(response.body.data.tersaring).toBe(1);
    expect(response.body.data.baris[0].nama).toBe('Andi Pratama');
    expect(response.body.data.facet.statusSiswa.length).toBeGreaterThan(0);
  });

  it('drill-down kelanjutan menolak transisi yang bukan lanjut', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get('/api/dashboard/analytics/detail').query({
      dimensi: 'kelanjutan',
      nilai: 'S2→S1',
    });

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(0);
    expect(response.body.data.baris).toEqual([]);
  });
});
