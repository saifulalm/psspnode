import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

/**
 * Akses fitur per siswa.
 *
 * Yang dijaga di sini: keputusan administrator per siswa tidak melebar ke
 * siswa lain, siswa tanpa centang memakai default turunan data, dan endpoint
 * modul menolak permintaan langsung ketika fitur dimatikan (bukan hanya
 * menyembunyikan menu).
 */

const PASS = 'Siswa123!';

/** Login siswa lewat jalur khusus `/api/auth/login/siswa`. */
async function loginSiswa(app: ReturnType<typeof buildApp>, email: string) {
  const agent = (await import('supertest')).default.agent(app);
  const response = await agent
    .post('/api/auth/login/siswa')
    .send({ username: email, password: PASS });
  if (response.status !== 200) {
    throw new Error(`Login siswa gagal: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return { agent, csrfToken: response.body.data.csrfToken as string };
}

/** Daftar akses efektif milik siswa yang login. */
async function aksesSendiri(agent: Awaited<ReturnType<typeof loginSiswa>>['agent']) {
  const response = await agent.get('/api/portal/akses');
  expect(response.status).toBe(200);
  return response.body.data as Array<{ fitur: string; diizinkan: boolean; diatur: boolean }>;
}

describe('Akses fitur per siswa', () => {
  let app: ReturnType<typeof buildApp>;
  let emailA: string;
  let emailB: string;
  let adminEmail: string;
  let siswaAId: number;
  let siswaBId: number;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();
    emailA = uniqueEmail('akses-a');
    emailB = uniqueEmail('akses-b');
    adminEmail = uniqueEmail('akses-admin');
    const akunA = await createUser({ email: emailA, password: PASS, roles: 'siswa', name: 'Akses A' });
    const akunB = await createUser({ email: emailB, password: PASS, roles: 'siswa', name: 'Akses B' });
    await createUser({ email: adminEmail, password: PASS, roles: 'administrator', name: 'Admin' });

    siswaAId = await createSiswa({ nama: 'Akses A', email: emailA, user_id: akunA.id, provinsi: 'Papua' });
    siswaBId = await createSiswa({ nama: 'Akses B', email: emailB, user_id: akunB.id, provinsi: 'Papua' });
    // Siswa A punya data beasiswa ⇒ default fiturnya aktif. Siswa B kosong.
    await createBeasiswa({ siswa_id: siswaAId, nama_siswa: 'Akses A', universitas: 'UNCEN' });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('tanpa centang administrator, fitur mengikuti default paritas legacy (boleh)', async () => {
    // Legacy: role `siswa` punya `list`+`view`; row-scope yang mengosongkan
    // hasilnya. Jadi "belum diatur" = boleh, bukan 403.
    const a = await loginSiswa(app, emailA);
    expect((await aksesSendiri(a.agent)).find((b) => b.fitur === 'beasiswa')).toEqual({
      fitur: 'beasiswa', diizinkan: true, diatur: false,
    });

    const b = await loginSiswa(app, emailB);
    expect((await aksesSendiri(b.agent)).find((x) => x.fitur === 'beasiswa')?.diizinkan).toBe(true);
  });

  it('indikator kekurangan data tetap membedakan siswa berdata dan tanpa data', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const daftar = await admin.agent.get('/api/akses-siswa');
    const barisA = daftar.body.data.find((row: { siswa_id: number }) => row.siswa_id === siswaAId);
    const barisB = daftar.body.data.find((row: { siswa_id: number }) => row.siswa_id === siswaBId);
    // Siswa A punya beasiswa ⇒ lebih sedikit yang kurang daripada siswa B.
    expect(barisA.kurang.length).toBeLessThan(barisB.kurang.length);
    expect(barisA.kurang).not.toContain('Profil Beasiswa');
    expect(barisB.kurang).toContain('Profil Beasiswa');
  });

  it('siswa yang fiturnya dimatikan ditolak 403 saat memanggil modulnya langsung', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    await admin.agent.put(`/api/akses-siswa/${siswaBId}`).set(csrfHeaders(admin.csrfToken))
      .send({ beasiswa: false }).expect(200);

    const b = await loginSiswa(app, emailB);
    const response = await b.agent.get('/api/beasiswa');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');

    // Dikembalikan agar test berikutnya mulai dari default.
    await admin.agent.put(`/api/akses-siswa/${siswaBId}`).set(csrfHeaders(admin.csrfToken))
      .send({ beasiswa: true }).expect(200);
  });

  it('administrator dapat memberi fitur ke satu siswa tanpa menyentuh siswa lain', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);

    const daftar = await admin.agent.get('/api/akses-siswa');
    expect(daftar.status).toBe(200);
    const barisB = daftar.body.data.find((row: { siswa_id: number }) => row.siswa_id === siswaBId);
    // Indikator kekurangan data tersedia sebagai panduan keputusan.
    expect(barisB.kurang.length).toBeGreaterThan(0);

    const simpan = await admin.agent
      .put(`/api/akses-siswa/${siswaBId}`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ beasiswa: true });
    expect(simpan.status).toBe(200);
    expect(simpan.body.data.find((row: { fitur: string }) => row.fitur === 'beasiswa')).toEqual({
      fitur: 'beasiswa',
      diizinkan: true,
      diatur: true,
    });

    // Siswa B kini boleh; siswa A tidak berubah.
    const b = await loginSiswa(app, emailB);
    expect((await aksesSendiri(b.agent)).find((r) => r.fitur === 'beasiswa')).toEqual({
      fitur: 'beasiswa',
      diizinkan: true,
      diatur: true,
    });
    const a = await loginSiswa(app, emailA);
    expect((await aksesSendiri(a.agent)).find((r) => r.fitur === 'beasiswa')?.diatur).toBe(false);
  });

  it('mematikan fitur satu siswa tidak menyentuh siswa lain', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    await admin.agent.put(`/api/akses-siswa/${siswaBId}`).set(csrfHeaders(admin.csrfToken))
      .send({ dokumen: false }).expect(200);

    // Siswa B: dokumen mati. Siswa A: dokumen tetap default (boleh).
    const b = await loginSiswa(app, emailB);
    expect((await aksesSendiri(b.agent)).find((x) => x.fitur === 'dokumen')).toEqual({
      fitur: 'dokumen', diizinkan: false, diatur: true,
    });
    expect((await b.agent.get('/api/dokumen')).status).toBe(403);

    const a = await loginSiswa(app, emailA);
    expect((await aksesSendiri(a.agent)).find((x) => x.fitur === 'dokumen')).toEqual({
      fitur: 'dokumen', diizinkan: true, diatur: false,
    });
    expect((await a.agent.get('/api/dokumen')).status).toBe(200);
  });

  it('centang administrator menang atas default — fitur bisa dimatikan walau datanya ada', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    await admin.agent
      .put(`/api/akses-siswa/${siswaAId}`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ beasiswa: false })
      .expect(200);

    const a = await loginSiswa(app, emailA);
    expect((await aksesSendiri(a.agent)).find((r) => r.fitur === 'beasiswa')).toEqual({
      fitur: 'beasiswa',
      diizinkan: false,
      diatur: true,
    });
    expect((await a.agent.get('/api/beasiswa')).status).toBe(403);

    // Dikembalikan agar tidak mengganggu test berikutnya.
    await admin.agent
      .put(`/api/akses-siswa/${siswaAId}`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ beasiswa: true })
      .expect(200);
    expect((await a.agent.get('/api/beasiswa')).status).toBe(200);
  });

  it('siswa tidak boleh mengubah aksesnya sendiri, dan mutasi butuh CSRF', async () => {
    const b = await loginSiswa(app, emailB);
    expect((await b.agent.get('/api/akses-siswa')).status).toBe(403);

    const tanpaCsrf = await b.agent.put(`/api/akses-siswa/${siswaBId}`).send({ dokumen: true });
    expect(tanpaCsrf.status).toBe(403);

    const admin = await loginAgent(app, adminEmail, PASS);
    const tanpaCsrfAdmin = await admin.agent
      .put(`/api/akses-siswa/${siswaBId}`)
      .send({ dokumen: true });
    expect(tanpaCsrfAdmin.status).toBe(403);
    expect(tanpaCsrfAdmin.body.error.code).toBe('INVALID_CSRF_TOKEN');
  });

  it('perubahan akses tercatat pada audit_log dan app_logs', async () => {
    const audit = await prisma.auditLog.findMany({
      where: { table_name: 'siswa_akses' },
      orderBy: { id: 'desc' },
    });
    expect(audit.length).toBeGreaterThan(0);
    expect(audit[0].record_id).toBeTruthy();

    const log = await prisma.appLogs.findMany({
      where: { table_name: 'siswa_akses' },
      orderBy: { id: 'desc' },
    });
    expect(log.length).toBeGreaterThan(0);
  });

  it('siswa yang belum tertaut ke baris siswa tidak melihat fitur apa pun', async () => {
    const email = uniqueEmail('akses-tanpa-siswa');
    await createUser({ email, password: PASS, roles: 'siswa', name: 'Tanpa Baris' });
    const sesi = await loginSiswa(app, email);
    expect(await aksesSendiri(sesi.agent)).toEqual([]);
    // Tak ada centang, jadi ikut default legacy — row-scope yang mengosongkan.
    expect((await sesi.agent.get('/api/beasiswa')).status).toBe(200);
  });

  it('daftar akses siswa berpaginasi & bisa difilter', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/akses-siswa?page=1&limit=1');
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeLessThanOrEqual(1);
    expect(response.body.meta.total).toBeGreaterThan(0);
    expect(response.body.meta.limit).toBe(1);

    // Pencarian narrowed the list.
    const cari = await admin.agent.get('/api/akses-siswa?cari=Akses%20A');
    expect(cari.status).toBe(200);
    expect(cari.body.data.length).toBeGreaterThan(0);
    expect(cari.body.data[0].nama).toContain('Akses A');

    // Filter status "dimatikan" mengembalikan siswa yang fiturnya dimatikan.
    const dimatikan = await admin.agent.get('/api/akses-siswa?status=dimatikan');
    expect(dimatikan.status).toBe(200);
    for (const baris of dimatikan.body.data as Array<{ jumlah_dimatikan: number }>) {
      expect(baris.jumlah_dimatikan).toBeGreaterThan(0);
    }
  });

  it('ringkasan Akses Siswa hanya untuk administrator', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/akses-siswa/ringkasan');
    expect(response.status).toBe(200);
    expect(response.body.data.total_siswa).toBeGreaterThan(0);

    const siswa = await loginSiswa(app, emailA);
    expect((await siswa.agent.get('/api/akses-siswa/ringkasan')).status).toBe(403);
  });

  it('baris Akses Siswa memuat rekap data & indikator', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/akses-siswa?cari=Akses%20A');
    const baris = response.body.data[0];
    //-fields rekap data.
    expect(baris.jumlah_beasiswa).toBe(1);
    expect(baris.punya_akun).toBe(true);
    expect(baris.nik === null || typeof baris.nik === 'string').toBe(true);
  });
});
