import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Row-scope FAIL-CLOSED untuk role yang tak tercakup CASE legacy.
 *
 * Legacy `SiswaController` / `BeasiswaController` / `DokumenController` /
 * `PembayaranController` semuanya memakai:
 *
 * ```sql
 * WHERE (CASE WHEN 'Administrator' ='<role>' THEN 1=1
 *              WHEN 'Kemendagri'  ='<role>' THEN 1=1
 *              WHEN 'Provinsi'    ='<role>' THEN siswa.provinsi = (...)
 *              WHEN 'KabKota'     ='<role>' THEN siswa.kabkota  = (...) END)
 * ```
 *
 * CASE itu **tanpa ELSE** ⇒ role yang tak terlisted menghasilkan NULL ⇒
 * predicate tak pernah TRUE ⇒ **0 baris**.
 *
 * `PDODb::where()` memancarkan string CASE itu apa adanya (tanpa binding
 * parameter), jadi MySQL benar-benar mengeksekusinya. Sudah diverifikasi
 * empiris di MySQL 8.4.3 (DB `pssp_render`): role `siswa` → 0 baris,
 * `administrator` → semua baris.
 *
 * Implementasi Node versi lama memberi 1=1 untuk role `siswa`, sehingga
 * role tersebut membaca SELURUH data peserta lintas provinsi — kebocoran.
 * Test ini mengunci perilaku fail-closed yang benar.
 */
describe('Row-scope fail-closed untuk role di luar CASE legacy', () => {
  const adminEmail = uniqueEmail('admin');
  const siswaEmail = uniqueEmail('siswa');
  const provinsiEmail = uniqueEmail('prov');
  const PASS = 'Admin123!';

  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({
      email: siswaEmail,
      password: PASS,
      roles: 'siswa',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    await createUser({
      email: provinsiEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    // 3 siswa: 2 Papua (1 Nietzsche, 1 Wittgenstein — biar self-scope bisa
    // diuji) + 1 Jawa Barat.
    const papuaA = await createSiswa({
      nama: 'Siswa Papua A',
      email: 'fc-papua-a@pssp.test',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    const papuaB = await createSiswa({
      nama: 'Siswa Papua B',
      email: 'fc-papua-b@pssp.test',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    const jabar = await createSiswa({
      nama: 'Siswa Jawa Barat',
      email: 'fc-jabar@pssp.test',
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });

    for (const [id, nama] of [
      [papuaA, 'Siswa Papua A'],
      [papuaB, 'Siswa Papua B'],
      [jabar, 'Siswa Jawa Barat'],
    ] as const) {
      await createBeasiswa({
        siswa_id: id,
        nama_siswa: nama,
        provinsi: nama.includes('Papua') ? 'Papua' : 'Jawa Barat',
        status_siswa: 'Aktif',
        status_beasiswa: 'Aktif',
      });
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('role `siswa` melihat 0 baris pada /api/siswa', async () => {
    const { agent } = await loginAgent(app, siswaEmail, PASS);
    const response = await agent.get('/api/siswa');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
    expect(response.body.meta.total).toBe(0);
  });

  it('role `siswa` melihat 0 baris pada /api/beasiswa', async () => {
    const { agent } = await loginAgent(app, siswaEmail, PASS);
    const response = await agent.get('/api/beasiswa');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
    expect(response.body.meta.total).toBe(0);
  });

  it('role `siswa` melihat 0 baris pada /api/pembayaran', async () => {
    const { agent } = await loginAgent(app, siswaEmail, PASS);
    const response = await agent.get('/api/pembayaran');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
    expect(response.body.meta.total).toBe(0);
  });

  it('role `siswa` melihat 0 baris pada dashboard (tak bocor agregat global)', async () => {
    const { agent } = await loginAgent(app, siswaEmail, PASS);

    const stats = await agent.get('/api/dashboard/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalSiswa).toBe(0);
    expect(stats.body.data.totalBeasiswa).toBe(0);

    const analytics = await agent.get('/api/dashboard/analytics');
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totalSiswa).toBe(0);
    expect(analytics.body.data.perProvinsi).toEqual([]);
  });

  it('role `siswa` boleh login & halaman utama membalas 200 (bukan 403)', async () => {
    // Legacy `HomeController::index()` tak menolak role mana pun.
    // Node versi lama membalas 403 → shell tak pernah tampil.
    const { agent } = await loginAgent(app, siswaEmail, PASS);
    const response = await agent.get('/api/dashboard/stats');

    expect(response.status).toBe(200);
  });

  it('administrator tetap melihat seluruh data', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const siswa = await agent.get('/api/siswa');
    expect(siswa.body.meta.total).toBe(3);

    const beasiswa = await agent.get('/api/beasiswa');
    expect(beasiswa.body.meta.total).toBe(3);
  });

  it('role `provinsi` tetap melihat hanya baris wilahnya', async () => {
    const { agent } = await loginAgent(app, provinsiEmail, PASS);

    const siswa = await agent.get('/api/siswa');
    expect(siswa.status).toBe(200);
    expect(siswa.body.meta.total).toBe(2);
    // Tak ada baris dari Jawa Barat.
    expect(
      siswa.body.data.every((row: { provinsi: string }) => row.provinsi === 'Papua'),
    ).toBe(true);
  });

  it('role `siswa` tak bisa mutasi baris milik wilayah lain', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const dibuat = await admin.agent
      .post('/api/siswa')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ nama: 'Siswa Target', email: 'fc-target@pssp.test', provinsi: 'Papua' });

    expect(dibuat.status).toBe(201);
    const targetId = dibuat.body.data.id;

    const { agent } = await loginAgent(app, siswaEmail, PASS);
    const update = await agent
      .patch(`/api/siswa/${targetId}`)
      .set('X-CSRF-Token', (await loginAgent(app, siswaEmail, PASS)).csrfToken)
      .send({ nama: 'Diretas' });

    // Di luar row-scope → 404 (bukan 403, supaya tak membocorkan keberadaan).
    expect([403, 404]).toContain(update.status);

    // Data tak berubah.
    const setelah = await prisma.siswa.findUnique({ where: { id: BigInt(targetId) } });
    expect(setelah?.nama).toBe('Siswa Target');
  });
});
