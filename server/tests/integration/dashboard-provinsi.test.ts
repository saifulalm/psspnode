import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak endpoint "lembar provinsi" (R21).
 *
 * - butuh login,
 * - payload berisi seluruh angka satu provinsi dalam satu request,
 * - semua angka DALAM row-scope (role provinsi tak boleh melihat provinsi lain),
 * - provinsi di luar scope → `dalamScope: false` + angka nol (fail-closed),
 * - label wilayah kanonik (tak terpecah jadi dua ejaan).
 */
describe('Dashboard analytics — lembar provinsi', () => {
  const PASS = 'Admin123!';
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');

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

    // 3 siswa Papua (2 di "Provinsi Papua", 1 di "Papua") + 1 Jawa Barat.
    const target = [
      { provinsi: 'Provinsi Papua', kabkota: 'Kabupaten Kepulauan Yapen' },
      { provinsi: 'Provinsi Papua', kabkota: 'Kabupaten Kep Yapen' },
      { provinsi: 'Papua', kabkota: 'Kota Jayapura' },
    ];
    for (let i = 0; i < target.length; i += 1) {
      const siswaId = await createSiswa({
        nama: `Siswa Papua ${i + 1}`,
        email: uniqueEmail('papua'),
        provinsi: target[i].provinsi,
        kabkota: target[i].kabkota,
        jkelamin: i === 0 ? 'Pria' : 'Wanita',
      });
      await createBeasiswa({
        siswa_id: siswaId,
        nama_siswa: `Siswa Papua ${i + 1}`,
        provinsi: target[i].provinsi,
        status_siswa: 'Aktif',
        status_beasiswa: 'Aktif',
        jenjang_pendidikan: 'S1',
        universitas: 'Universitas Cenderawasih',
        jurusan: 'Teknik Informatika',
        ipk: 3.2,
        program_beasiswa: 'Beasiswa Siswa Unggul Papua',
        tahun_dimulai_beasiswa: 2024,
      });
    }

    const jabar = await createSiswa({
      nama: 'Siswa Jawa Barat',
      email: uniqueEmail('jabar'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });
    await createBeasiswa({
      siswa_id: jabar,
      nama_siswa: 'Siswa Jawa Barat',
      provinsi: 'Jawa Barat',
      status_siswa: 'Aktif',
      status_beasiswa: 'Aktif',
      jenjang_pendidikan: 'S1',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menolak akses tanpa login', async () => {
    const response = await request(app).get('/api/dashboard/analytics/provinsi');

    expect(response.status).toBe(401);
  });

  it('administrator menerima lembar lengkap satu provinsi', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?provinsi=Papua');

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.provinsi).toBe('Papua');
    expect(data.dalamScope).toBe(true);
    expect(data.kpi.peserta).toBe(3);
    expect(data.kpi.barisBeasiswa).toBe(3);
    expect(data.kpi.kampus).toBe(1);
    expect(data.kpi.jurusan).toBe(1);
    expect(data.kpi.ipk).toBeCloseTo(3.2, 5);
    expect(data.daftarProvinsi).toHaveLength(2);
  });

  it('nama provinsi berprefiks diterima (normalisasi kanonik)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(
      '/api/dashboard/analytics/provinsi?provinsi=Provinsi%20Papua',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.provinsi).toBe('Papua');
    expect(response.body.data.kpi.barisBeasiswa).toBe(3);
  });

  it('sebaran kabupaten/kota menggabungkan ejaan wilayah yang sama', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?provinsi=Papua');

    const perKabkota: { label: string; total: number }[] = response.body.data.perKabkota;
    const yapen = perKabkota.find((item) => item.label === 'Kabupaten Kepulauan Yapen');
    // 2 baris: "Kabupaten Kepulauan Yapen" + "Kabupaten Kep Yapen".
    expect(yapen?.total).toBe(2);
    // "Kota Jayapura" tak boleh digabung dengan regency.
    const kota = perKabkota.find((item) => item.label === 'Kota Jayapura');
    expect(kota?.total).toBe(1);
  });

  it('role provinsi hanya melihatprovinsinya sendiri', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?provinsi=Papua');

    expect(response.status).toBe(200);
    expect(response.body.data.kpi.barisBeasiswa).toBe(3);
    expect(
      response.body.data.daftarProvinsi.map((item: { provinsi: string }) => item.provinsi),
    ).toEqual(['Papua']);
  });

  it('provinsi di luar scope menghasilkan angka nol (fail-closed, bukan error)', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?provinsi=Jawa%20Barat');

    expect(response.status).toBe(200);
    expect(response.body.data.dalamScope).toBe(false);
    expect(response.body.data.kpi.barisBeasiswa).toBe(0);
    expect(response.body.data.kpi.peserta).toBe(0);
    expect(response.body.data.perKabkota).toEqual([]);
  });

  it('kelengkapan data menghitung kolom terisi', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?provinsi=Papua');

    const kelengkapan = response.body.data.kelengkapan;
    expect(kelengkapan.ipk.total).toBe(3);
    expect(kelengkapan.ipk.terisi).toBe(3);
    expect(kelengkapan.tahunMulai.terisi).toBe(3);
    expect(kelengkapan.gender.terisi).toBe(3);
    expect(kelengkapan.kabkota.terisi).toBe(3);
  });

  it('drill-down memakai scope kanonik — "Provinsi Papua" dihitung sebagai Papua', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    // Prefix tak boleh memecah drill-down: label kanonik Papua tetap satu.
    const response = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=kabkota&nilai=Kabupaten%20Kepulauan%20Yapen&provinsi=Provinsi%20Papua',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
  });

  it('filter dimensi baru mempersempit lembar provinsi', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get(
      '/api/dashboard/analytics/provinsi?provinsi=Papua&kabkota=Kabupaten%20Kepulauan%20Yapen',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.kpi.barisBeasiswa).toBe(2);
    expect(response.body.data.perKabkota).toHaveLength(1);
    expect(response.body.data.perKabkota[0].label).toBe('Kabupaten Kepulauan Yapen');
  });

  it('drill-down dimensi baru: kabkota, kampus, jurusan, gender, program', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const kabkota = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=kabkota&nilai=Kabupaten%20Kepulauan%20Yapen&provinsi=Papua',
    );
    expect(kabkota.status).toBe(200);
    expect(kabkota.body.data.total).toBe(2);

    const kampus = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=kampus&nilai=Universitas%20Cenderawasih&provinsi=Papua',
    );
    expect(kampus.body.data.total).toBe(3);

    const jurusan = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=jurusan&nilai=Teknik%20Informatika&provinsi=Papua',
    );
    expect(jurusan.body.data.total).toBe(3);

    const gender = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=gender&nilai=Pria&provinsi=Papua',
    );
    expect(gender.body.data.total).toBe(1);

    const program = await agent.get(
      '/api/dashboard/analytics/detail?dimensi=program&nilai=Beasiswa%20Siswa%20Unggul%20Papua&provinsi=Papua',
    );
    expect(program.body.data.total).toBe(3);
  });

  it('mode "semua" merangkum seluruh provinsi yang terlihat (D7)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?mode=semua');

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.mode).toBe('semua');
    // 3 baris Papua + 1 baris Jawa Barat.
    expect(data.kpi.barisBeasiswa).toBe(4);
    expect(data.perProvinsi).toHaveLength(2);
    const papua = data.perProvinsi.find((item: { provinsi: string }) => item.provinsi === 'Papua');
    expect(papua?.barisBeasiswa).toBe(3);
    expect(papua?.peserta).toBe(3);
    expect(papua?.porsi).toBe(75);
  });

  it('mode "semua" role provinsi hanya merangkum wilayahnya sendiri', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?mode=semua');

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.mode).toBe('semua');
    // Hanya Papua — tak boleh bocor ke Jawa Barat.
    expect(data.perProvinsi).toHaveLength(1);
    expect(data.perProvinsi[0].provinsi).toBe('Papua');
    expect(data.kpi.barisBeasiswa).toBe(3);
  });

  it('mode tak dikenal ditolak sebagai 422 (bukan diam-diam diabaikan)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics/provinsi?mode=entah');

    expect(response.status).toBe(422);
  });
});
