import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import {
  createBeasiswa,
  createSiswa,
  createUser,
  resetDatabase,
  uniqueEmail,
} from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak engine RELASI Report Center (R27).
 *
 * Jebakan yang dijaga:
 * 1. Dimensi dari tabel **naik** (`siswa.provinsi`) terbaca dari relasi,
 *    bukan snapshot `beasiswa.provinsi`.
 * 2. Metrik dari tabel **anak** (`siswa.pembayaran.total_invoice`)
 *    diagregasi di level baris anak (sum benar), bukan per baris sumber.
 * 3. Field sisi `anak` DITOLAK sebagai dimensi (422) — grain pivot tak
 *    boleh berubah.
 * 4. Join by name (katalog) mencocokkan nama ternormalisasi
 *    (kapitalisasi + spasi ganda diabaikan).
 * 5. Row-scope tetap fail-closed di jalur relasi: role `provinsi` hanya
 *    lihat wilayahnya, role `siswa` → 0 baris.
 * 6. Alamat field tak dikenal ⇒ 422, bukan 500.
 */
describe('Report Center — engine relasi (R27)', () => {
  const PASS = 'Admin123!';
  const adminEmail = uniqueEmail('admin-r27');
  const provinsiEmail = uniqueEmail('prov-r27');
  const siswaEmail = uniqueEmail('siswa-r27');

  let app: ReturnType<typeof buildApp>;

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
    await createUser({ email: siswaEmail, password: PASS, roles: 'siswa' });

    // Katalog universitas untuk join by name.
    await prisma.universitas.create({
      data: {
        nama_universitas: 'Universitas Cendekia',
        status_universitas: 'A',
        negara: 'Indonesia',
      },
    });

    const siswaPapua = await createSiswa({
      nama: 'Siswa R27 Papua',
      email: uniqueEmail('siswa-r27-papua'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
      jkelamin: 'Pria',
    });
    await createBeasiswa({
      siswa_id: siswaPapua,
      nama_siswa: 'Siswa R27 Papua',
      provinsi: 'Provinsi Papua', // snapshot basi
      universitas: 'Universitas  Cendekia', // kapitalisasi + spasi ganda
      ipk: 3.5,
    });

    // Dua baris pembayaran untuk siswa sama → metrik anak harus jumlahkan.
    await prisma.pembayaran.create({
      data: {
        siswa_id: BigInt(siswaPapua),
        nama_siswa: 'Siswa R27 Papua',
        total_invoice: 1_000_000,
        tahun_akademik: 2024,
        semester: 'Ganjil',
        aktif_record: true,
      },
    });
    await prisma.pembayaran.create({
      data: {
        siswa_id: BigInt(siswaPapua),
        nama_siswa: 'Siswa R27 Papua',
        total_invoice: 500_000,
        tahun_akademik: 2025,
        semester: 'Genap',
        aktif_record: true,
      },
    });

    const siswaJabar = await createSiswa({
      nama: 'Siswa R27 Jabar',
      email: uniqueEmail('siswa-r27-jabar'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
      jkelamin: 'Wanita',
    });
    await createBeasiswa({
      siswa_id: siswaJabar,
      nama_siswa: 'Siswa R27 Jabar',
      provinsi: 'Jawa Barat',
      ipk: 3.2,
    });
  });

  afterAll(async () => {
    await prisma.reportConfig.deleteMany();
    await prisma.$disconnect();
  });

  async function masuk(email: string) {
    return loginAgent(app, email, PASS);
  }

  it('dimensi relasi naik terbaca dari tabel siswa, bukan snapshot', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.provinsi'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });

    expect(response.status).toBe(200);
    const baris = response.body.data.baris as {
      nilai: string[];
      metrik: number[];
    }[];
    const papua = baris.find((b) => b.nilai[0] === 'Papua');
    expect(papua).toBeDefined();
    expect(papua!.metrik[0]).toBe(1);
    // Snapshot "Provinsi Papua" tak boleh muncul sebagai label.
    expect(baris.map((b) => b.nilai[0])).not.toContain('Provinsi Papua');
  });

  it('metrik relasi anak dijumlahkan di level baris anak', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.provinsi'],
      kolom: [],
      metrik: [{ field: 'siswa.pembayaran.total_invoice', agregat: 'sum' }],
      filter: [],
    });

    expect(response.status).toBe(200);
    const baris = response.body.data.baris as {
      nilai: string[];
      metrik: (number | null)[];
    }[];
    const papua = baris.find((b) => b.nilai[0] === 'Papua');
    expect(papua!.metrik[0]).toBe(1_500_000);
  });

  it('field sisi anak ditolak sebagai dimensi (422)', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.pembayaran.status_pembayaran'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });

    expect(response.status).toBe(422);
  });

  it('join by name katalog mencocokkan nama ternormalisasi', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['katalog.negara'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });

    expect(response.status).toBe(200);
    const baris = response.body.data.baris as {
      nilai: string[];
      metrik: number[];
    }[];
    const indonesia = baris.find((b) => b.nilai[0] === 'Indonesia');
    expect(indonesia).toBeDefined();
    expect(indonesia!.metrik[0]).toBe(1);
  });

  it('metrik anak tak terhitung ganda saat satu siswa punya 2 baris beasiswa', async () => {
    const { agent } = await masuk(adminEmail);

    // Dua baris beasiswa untuk siswa yang sama → pembayaran harus dihitung
    // SATU KALI (grain = baris anak, bukan baris sumber).
    const siswaGanda = await createSiswa({
      nama: 'Siswa R27 Ganda',
      email: uniqueEmail('siswa-r27-ganda'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
      jkelamin: 'Pria',
    });
    await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaGanda),
        nama_siswa: 'Siswa R27 Ganda',
        provinsi: 'Papua',
        ipk: 3.1,
      },
    });
    await prisma.beasiswa.create({
      data: {
        siswa_id: BigInt(siswaGanda),
        nama_siswa: 'Siswa R27 Ganda',
        provinsi: 'Papua',
        ipk: 3.2,
      },
    });
    await prisma.pembayaran.create({
      data: {
        siswa_id: BigInt(siswaGanda),
        nama_siswa: 'Siswa R27 Ganda',
        total_invoice: 250_000,
        tahun_akademik: 2025,
        semester: 'Ganjil',
        aktif_record: true,
      },
    });

    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['jenjang_pendidikan'],
      kolom: [],
      metrik: [{ field: 'siswa.pembayaran.total_invoice', agregat: 'sum' }],
      filter: [{ field: 'ipk', op: 'gte', value: 3.1 }],
    });

    expect(response.status).toBe(200);
    const baris = response.body.data.baris as {
      nilai: string[];
      metrik: (number | null)[];
    }[];
    // 1.500.000 (Papua) + 250.000 (ganda, dihitung SATU KALI) = 1.750.000.
    // Tanpa dedupe baris anak: 1.500.000 + 250.000 terhitung 2× = 3.500.000.
    const total = baris.reduce((jumlah, b) => jumlah + Number(b.metrik[0] ?? 0), 0);
    expect(total).toBe(1_750_000);
  });

  it('filter pada field relasi memakai where bersarang', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.provinsi'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [{ field: 'siswa.provinsi', op: 'eq', value: 'Papua' }],
    });

    expect(response.status).toBe(200);
    const baris = response.body.data.baris as { nilai: string[] }[];
    expect(baris).toHaveLength(1);
    expect(baris[0].nilai[0]).toBe('Papua');
  });

  it('row-scope fail-closed pada jalur relasi', async () => {
    const { agent: agentProvinsi } = await masuk(provinsiEmail);
    const responseProvinsi = await agentProvinsi.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.provinsi'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });
    expect(responseProvinsi.status).toBe(200);
    const barisProvinsi = responseProvinsi.body.data.baris as {
      nilai: string[];
      metrik: number[];
    }[];
    expect(barisProvinsi.map((b) => b.nilai[0])).toEqual(['Papua']);

    // Role siswa ⇒ 0 baris (bukan 403).
    const { agent: agentSiswa } = await masuk(siswaEmail);
    const responseSiswa = await agentSiswa.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.provinsi'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });
    expect(responseSiswa.status).toBe(200);
    expect(responseSiswa.body.data.baris).toHaveLength(0);
  });

  it('nilai unik pada field relasi (naik & anak) terbaca', async () => {
    const { agent } = await masuk(adminEmail);

    const naik = await agent.get('/api/reports/nilai').query({
      dataset: 'beasiswa',
      field: 'siswa.provinsi',
    });
    expect(naik.status).toBe(200);
    expect(naik.body.data.nilai).toContain('Papua');

    // Sisi anak ⇒ nilai diambil per baris anak (bukan per baris sumber).
    const anak = await agent.get('/api/reports/nilai').query({
      dataset: 'beasiswa',
      field: 'siswa.pembayaran.total_invoice',
    });
    expect(anak.status).toBe(200);
    expect(anak.body.data.nilai).toEqual(
      expect.arrayContaining(['1000000', '500000']),
    );
  });

  it('alamat relasi tak dikenal ⇒ 422', async () => {
    const { agent } = await masuk(adminEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'beasiswa',
      dimensi: ['siswa.tabel_hantu'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });

    expect(response.status).toBe(422);
  });

  it('dataset referensi (katalog) terbaca semua role login', async () => {
    const { agent } = await masuk(siswaEmail);
    const response = await agent.post('/api/reports/query').send({
      dataset: 'universitas',
      dimensi: ['negara'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    });

    expect(response.status).toBe(200);
    expect(
      (response.body.data.baris as unknown[]).length,
    ).toBeGreaterThan(0);
  });

  it('dataset users tak pernah membocorkan PII', async () => {
    const { agent } = await masuk(adminEmail);
    const skema = await agent.get('/api/reports/datasets');
    const daftar = skema.body.data as {
      kunci: string;
      dimensi: { field: string }[];
      filter: { field: string }[];
    }[];
    const users = daftar.find((d) => d.kunci === 'users');
    expect(users).toBeDefined();
    const semuaField = [
      ...users!.dimensi.map((f) => f.field),
      ...users!.filter.map((f) => f.field),
    ];
    for (const pii of [
      'password',
      'email',
      'phone',
      'name',
      'login_session_key',
      'password_reset_key',
      'profile_photo',
    ]) {
      expect(semuaField, `PII ${pii}`).not.toContain(pii);
    }
  });
});
