import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

const PASS = 'Siswa123!';

/** Login siswa lewat jalur khusus `/api/auth/login/siswa`. */
async function loginSiswa(app: ReturnType<typeof buildApp>, email: string) {
  const agent = (await import('supertest')).default.agent(app);
  const response = await agent.post('/api/auth/login/siswa').send({ username: email, password: PASS });
  if (response.status !== 200) throw new Error(`Login siswa gagal: ${response.status} ${JSON.stringify(response.body)}`);
  return { agent, csrfToken: response.body.data.csrfToken as string };
}

describe('Forum siswa lintas provinsi', () => {
  let app: ReturnType<typeof buildApp>;
  let siswaA: string;
  let siswaB: string;
  let adminEmail: string;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();
    siswaA = uniqueEmail('forum-a');
    siswaB = uniqueEmail('forum-b');
    adminEmail = uniqueEmail('forum-admin');
    const akunA = await createUser({ email: siswaA, password: PASS, roles: 'siswa', name: 'Siswa A' });
    const akunB = await createUser({ email: siswaB, password: PASS, roles: 'siswa', name: 'Siswa B' });
    await createUser({ email: adminEmail, password: PASS, roles: 'administrator', name: 'Admin PSSP' });
    await createSiswa({ nama: 'Siswa A', email: siswaA, user_id: akunA.id, provinsi: 'Papua' });
    await createSiswa({ nama: 'Siswa B', email: siswaB, user_id: akunB.id, provinsi: 'Jawa Barat' });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('dua siswa berbeda provinsi melihat topik yang sama', async () => {
    const a = await loginSiswa(app, siswaA);
    const buat = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Beasiswa 2027', isi: 'Kapan pendaftaran dibuka?' });
    expect(buat.status).toBe(201);
    const topikId = buat.body.data.id;

    const b = await loginSiswa(app, siswaB);
    const daftar = await b.agent.get('/api/forum/topik');
    expect(daftar.status).toBe(200);
    expect(daftar.body.data.items.map((t: { id: string }) => t.id)).toContain(topikId);
  });

  it('pengunjung tanpa sesi ditolak 401 dan role lain 403', async () => {
    const agent = (await import('supertest')).default.agent(app);
    expect((await agent.get('/api/forum/topik')).status).toBe(401);

    const email = uniqueEmail('forum-petugas');
    await createUser({ email, password: PASS, roles: 'provinsi' });
    const petugas = await loginAgent(app, email, PASS);
    expect((await petugas.agent.get('/api/forum/topik')).status).toBe(403);
  });

  it('siswa boleh membalas topik, administrator tidak boleh menulis', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik balasan', isi: 'Isi' });
    const id = topik.body.data.id;

    const b = await loginSiswa(app, siswaB);
    const balasan = await b.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(b.csrfToken)).send({ isi: 'Boleh juga?' });
    expect(balasan.status).toBe(201);

    const admin = await loginAgent(app, adminEmail, PASS);
    const tolak = await admin.agent.post('/api/forum/topik').set(csrfHeaders(admin.csrfToken)).send({ judul: 'Topik admin', isi: 'Isi' });
    expect(tolak.status).toBe(403);
    const tolakBalasan = await admin.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(admin.csrfToken)).send({ isi: 'Isi' });
    expect(tolakBalasan.status).toBe(403);
  });

  it('siswa tidak boleh moderasi dan mutasi tanpa CSRF ditolak', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik moderasi', isi: 'Isi' });
    const id = topik.body.data.id;

    expect((await a.agent.delete(`/api/forum/posting/${id}`).set(csrfHeaders(a.csrfToken)).send()).status).toBe(403);
    const tanpaCsrf = await a.agent.post('/api/forum/topik').send({ judul: 'Tanpa CSRF', isi: 'Isi' });
    expect(tanpaCsrf.status).toBe(403);
    expect(tanpaCsrf.body.error.code).toBe('INVALID_CSRF_TOKEN');
  });

  it('administrator menyembunyikan topik; topik dan balasannya tak terbaca lagi', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik disensor', isi: 'Isi' });
    const id = topik.body.data.id;
    await a.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(a.csrfToken)).send({ isi: 'Balasan ikut hilang' });

    const admin = await loginAgent(app, adminEmail, PASS);
    const hapus = await admin.agent.delete(`/api/forum/posting/${id}`).set(csrfHeaders(admin.csrfToken)).send();
    expect(hapus.status).toBe(204);

    const detail = await a.agent.get(`/api/forum/topik/${id}`);
    expect(detail.status).toBe(404);
    const daftar = await a.agent.get('/api/forum/topik');
    expect(daftar.body.data.items.map((t: { id: string }) => t.id)).not.toContain(id);
  });

  it('balasan ke topik tersembunyi ditolak', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik sensor lalu balas', isi: 'Isi' });
    const id = topik.body.data.id;
    const admin = await loginAgent(app, adminEmail, PASS);
    await admin.agent.delete(`/api/forum/posting/${id}`).set(csrfHeaders(admin.csrfToken)).send();

    const balasan = await a.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(a.csrfToken)).send({ isi: 'Terlambat' });
    expect(balasan.status).toBe(404);
  });

  it('balasan ke balasan ditolak (satu tingkat)', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik bertingkat', isi: 'Isi' });
    const id = topik.body.data.id;
    const balasan = await a.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(a.csrfToken)).send({ isi: 'Balasan pertama' });
    const balasanId = balasan.body.data.id;

    const nested = await a.agent.post(`/api/forum/topik/${balasanId}/balasan`).set(csrfHeaders(a.csrfToken)).send({ isi: 'Balasan kedua' });
    expect(nested.status).toBe(404);
  });

  it('nama penulis berisi email tidak ditampilkan sebagai email', async () => {
    const email = uniqueEmail('forum-email');
    const akun = await createUser({ email, password: PASS, roles: 'siswa', name: email });
    await createSiswa({ nama: 'Siswa Email', email, user_id: akun.id });

    const a = await loginSiswa(app, email);
    const buat = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik email', isi: 'Isi' });
    expect(buat.body.data.penulis).toBe('Siswa');
  });

  it('mutasi forum mencatat audit dan app_logs', async () => {
    const a = await loginSiswa(app, siswaA);
    const auditSebelum = await prisma.auditLog.count({ where: { table_name: 'forum_posting' } });
    const logSebelum = await prisma.appLogs.count({ where: { table_name: 'forum_posting' } });
    await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'Topik audit', isi: 'Isi' });
    expect(await prisma.auditLog.count({ where: { table_name: 'forum_posting' } })).toBe(auditSebelum + 1);
    expect(await prisma.appLogs.count({ where: { table_name: 'forum_posting' } })).toBe(logSebelum + 1);
  });

  it('ID dan isi tidak valid ditolak 422', async () => {
    const a = await loginSiswa(app, siswaA);
    expect((await a.agent.get('/api/forum/topik/abc')).status).toBe(422);
    expect((await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'x', isi: '   ' })).status).toBe(422);
    expect((await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken)).send({ judul: 'x'.repeat(161), isi: 'isi' })).status).toBe(422);
  });
});