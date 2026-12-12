import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Kontrak endpoint analytics dashboard:
 * - endpoint butuh login (401 tanpa session),
 * - angka & sebaran dibatasi row-scope user,
 * - filter UI bersifat AND dengan row-scope (tak pernah memperluas).
 */
describe('Dashboard analytics API', () => {
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');
  const kabEmail = uniqueEmail('kab');
  const siswaEmail = uniqueEmail('siswa');
  const kemendagriEmail = uniqueEmail('kemendagri');
  const provTanpaWilayahEmail = uniqueEmail('prov-null');
  const multiRoleEmail = uniqueEmail('multi');
  const PASS = 'Admin123!';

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
    await createUser({
      email: kabEmail,
      password: PASS,
      roles: 'kabkota',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    // 3 siswa Papua (2 Aktif, 1 Wisuda) + 2 siswa Jawa Barat.
    for (let i = 1; i <= 3; i += 1) {
      const siswaId = await createSiswa({
        nama: `Siswa Papua ${i}`,
        email: uniqueEmail('papua'),
        provinsi: 'Papua',
        kabkota: 'Jayapura',
      });
      await createBeasiswa({
        siswa_id: siswaId,
        nama_siswa: `Siswa Papua ${i}`,
        provinsi: 'Papua',
        status_siswa: i <= 2 ? 'Aktif' : 'Wisuda',
        status_beasiswa: 'Aktif',
        jenjang_pendidikan: 'S1',
        ipk: 3.5,
        biaya_pendidikan: 25000000,
        realisasi_biayapendidikan: 20000000,
      });
    }

    for (let i = 1; i <= 2; i += 1) {
      const siswaId = await createSiswa({
        nama: `Siswa Jawa Barat ${i}`,
        email: uniqueEmail('jabar'),
        provinsi: 'Jawa Barat',
        kabkota: 'Bandung',
      });
      await createBeasiswa({
        siswa_id: siswaId,
        nama_siswa: `Siswa Jawa Barat ${i}`,
        provinsi: 'Jawa Barat',
        status_siswa: 'Aktif',
        status_beasiswa: 'Arsip',
        jenjang_pendidikan: 'S2',
        ipk: 3.8,
        biaya_pendidikan: 30000000,
        realisasi_biayapendidikan: 30000000,
      });
    }
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menolak akses tanpa login (F5)', async () => {
    const response = await request(app).get('/api/dashboard/analytics');

    expect(response.status).toBe(401);
  });

  it('role `siswa` boleh accessing dashboard tapi data-nya kosong (F23/R14)', async () => {
    // Legacy: `HomeController::index()` TIDAK menolak role mana pun (halaman
    // `home` ada di `EXCLUDE_PAGE_CHECK`). Role `siswa` hanya mendapat
    // kotak kosong karena `home/index.php` tak menyisipkan iframe Zoho
    // untuknya.
    //
    // Node versi lama membalas 403 → role `siswa` login → diarahkan ke `/`
    // → halaman kosong tanpa shell/sidebar dan tanpa jalan keluar.
    //
    // Kontrak R14: endpoint membalas 200, tapi agregatnya 0 baris karena
    // row-scope fail-closed (legacy CASE tanpa ELSE → NULL → 0 baris).
    await createUser({ email: siswaEmail, password: PASS, roles: 'siswa' });

    const { agent } = await loginAgent(app, siswaEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    // Tidak boleh membocorkan agregat global lintas provinsi.
    expect(response.body.data.totalSiswa).toBe(0);
    expect(response.body.data.totalBeasiswa).toBe(0);
    expect(response.body.data.perProvinsi).toEqual([]);
  });

  it('mengizinkan role_with_dashboard_access membaca analytics (F23)', async () => {
    // Role `kemendagri` juga punya akses dashboard (paritas legacy).
    await createUser({ email: kemendagriEmail, password: PASS, roles: 'kemendagri' });

    const { agent } = await loginAgent(app, kemendagriEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(5);
  });

  it('role dengan wilayah NULL melihat 0 baris, bukan semua (F24)', async () => {
    // Legacy memakai `CASE WHEN ... END` TANPA ELSE → role `provinsi` dengan
    // wilayah NULL menghasilkan predicate NULL → 0 baris (fail-closed).
    // Implementasi baru harus berperilaku sama.
    await createUser({
      email: provTanpaWilayahEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: null,
      kabkota: null,
    });

    const { agent } = await loginAgent(app, provTanpaWilayahEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(0);
    expect(response.body.data.totalBeasiswa).toBe(0);
    expect(response.body.data.perProvinsi).toEqual([]);
  });

  it('role multi-role gagal closed — tak melihat data global (F24)', async () => {
    // `users.roles` adalah String tunggal di legacy (UI `<select>`), tapi
    // nilainya secara skema bisa memuat koma. Legacy: `CASE WHEN` tanpa ELSE
    // → 0 baris.
    //
    // Kontrak R14: endpoint membalas 200 (dashboard legacy tak menolak
    // role mana pun), tapi agregatnya 0 baris karena role `'provinsi,kemendagri'`
    // tak tercakup CASE legacy → fail-closed.
    await createUser({
      email: multiRoleEmail,
      password: PASS,
      roles: 'provinsi,kemendagri',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    const { agent } = await loginAgent(app, multiRoleEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(0);
    expect(response.body.data.totalBeasiswa).toBe(0);
  });

  it('administrator melihat seluruh data (F6)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(5);
    expect(response.body.data.totalBeasiswa).toBe(5);
    const provinsi = response.body.data.perProvinsi.map((r: { provinsi: string }) => r.provinsi);
    expect(provinsi).toContain('Papua');
    expect(provinsi).toContain('Jawa Barat');
  });

  it('role provinsi hanya melihat wilayahnya sendiri (F6)', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(3);
    const provinsi = response.body.data.perProvinsi.map((r: { provinsi: string }) => r.provinsi);
    expect(provinsi).toEqual(['Papua']);
    expect(provinsi).not.toContain('Jawa Barat');
  });

  it('role kabkota hanya melihat kabkotanya sendiri (F8)', async () => {
    const { agent } = await loginAgent(app, kabEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(3);
  });

  it('filter provinsi di luar wilayah menghasilkan hasil kosong, bukan error (F7)', async () => {
    const { agent } = await loginAgent(app, provEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics?provinsi=Jawa%20Barat');

    expect(response.status).toBe(200);
    expect(response.body.data.totalSiswa).toBe(0);
    expect(response.body.data.totalBeasiswa).toBe(0);
    expect(response.body.data.perProvinsi).toEqual([]);
  });

  it('filter provinsi memakai relasi siswa, bukan kolom stale (F20)', async () => {
    // Baris beasiswa dengan kolom `provinsi` STALE (berbeda dari
    // `siswa.provinsi`). Kolom itu diisi dari input klien, jadi bisa kosong
    // atau tertinggal setelah siswa dipindah. Row-scope legacy memakai
    // RELASI `siswa` — filter harus konsisten dengan itu, kalau tidak
    // totalSiswa ≠ totalBeasiswa untuk filter yang sama.
    const siswaId = await createSiswa({
      nama: 'Siswa Stale Provinsi',
      email: uniqueEmail('stale'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: 'Siswa Stale Provinsi',
      // Kolom stale: berbeda dari `siswa.provinsi` ('Papua').
      provinsi: 'Maluku',
      status_siswa: 'Aktif',
      status_beasiswa: 'Aktif',
    });

    const { agent } = await loginAgent(app, provEmail, PASS);

    // Filter "Papua" harus menemukan baris ini — karena row-scope & filter
    // sama-sama memakai relasi `siswa`.
    const paprika = await agent.get('/api/dashboard/analytics?provinsi=Papua');

    expect(paprika.status).toBe(200);
    expect(paprika.body.data.totalBeasiswa).toBe(4);
    // Total siswa & beasiswa harus konsisten untuk filter yang sama.
    expect(paprika.body.data.totalSiswa).toBe(paprika.body.data.totalBeasiswa);

    // Filter "Maluku" TIDAK boleh menemukan baris milik Papua.
    const maluku = await agent.get('/api/dashboard/analytics?provinsi=Maluku');

    expect(maluku.status).toBe(200);
    expect(maluku.body.data.totalBeasiswa).toBe(0);
    expect(maluku.body.data.totalSiswa).toBe(0);

    // Bersihkan baris uji supaya test lain tak terpengaruh.
    await prisma.beasiswa.deleteMany({ where: { nama_siswa: 'Siswa Stale Provinsi' } });
    await prisma.siswa.deleteMany({ where: { id: siswaId } });
  });

  it('filter status_siswa mempersempit seluruh agregasi (F9)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics?status_siswa=Aktif');

    expect(response.status).toBe(200);
    expect(response.body.data.totalBeasiswa).toBe(4);
    const status = response.body.data.perStatusSiswa.map((r: { status_siswa: string }) => r.status_siswa);
    expect(status).toEqual(['Aktif']);
  });

  it('menghitung rerata IPK, total biaya dan realisasi (F9)', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.get('/api/dashboard/analytics');

    expect(response.status).toBe(200);
    // 3 siswa ipk 3.5 (total 10.5) + 2 siswa ipk 3.8 (total 7.6) = 18.1 / 5 = 3.62
    expect(response.body.data.rerataIpk).toBeCloseTo(3.62, 2);
    // 3 * 25jt + 2 * 30jt = 135jt
    expect(response.body.data.totalBiaya).toBe(135000000);
    // 3 * 20jt + 2 * 30jt = 120jt
    expect(response.body.data.totalRealisasi).toBe(120000000);
  });

  describe('drill-down detail (panel provinsi)', () => {
    it('mengembalikan baris + facet irisan yang sama dengan angka grafik', async () => {
      const { agent } = await loginAgent(app, adminEmail, PASS);

      const response = await agent.get(
        '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua',
      );

      expect(response.status).toBe(200);
      const data = response.body.data;
      expect(data.total).toBe(3);
      expect(data.tersaring).toBe(3);
      expect(data.baris).toHaveLength(3);
      expect(data.dibatasi).toBe(false);
      expect(data.facet.jenjang).toEqual([{ nilai: 'S1', total: 3 }]);
      expect(data.facet.statusBeasiswa).toEqual([{ nilai: 'Aktif', total: 3 }]);
      const statusSiswa = Object.fromEntries(
        data.facet.statusSiswa.map((f: { nilai: string; total: number }) => [f.nilai, f.total]),
      );
      expect(statusSiswa).toEqual({ Aktif: 2, Wisuda: 1 });
    });

    it('mencari nama tanpa mengubah facet irisan', async () => {
      const { agent } = await loginAgent(app, adminEmail, PASS);

      const response = await agent.get(
        '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&q=Papua%203',
      );

      expect(response.status).toBe(200);
      expect(response.body.data.total).toBe(3);
      expect(response.body.data.tersaring).toBe(1);
      expect(response.body.data.baris).toHaveLength(1);
      expect(response.body.data.baris[0].nama).toBe('Siswa Papua 3');
      // Facet tetap dihitung dari irisan penuh (bukan hasil pencarian).
      expect(response.body.data.facet.jenjang[0].total).toBe(3);
    });

    it('pencarian tanpa hasil membalas daftar kosong, bukan error', async () => {
      const { agent } = await loginAgent(app, adminEmail, PASS);

      const response = await agent.get(
        '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&q=tidakadayangcocok',
      );

      expect(response.status).toBe(200);
      expect(response.body.data.tersaring).toBe(0);
      expect(response.body.data.baris).toEqual([]);
      expect(response.body.data.dibatasi).toBe(false);
    });

    it('offset + limit memotong halaman dan menandai sisa baris', async () => {
      const { agent } = await loginAgent(app, adminEmail, PASS);

      const response = await agent.get(
        '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&limit=1&offset=1',
      );

      expect(response.status).toBe(200);
      expect(response.body.data.baris).toHaveLength(1);
      expect(response.body.data.baris[0].nama).toBe('Siswa Papua 2');
      expect(response.body.data.dibatasi).toBe(true);
    });

    it('chip facet menyaring baris tanpa mengubah total irisan', async () => {
      const { agent } = await loginAgent(app, adminEmail, PASS);

      const response = await agent.get(
        '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Papua&f_status_siswa=Wisuda',
      );

      expect(response.status).toBe(200);
      expect(response.body.data.total).toBe(3);
      expect(response.body.data.tersaring).toBe(1);
      expect(response.body.data.baris[0].statusSiswa).toBe('Wisuda');
    });

    it('row-scope tetap berlaku pada drill-down role provinsi', async () => {
      const { agent } = await loginAgent(app, provEmail, PASS);

      const response = await agent.get(
        '/api/dashboard/analytics/detail?dimensi=provinsi&nilai=Jawa%20Barat',
      );

      expect(response.status).toBe(200);
      expect(response.body.data.total).toBe(0);
      expect(response.body.data.baris).toEqual([]);
    });
  });
});
