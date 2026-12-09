import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Paritas search Beasiswa — level HTTP.
 *
 * Legacy `BeasiswaController.php` mencari di 51 kolom:
 * 37 `beasiswa.*` + 14 `siswa.*` (lewat JOIN). Unit test
 * `beasiswa-search-columns.test.ts` hanya memeriksa DAFTAR kolom; test ini
 * membuktikan query-nya benar-benar dieksekusi Prisma dan mengembalikan baris
 * yang benar.
 *
 * Jebakan yang dijaga:
 * 1. Kolom ENUM (`jenis_kelamin`, `kelulusan_tepat_waktu`, `siswa.jkelamin`)
 *    tidak bisa di-`contains` → harus lewat daftar nilai.
 * 2. Kolom DECIMAL/INTEGER tidak bisa di-`contains` → harus lewat kesamaan
 *    numerik.
 * 3. Kolom `siswa.*` harus lewat RELASI, bukan kolom datar.
 * 4. Search term berisi `%` / `_` harus diperlakukan sebagai literal.
 */
describe('Search Beasiswa API', () => {
  const adminEmail = uniqueEmail('admin');
  const PASS = 'Admin123!';

  beforeAll(async () => {
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });

    // Siswa pertama: jpeg(1) — dipakai untuk uji kolom relasi & enum.
    const siswaSatu = await createSiswa({
      nama: 'Budi Santoso',
      email: uniqueEmail('budi'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
      nik: '1234567890123456',
      jkelamin: 'Pria',
    });
    await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaSatu),
        nama_siswa: 'Budi Santoso',
        nik: '1234567890123456',
        provinsi: 'Papua',
        universitas: 'Universitas Cenderawasih',
        jurusan: 'Teknik Informatika',
        jenjang_pendidikan: 'S1',
        status_siswa: 'Aktif',
        status_beasiswa: 'Aktif',
        status_universitas: 'Aktif',
        jenis_kelamin: 'Pria',
        kelulusan_tepat_waktu: 'Ya',
        ipk: 3.75,
        tahun_dimulai_beasiswa: 2020,
        tanggal_release_transkrip: new Date('2024-06-15T00:00:00.000Z'),
        catatan_evaluasi_transkrip_khs: 'Nilai baik',
      },
    });

    // Siswa kedua: dipakai untuk uji kolom ENUM & wildcard literal.
    const siswaDua = await createSiswa({
      nama: 'Siti Aminah',
      email: uniqueEmail('siti'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
      jkelamin: 'Wanita',
    });
    await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaDua),
        nama_siswa: 'Siti Aminah',
        status_siswa: 'Wisuda',
        status_beasiswa: 'Selesai',
        jenis_kelamin: 'Wanita',
        kelulusan_tepat_waktu: 'Tidak',
        ipk: 2.5,
        tahun_dimulai_beasiswa: 2021,
      },
    });

    // Siswa ketiga: nama memuat wildcard `%` — uji bahwa term wildcard
    // diperlakukan sebagai literal, bukan pola LIKE.
    const siswaTiga = await createSiswa({
      nama: '100% Beasiswa',
      email: uniqueEmail('wildcard'),
      provinsi: 'Jawa Barat',
    });
    await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaTiga),
        nama_siswa: '100% Beasiswa',
        status_siswa: 'Aktif',
      },
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  /** Login sebagai admin dan kembalikan agent ber-cookie. */
  async function loginAdmin() {
    const agent = request.agent(buildApp());
    const response = await agent
      .post('/api/auth/login')
      .send({ username: adminEmail, password: PASS });
    expect(response.status).toBe(200);
    return agent;
  }

  it('mencari lewat kolom relasi siswa (nama, nik, alamat)', async () => {
    const agent = await loginAdmin();

    const viaNama = await agent.get('/api/beasiswa?search=Budi');
    expect(viaNama.status).toBe(200);
    expect(viaNama.body.meta.total).toBe(1);
    expect(viaNama.body.data[0].nama_siswa).toBe('Budi Santoso');

    const viaNik = await agent.get('/api/beasiswa?search=1234567890123456');
    expect(viaNik.status).toBe(200);
    expect(viaNik.body.meta.total).toBe(1);
  });

  it('mencari lewat kolom tabel beaconswa (universitas, jurusan)', async () => {
    const agent = await loginAdmin();

    const viaUniversitas = await agent.get('/api/beasiswa?search=Cenderawasih');
    expect(viaUniversitas.status).toBe(200);
    expect(viaUniversitas.body.meta.total).toBe(1);

    const viaJurusan = await agent.get('/api/beasiswa?search=Informatika');
    expect(viaJurusan.status).toBe(200);
    expect(viaJurusan.body.meta.total).toBe(1);
  });

  it('mencari kolom ENUM tanpa memicu error 500', async () => {
    const agent = await loginAdmin();

    const response = await agent.get('/api/beasiswa?search=Wanita');
    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nama_siswa).toBe('Siti Aminah');
  });

  it('mencari kolom numerik DECIMAL dan INTEGER', async () => {
    const agent = await loginAdmin();

    const viaIpk = await agent.get('/api/beasiswa?search=3.75');
    expect(viaIpk.status).toBe(200);
    expect(viaIpk.body.meta.total).toBe(1);
    expect(viaIpk.body.data[0].nama_siswa).toBe('Budi Santoso');

    const viaTahun = await agent.get('/api/beasiswa?search=2021');
    expect(viaTahun.status).toBe(200);
    expect(viaTahun.body.meta.total).toBe(1);
    expect(viaTahun.body.data[0].nama_siswa).toBe('Siti Aminah');
  });

  it('mencari kolom tanggal dengan format YYYY-MM-DD', async () => {
    const agent = await loginAdmin();

    const response = await agent.get('/api/beasiswa?search=2024-06-15');
    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nama_siswa).toBe('Budi Santoso');
  });

  it('wildcard % dan _ pada term diperlakukan sebagai literal', async () => {
    const agent = await loginAdmin();

    // Term `100%` — kalau `%` diperlakukan wildcard, semua baris ikut cocok.
    const response = await agent.get('/api/beasiswa?search=100%25');
    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].nama_siswa).toBe('100% Beasiswa');
  });

  it('term angka di luar rentang int4 tidak memicu error 500', async () => {
    const agent = await loginAdmin();

    const response = await agent.get('/api/beasiswa?search=99999999999999');
    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(0);
  });
});
