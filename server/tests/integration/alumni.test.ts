import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak endpoint Modul Alumni (READ-ONLY).
 *
 * Jebakan yang dijaga:
 * 1. Tabel `alumni` tak punya relasi `siswa` → row-scope memakai kolom
 *    sendiri (`asal_provinsi`, `kab_kota`), BUKAN `buildRelationScopePredicate`.
 * 2. Row-scope **fail-closed**: role `gubernur`/`kemenlu`/`siswa` → 0 baris.
 *    Legacy `AlumniController` tak punya row-scope sama sekali, jadi ini
 *    deviasi sadar dari legacy (keputusan D1 di spec R20).
 * 3. User `provinsi`/`kabkota` dengan wilayah NULL → 0 baris, bukan 500.
 * 4. Baris soft-deleted (`deleted_at`) tak pernah muncul.
 * 5. Search mencakup 28 kolom legacy — termasuk kolom angka (`tahun_wisuda`)
 *    dan kolom enum (`jenis_kelamin`).
 * 6. Ringkasan facet dihitung DALAM row-scope, bukan global.
 */
describe('Modul Alumni API (read-only)', () => {
  const PASS = 'Admin123!';
  const adminEmail = uniqueEmail('admin-alumni');
  const provinsiEmail = uniqueEmail('prov-alumni');
  const kabkotaEmail = uniqueEmail('kab-alumni');
  const siswaEmail = uniqueEmail('siswa-alumni');
  const gubernurEmail = uniqueEmail('gub-alumni');

  let app: ReturnType<typeof buildApp>;
  let alumniPapua: number;
  let alumniJabar: number;
  let alumniSoftDelete: number;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({
      email: provinsiEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
    });
    await createUser({
      email: kabkotaEmail,
      password: PASS,
      roles: 'kabkota',
      kabkota: 'Jayapura',
    });
    await createUser({ email: siswaEmail, password: PASS, roles: 'siswa' });
    await createUser({ email: gubernurEmail, password: PASS, roles: 'gubernur' });

    const papua = await prisma.alumni.create({
      data: {
        nama: 'Rina Wulandari',
        jenis_kelamin: 'Wanita',
        tanggal_lahir: new Date('1995-04-12T00:00:00.000Z'),
        email: 'rina.wulandari@alumni.test',
        no_telp: '081200000001',
        alamat_domisili: 'Jl. Razakudin No. 1',
        asal_provinsi: 'Papua',
        kab_kota: 'Jayapura',
        nama_program_beasiswa: 'Beasiswa Unggulan',
        tahun_mulai_beasiswa: 2018,
        tahun_akhir_beasiswa: 2022,
        nama_universitas: 'Universitas Cenderawasih',
        jurusan: 'Teknik Informatika',
        jenjang_kuliah: 'S1',
        tahun_wisuda: 2022,
        status_pekerjaan: 'Bekerja',
        nama_perusahaan: 'PT Nirwana Digital',
        jabatan: 'Software Engineer',
        job_desc: 'Mengembangkan aplikasi internal',
        alamat_perusahaan: 'Jl. Sudirman No. 20',
        negara: 'Indonesia',
        negara_bagian: 'Papua',
        linked_in_profile: 'https://linkedin.com/in/rina',
        instagram: '@rinaw',
        suku: 'Asmat',
        visi_target: 'Engineer di perusahaan teknologi nasional',
        timestamp: new Date('2022-07-01T00:00:00.000Z'),
      },
    });
    alumniPapua = Number(papua.id);

    const jabar = await prisma.alumni.create({
      data: {
        nama: 'Agus Setiawan',
        jenis_kelamin: 'Pria',
        email: 'agus.setiawan@alumni.test',
        asal_provinsi: 'Jawa Barat',
        kab_kota: 'Bandung',
        nama_program_beasiswa: 'Beasiswa Cendekia',
        tahun_mulai_beasiswa: 2019,
        tahun_akhir_beasiswa: 2023,
        nama_universitas: 'Universitas Padjadjaran',
        jurusan: 'Ilmu Hukum',
        jenjang_kuliah: 'S1',
        tahun_wisuda: 2023,
        status_pekerjaan: 'Belum Bekerja',
        timestamp: new Date('2023-08-15T00:00:00.000Z'),
      },
    });
    alumniJabar = Number(jabar.id);

    const terhapus = await prisma.alumni.create({
      data: {
        nama: 'Alumni Terhapus',
        email: 'terhapus@alumni.test',
        asal_provinsi: 'Papua',
        kab_kota: 'Jayapura',
        timestamp: new Date('2022-01-01T00:00:00.000Z'),
        deleted_at: new Date(),
      },
    });
    alumniSoftDelete = Number(terhapus.id);
  });

  afterAll(async () => {
    await prisma.alumni.deleteMany();
    await prisma.$disconnect();
  });

  /** Login & kembalikan agent. */
  async function masuk(email: string) {
    const { agent } = await loginAgent(app, email, PASS);
    return agent;
  }

  it('menolak akses tanpa login (401)', async () => {
    const response = await request(app).get('/api/alumni');
    expect(response.status).toBe(401);
  });

  it('administrator melihat seluruh alumni (soft-deleted dikecualikan)', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(2);
    const idList = response.body.data.map((baris: { id: number }) => baris.id);
    expect(idList).toContain(alumniPapua);
    expect(idList).toContain(alumniJabar);
    expect(idList).not.toContain(alumniSoftDelete);
  });

  it('menyerahkan baris dalam snake_case lengkap', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni');

    expect(response.status).toBe(200);
    const baris = response.body.data.find((b: { id: number }) => b.id === alumniPapua);
    expect(baris).toBeDefined();
    expect(baris.nama).toBe('Rina Wulandari');
    expect(baris.asal_provinsi).toBe('Papua');
    expect(baris.kab_kota).toBe('Jayapura');
    expect(baris.nama_program_beasiswa).toBe('Beasiswa Unggulan');
    expect(baris.tahun_wisuda).toBe(2022);
    expect(baris.jenis_kelamin).toBe('Wanita');
    expect(baris.linked_in_profile).toBe('https://linkedin.com/in/rina');
    expect(baris.visi_target).toBe('Engineer di perusahaan teknologi nasional');
  });

  it('role provinsi hanya melihat alumni di wilayahnya', async () => {
    const agent = await masuk(provinsiEmail);
    const response = await agent.get('/api/alumni');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].id).toBe(alumniPapua);
  });

  it('role kabkota hanya melihat alumni di kabupaten/kotanya', async () => {
    const agent = await masuk(kabkotaEmail);
    const response = await agent.get('/api/alumni');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].id).toBe(alumniPapua);
  });

  it('role tanpa coverage (siswa, gubernur) melihat 0 baris — fail-closed', async () => {
    const siswa = await masuk(siswaEmail);
    const responsSiswa = await siswa.get('/api/alumni');
    expect(responsSiswa.status).toBe(200);
    expect(responsSiswa.body.meta.total).toBe(0);

    const gubernur = await masuk(gubernurEmail);
    const responsGubernur = await gubernur.get('/api/alumni');
    expect(responsGubernur.status).toBe(200);
    expect(responsGubernur.body.meta.total).toBe(0);
  });

  it('user provinsi tanpa wilayah melihat 0 baris, bukan 500', async () => {
    const emailTanpaWilayah = uniqueEmail('prov-kosong');
    await createUser({ email: emailTanpaWilayah, password: PASS, roles: 'provinsi' });

    const agent = await masuk(emailTanpaWilayah);
    const response = await agent.get('/api/alumni');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(0);
  });

  it('pencarian mencakup kolom teks legacy', async () => {
    const agent = await masuk(adminEmail);

    const byNama = await agent.get('/api/alumni?search=Rina');
    expect(byNama.status).toBe(200);
    expect(byNama.body.meta.total).toBe(1);
    expect(byNama.body.data[0].id).toBe(alumniPapua);

    const byProgram = await agent.get('/api/alumni?search=Cendekia');
    expect(byProgram.body.meta.total).toBe(1);
    expect(byProgram.body.data[0].id).toBe(alumniJabar);

    const bySosial = await agent.get('/api/alumni?search=linkedin');
    expect(bySosial.body.meta.total).toBe(1);
    expect(bySosial.body.data[0].id).toBe(alumniPapua);
  });

  it('pencarian mencakup kolom angka tahun', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni?search=2023');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].id).toBe(alumniJabar);
  });

  it('pencarian mencakup kolom enum jenis kelamin', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni?search=Wanita');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].id).toBe(alumniPapua);
  });

  it('filter facet bekerja (status pekerjaan, provinsi, program, tahun)', async () => {
    const agent = await masuk(adminEmail);

    const byStatus = await agent.get('/api/alumni?status_pekerjaan=Belum Bekerja');
    expect(byStatus.body.meta.total).toBe(1);
    expect(byStatus.body.data[0].id).toBe(alumniJabar);

    const byProvinsi = await agent.get('/api/alumni?asal_provinsi=Papua');
    expect(byProvinsi.body.meta.total).toBe(1);
    expect(byProvinsi.body.data[0].id).toBe(alumniPapua);

    const byProgram = await agent.get('/api/alumni?nama_program_beasiswa=Beasiswa%20Unggulan');
    expect(byProgram.body.meta.total).toBe(1);
    expect(byProgram.body.data[0].id).toBe(alumniPapua);

    const byTahun = await agent.get('/api/alumni?tahun_wisuda=2022');
    expect(byTahun.body.meta.total).toBe(1);
    expect(byTahun.body.data[0].id).toBe(alumniPapua);
  });

  it('pagination mengembalikan meta yang benar', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni?page=1&limit=1');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta.total).toBe(2);
    expect(response.body.meta.page).toBe(1);
    expect(response.body.meta.limit).toBe(1);
    expect(response.body.meta.pages).toBe(2);
  });

  it('sorting memakai allowlist kolom', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni?orderby=nama&ordertype=asc');

    expect(response.status).toBe(200);
    expect(response.body.data[0].nama).toBe('Agus Setiawan');
  });

  it('ringkasan facet dihitung dalam row-scope', async () => {
    const admin = await masuk(adminEmail);
    const responsAdmin = await admin.get('/api/alumni/ringkasan');

    expect(responsAdmin.status).toBe(200);
    expect(responsAdmin.body.data.total).toBe(2);
    const statusList = responsAdmin.body.data.statusPekerjaan as { nilai: string; total: number }[];
    expect(statusList.find((s) => s.nilai === 'Bekerja')?.total).toBe(1);
    expect(statusList.find((s) => s.nilai === 'Belum Bekerja')?.total).toBe(1);
    const provinsiList = responsAdmin.body.data.asalProvinsi as { nilai: string; total: number }[];
    expect(provinsiList.find((p) => p.nilai === 'Papua')?.total).toBe(1);
    expect(provinsiList.find((p) => p.nilai === 'Jawa Barat')?.total).toBe(1);

    // Role provinsi hanya melihat facet miliknya sendiri.
    const provinsi = await masuk(provinsiEmail);
    const responsProvinsi = await provinsi.get('/api/alumni/ringkasan');
    expect(responsProvinsi.body.data.total).toBe(1);
    const facetProvinsi = responsProvinsi.body.data.asalProvinsi as { nilai: string }[];
    expect(facetProvinsi).toHaveLength(1);
    expect(facetProvinsi[0].nilai).toBe('Papua');
  });

  it('ringkasan role tanpa coverage kosong', async () => {
    const siswa = await masuk(siswaEmail);
    const response = await siswa.get('/api/alumni/ringkasan');

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(0);
  });

  it('detail alumni tersedia di dalam scope', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get(`/api/alumni/${alumniPapua}`);

    expect(response.status).toBe(200);
    expect(response.body.data.nama).toBe('Rina Wulandari');
    expect(response.body.data.jurusan).toBe('Teknik Informatika');
  });

  it('detail alumni di luar row-scope menghasilkan 404', async () => {
    const agent = await masuk(provinsiEmail);
    const response = await agent.get(`/api/alumni/${alumniJabar}`);

    expect(response.status).toBe(404);
  });

  it('detail alumni soft-deleted menghasilkan 404', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get(`/api/alumni/${alumniSoftDelete}`);

    expect(response.status).toBe(404);
  });

  it('parameter tak valid menghasilkan 422, bukan 500', async () => {
    const agent = await masuk(adminEmail);

    const halamanBuruk = await agent.get('/api/alumni?page=abc');
    expect(halamanBuruk.status).toBe(422);

    const limitBuruk = await agent.get('/api/alumni?limit=99999');
    expect(limitBuruk.status).toBe(422);
  });

  it('tahun wisuda non-numerik ditolak 422', async () => {
    const agent = await masuk(adminEmail);
    const response = await agent.get('/api/alumni?tahun_wisuda=abc');

    expect(response.status).toBe(422);
  });
});
