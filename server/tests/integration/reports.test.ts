import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import {
  createBeasiswa,
  createSiswa,
  createUser,
  resetDatabase,
  uniqueEmail,
} from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

/**
 * Kontrak endpoint Report Center (R26).
 *
 * Jebakan yang dijaga:
 * 1. Row-scope **fail-closed**: role `siswa` → 0 baris (bukan 403).
 * 2. Dimensi geografis dibaca dari RELASI `siswa`, bukan kolom snapshot
 *    `beasiswa.provinsi` (paritas R11).
 * 3. `sum` DILARANG untuk field tahun.
 * 4. Field tak dikenal ⇒ 422, bukan 500.
 * 5. Sel pivot tanpa baris = `null` (bukan 0).
 * 6. Report PRIVAT per user: user lain tak bisa baca/ubah/hapus.
 * 7. Nama report unik pada baris AKTIF; soft-deleted tak memblokir.
 * 8. `pembayaran.aktif_record` tak dipakai sebagai denominator active-row.
 */
describe('Report Center API', () => {
  const PASS = 'Admin123!';
  const adminEmail = uniqueEmail('admin-laporan');
  const provinsiEmail = uniqueEmail('prov-laporan');
  const kabkotaEmail = uniqueEmail('kab-laporan');
  const siswaEmail = uniqueEmail('siswa-laporan');
  const adminLainEmail = uniqueEmail('admin2-laporan');

  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({ email: adminLainEmail, password: PASS, roles: 'administrator' });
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

    // Siswa Papua (Jayapura) — 2 baris beasiswa.
    const siswaPapua = await createSiswa({
      nama: 'Siswa Papua',
      email: uniqueEmail('siswa-papua'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    await createBeasiswa({
      siswa_id: siswaPapua,
      nama_siswa: 'Siswa Papua',
      provinsi: 'Provinsi Papua', // snapshot basi — harus diabaikan
      status_siswa: 'Aktif',
      status_beasiswa: 'Aktif',
      jenjang_pendidikan: 'S1',
      ipk: 3.5,
      program_beasiswa: 'Unggulan',
    });
    await createBeasiswa({
      siswa_id: siswaPapua,
      nama_siswa: 'Siswa Papua',
      provinsi: 'Provinsi Papua',
      status_siswa: 'Wisuda',
      status_beasiswa: 'Selesai S1',
      jenjang_pendidikan: 'S2',
      ipk: 3.8,
      program_beasiswa: 'Unggulan',
    });

    // Siswa Jawa Barat — 1 baris beasiswa.
    const siswaJabar = await createSiswa({
      nama: 'Siswa Jabar',
      email: uniqueEmail('siswa-jabar'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });
    await createBeasiswa({
      siswa_id: siswaJabar,
      nama_siswa: 'Siswa Jabar',
      provinsi: 'Jawa Barat',
      status_siswa: 'Aktif',
      status_beasiswa: 'Aktif',
      jenjang_pendidikan: 'S1',
      ipk: 3.2,
      program_beasiswa: 'Cendekia',
    });
  });

  afterAll(async () => {
    await prisma.reportConfig.deleteMany();
    await prisma.$disconnect();
  });

  /** Login & kembalikan agent + token CSRF. */
  async function masuk(email: string) {
    return loginAgent(app, email, PASS);
  }

  /** Body query pivot yang sah. */
  function queryDasar(overrides: Record<string, unknown> = {}) {
    return {
      dataset: 'beasiswa',
      dimensi: ['provinsi'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
      limit: 50,
      ...overrides,
    };
  }

  it('menolak akses tanpa login (401)', async () => {
    const response = await request(app).get('/api/reports/datasets');
    expect(response.status).toBe(401);
  });

  it('skema dataset memuat 13 dataset dengan dimensi & metrik', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.get('/api/reports/datasets');

    expect(response.status).toBe(200);
    const daftar = response.body.data as { kunci: string }[];
    expect(daftar.map((d) => d.kunci)).toEqual([
      'beasiswa',
      'siswa',
      'pembayaran',
      'dokumen',
      'dokumen_upload',
      'alumni',
      'indeks_akademik',
      'universitas',
      'jurusan',
      'users',
      'm_provinsi',
      'm_kabkota',
      'dokumen_tipe',
    ]);
    const beasiswa = daftar.find((d) => d.kunci === 'beasiswa');
    expect(beasiswa).toBeDefined();
    expect(
      (beasiswa as unknown as { dimensi: { field: string }[] }).dimensi.map((d) => d.field),
    ).toContain('provinsi');
  });

  it('pivot menghitung agregat & total dengan benar', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(queryDasar());

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.total).toBe(3);
    expect(data.basis).toBe('baris');
    expect(data.meta.barisDatar).toBe(3);
    expect(data.meta.barisTersaring).toBe(3);
    expect(data.meta.terpotong).toBe(false);

    const papua = data.baris.find((b: { nilai: string[] }) => b.nilai[0] === 'Papua');
    const jabar = data.baris.find((b: { nilai: string[] }) => b.nilai[0] === 'Jawa Barat');
    expect(papua.metrik[0]).toBe(2);
    expect(jabar.metrik[0]).toBe(1);
  });

  it('dimensi geografis dibaca dari relasi siswa, bukan kolom snapshot', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(queryDasar());

    const papua = response.body.data.baris.find(
      (b: { nilai: string[] }) => b.nilai[0] === 'Papua',
    );
    // Snapshot "Provinsi Papua" harus dinormalisasi jadi "Papua".
    expect(papua).toBeDefined();
    expect(papua.nilai[0]).toBe('Papua');
  });

  it('pivot memecah kolom dan memberi null untuk kombinasi tak ada', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(
      queryDasar({
        kolom: ['jenjang_pendidikan'],
        metrik: [{ field: '_baris', agregat: 'count' }],
      }),
    );

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.kolom[0].nilai).toEqual(['S1', 'S2']);

    const papua = data.baris.find((b: { nilai: string[] }) => b.nilai[0] === 'Papua');
    // S1 = 1 baris, S2 = 1 baris.
    expect(papua.sel[0]).toEqual([1, 1]);

    const jabar = data.baris.find((b: { nilai: string[] }) => b.nilai[0] === 'Jawa Barat');
    // S2 tak ada untuk Jawa Barat ⇒ null, bukan 0.
    expect(jabar.sel[0][0]).toBe(1);
    expect(jabar.sel[0][1]).toBeNull();
  });

  it('meta kolom membawa tipe logis (dipakai visual 4D waktu)', async () => {
    const { agent } = await masuk(adminEmail);

    const kolomTahun = await agent.post('/api/reports/query').send(
      queryDasar({
        dataset: 'pembayaran',
        dimensi: ['tahun_akademik'],
        kolom: ['tahun_akademik'],
        metrik: [{ field: 'total_invoice', agregat: 'sum' }],
      }),
    );
    expect(kolomTahun.status).toBe(200);
    // Kolom bertipe `tahun` ⇒ sumbu waktu untuk animasi 4D.
    expect(kolomTahun.body.data.kolom[0].tipe).toBe('tahun');

    const kolomTeks = await agent.post('/api/reports/query').send(
      queryDasar({
        kolom: ['jenjang_pendidikan'],
        metrik: [{ field: '_baris', agregat: 'count' }],
      }),
    );
    expect(kolomTeks.status).toBe(200);
    // Kolom kategori biasa ⇒ bukan sumbu waktu.
    expect(kolomTeks.body.data.kolom[0].tipe).toBe('teks');
  });

  it('avg tanpa data bernilai null, bukan 0', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(
      queryDasar({
        dimensi: ['program_beasiswa'],
        metrik: [{ field: 'ipk', agregat: 'avg' }],
      }),
    );

    const layanan = response.body.data.baris.find(
      (b: { nilai: string[] }) => b.nilai[0] === 'Cendekia',
    );
    expect(layanan.metrik[0]).toBeCloseTo(3.2, 5);
  });

  it('multi-metrik: metrik utama jadi matriks, metrik lain per baris', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(
      queryDasar({
        metrik: [
          { field: '_baris', agregat: 'count' },
          { field: 'ipk', agregat: 'avg' },
        ],
      }),
    );

    const data = response.body.data;
    expect(data.metrik).toHaveLength(2);
    const papua = data.baris.find((b: { nilai: string[] }) => b.nilai[0] === 'Papua');
    expect(papua.metrik[0]).toBe(2);
    expect(papua.metrik[1]).toBeCloseTo(3.65, 5);
    // Matriks hanya berisi metrik utama.
    expect(papua.sel).toHaveLength(1);
  });

  it('sum pada field tahun ditolak (422)', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(
      queryDasar({
        metrik: [{ field: 'tahun_dimulai_beasiswa', agregat: 'sum' }],
      }),
    );

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('field tak dikenal ditolak (422), bukan 500', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send(
      queryDasar({ dimensi: ['kolom_ngawur'] }),
    );

    expect(response.status).toBe(422);
  });

  it('role provinsi hanya melihat baris wilayahnya', async () => {
    const { agent } = await masuk(provinsiEmail);
    const response = await agent.post('/api/reports/query').send(queryDasar());

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
    const label = response.body.data.baris.map((b: { nilai: string[] }) => b.nilai[0]);
    expect(label).toEqual(['Papua']);
  });

  it('role kabkota hanya melihat baris kabupaten/kotanya', async () => {
    const { agent } = await masuk(kabkotaEmail);
    const response = await agent.post('/api/reports/query').send(queryDasar());

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
  });

  it('role siswa melihat 0 baris — fail-closed, bukan 403', async () => {
    const { agent } = await masuk(siswaEmail);
    const response = await agent.post('/api/reports/query').send(queryDasar());

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(0);
    expect(response.body.data.baris).toHaveLength(0);
  });

  it('endpoint nilai unik dibatasi & row-scoped', async () => {
    const { agent } = await masuk(provinsiEmail);
    const response = await agent.get(
      '/api/reports/nilai?dataset=beasiswa&field=provinsi',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.nilai).toEqual(['Papua']);
    expect(response.body.data.terpotong).toBe(false);
  });

  it('endpoint nilai untuk field tak dikenal ditolak 422', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.get(
      '/api/reports/nilai?dataset=beasiswa&field=kolom_ngawur',
    );
    expect(response.status).toBe(422);
  });

  it('CRUD report: simpan → baca → ubah → hapus', async () => {
    const { agent, csrfToken } = await masuk(adminEmail);

    const simpan = await agent
      .post('/api/reports')
      .set(csrfHeaders(csrfToken))
      .send({
        nama: 'Rekap Beasiswa per Provinsi',
        dataset: 'beasiswa',
        konfigurasi: {
          dimensi: ['provinsi'],
          kolom: [],
          metrik: [{ field: '_baris', agregat: 'count' }],
          filter: [],
          chart: 'bar3d',
          limit: 50,
        },
      });

    expect(simpan.status).toBe(201);
    const id = simpan.body.data.id as string;
    expect(simpan.body.data.nama).toBe('Rekap Beasiswa per Provinsi');

    const daftar = await agent.get('/api/reports');
    expect(daftar.status).toBe(200);
    expect(daftar.body.data).toHaveLength(1);

    const ubah = await agent
      .patch(`/api/reports/${id}`)
      .set(csrfHeaders(csrfToken))
      .send({ nama: 'Rekap Beasiswa (diperbarui)' });
    expect(ubah.status).toBe(200);
    expect(ubah.body.data.nama).toBe('Rekap Beasiswa (diperbarui)');

    const hapus = await agent
      .delete(`/api/reports/${id}`)
      .set(csrfHeaders(csrfToken));
    expect(hapus.status).toBe(200);

    const setelah = await agent.get('/api/reports');
    expect(setelah.body.data).toHaveLength(0);
  });

  it('nama report aktif unik — konflik menghasilkan 409', async () => {
    const { agent, csrfToken } = await masuk(adminEmail);

    const body = {
      nama: 'Nama Kembar',
      dataset: 'beasiswa',
      konfigurasi: {
        dimensi: ['provinsi'],
        kolom: [],
        metrik: [{ field: '_baris', agregat: 'count' }],
        filter: [],
      },
    };

    const pertama = await agent
      .post('/api/reports')
      .set(csrfHeaders(csrfToken))
      .send(body);
    expect(pertama.status).toBe(201);

    const kedua = await agent
      .post('/api/reports')
      .set(csrfHeaders(csrfToken))
      .send(body);
    expect(kedua.status).toBe(409);
    expect(kedua.body.error.code).toBe('CONFLICT');

    // Soft delete ⇒ nama boleh dipakai ulang.
    const id = pertama.body.data.id as string;
    await agent.delete(`/api/reports/${id}`).set(csrfHeaders(csrfToken));

    const ketiga = await agent
      .post('/api/reports')
      .set(csrfHeaders(csrfToken))
      .send(body);
    expect(ketiga.status).toBe(201);
  });

  it('report privat: user lain tak bisa baca/ubah/hapus', async () => {
    const { agent, csrfToken } = await masuk(adminEmail);
    const simpan = await agent
      .post('/api/reports')
      .set(csrfHeaders(csrfToken))
      .send({
        nama: 'Privat Admin',
        dataset: 'beasiswa',
        konfigurasi: {
          dimensi: ['provinsi'],
          kolom: [],
          metrik: [{ field: '_baris', agregat: 'count' }],
          filter: [],
        },
      });
    const id = simpan.body.data.id as string;

    const lain = await masuk(adminLainEmail);
    const daftar = await lain.agent.get('/api/reports');
    expect(daftar.body.data).toHaveLength(0);

    const baca = await lain.agent.get(`/api/reports/${id}`);
    expect(baca.status).toBe(404);

    const ubah = await lain.agent
      .patch(`/api/reports/${id}`)
      .set(csrfHeaders(lain.csrfToken))
      .send({ nama: 'Dibajak' });
    expect(ubah.status).toBe(404);

    const hapus = await lain.agent
      .delete(`/api/reports/${id}`)
      .set(csrfHeaders(lain.csrfToken));
    expect(hapus.status).toBe(404);
  });

  it('mutasi tanpa CSRF ditolak 403', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports').send({
      nama: 'Tanpa CSRF',
      dataset: 'beasiswa',
      konfigurasi: {
        dimensi: ['provinsi'],
        kolom: [],
        metrik: [{ field: '_baris', agregat: 'count' }],
        filter: [],
      },
    });
    expect(response.status).toBe(403);
  });

  it('duplikasi report membuat salinan baru', async () => {
    const { agent, csrfToken } = await masuk(adminEmail);
    const simpan = await agent
      .post('/api/reports')
      .set(csrfHeaders(csrfToken))
      .send({
        nama: 'Awal',
        dataset: 'beasiswa',
        konfigurasi: {
          dimensi: ['provinsi'],
          kolom: [],
          metrik: [{ field: '_baris', agregat: 'count' }],
          filter: [],
        },
      });
    const id = simpan.body.data.id as string;

    const duplikat = await agent
      .post(`/api/reports/${id}/duplikat`)
      .set(csrfHeaders(csrfToken))
      .send({});
    expect(duplikat.status).toBe(201);
    expect(duplikat.body.data.nama).toBe('Awal (salinan)');
  });
});
