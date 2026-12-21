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

/** ID kategori pertama (dipakai untuk membuat topik). */
async function kategoriId(): Promise<string> {
  const kategori = await prisma.forumKategori.findFirst({ orderBy: { urutan: 'asc' } });
  if (!kategori) throw new Error('Kategori forum belum dibuat di DB uji');
  return String(kategori.id);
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

  it('indeks kategori tersedia dengan deskripsi dan penghitung', async () => {
    const a = await loginSiswa(app, siswaA);
    const daftar = await a.agent.get('/api/forum/kategori');
    expect(daftar.status).toBe(200);
    const items = daftar.body.data.items as Array<{ slug: string; nama: string; jumlah_topik: number }>;
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].slug).toBe('umum');
    expect(items[0].jumlah_topik).toBe(0);
  });

  it('dua siswa berbeda provinsi melihat topik yang sama', async () => {
    const a = await loginSiswa(app, siswaA);
    const buat = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Beasiswa 2027', isi: 'Kapan pendaftaran dibuka?', kategoriId: await kategoriId() });
    expect(buat.status).toBe(201);
    const topikId = buat.body.data.id;

    const b = await loginSiswa(app, siswaB);
    const daftar = await b.agent.get('/api/forum/topik');
    expect(daftar.status).toBe(200);
    expect(daftar.body.data.items.map((t: { id: string }) => t.id)).toContain(topikId);
  });

  it('daftar topik memuat penghitung balasan, dilihat, dan aktivitas terakhir', async () => {
    const a = await loginSiswa(app, siswaA);
    const kategori = await kategoriId();
    const buat = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik statistik', isi: 'Isi', kategoriId: kategori });
    const id = buat.body.data.id;
    await a.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(a.csrfToken)).send({ isi: 'Balasan pertama' });

    const daftar = await a.agent.get(`/api/forum/topik?kategori=umum`);
    const topik = daftar.body.data.items.find((t: { id: string }) => t.id === id);
    expect(topik.jumlah_balasan).toBe(1);
    expect(topik.views).toBe(0);
    expect(topik.terakhir.penulis).toBe('Siswa A');
  });

  it('membuka topik menambah penghitung dilihat', async () => {
    const a = await loginSiswa(app, siswaA);
    const buat = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik dilihat', isi: 'Isi', kategoriId: await kategoriId() });
    const id = buat.body.data.id;

    const detail = await a.agent.get(`/api/forum/topik/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.topik.views).toBe(1);
    expect(detail.body.data.topik.kategori.slug).toBe('umum');
    expect(detail.body.data.total).toBe(0);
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
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik balasan', isi: 'Isi', kategoriId: await kategoriId() });
    const id = topik.body.data.id;

    const b = await loginSiswa(app, siswaB);
    const balasan = await b.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(b.csrfToken)).send({ isi: 'Boleh juga?' });
    expect(balasan.status).toBe(201);

    const admin = await loginAgent(app, adminEmail, PASS);
    const tolak = await admin.agent.post('/api/forum/topik').set(csrfHeaders(admin.csrfToken))
      .send({ judul: 'Topik admin', isi: 'Isi', kategoriId: await kategoriId() });
    expect(tolak.status).toBe(403);
    const tolakBalasan = await admin.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(admin.csrfToken)).send({ isi: 'Isi' });
    expect(tolakBalasan.status).toBe(403);
  });

  it('siswa tidak boleh moderasi dan mutasi tanpa CSRF ditolak', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik moderasi', isi: 'Isi', kategoriId: await kategoriId() });
    const id = topik.body.data.id;

    expect((await a.agent.delete(`/api/forum/posting/${id}`).set(csrfHeaders(a.csrfToken)).send()).status).toBe(403);
    const tanpaCsrf = await a.agent.post('/api/forum/topik')
      .send({ judul: 'Tanpa CSRF', isi: 'Isi', kategoriId: await kategoriId() });
    expect(tanpaCsrf.status).toBe(403);
    expect(tanpaCsrf.body.error.code).toBe('INVALID_CSRF_TOKEN');
  });

  it('administrator menyembunyikan topik; topik dan balasannya tak terbaca lagi', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik disensor', isi: 'Isi', kategoriId: await kategoriId() });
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
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik sensor lalu balas', isi: 'Isi', kategoriId: await kategoriId() });
    const id = topik.body.data.id;
    const admin = await loginAgent(app, adminEmail, PASS);
    await admin.agent.delete(`/api/forum/posting/${id}`).set(csrfHeaders(admin.csrfToken)).send();

    const balasan = await a.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(a.csrfToken)).send({ isi: 'Terlambat' });
    expect(balasan.status).toBe(404);
  });

  it('balasan ke balasan ditolak (satu tingkat)', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik bertingkat', isi: 'Isi', kategoriId: await kategoriId() });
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
    const buat = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik email', isi: 'Isi', kategoriId: await kategoriId() });
    expect(buat.body.data.penulis).toBe('Siswa');
  });

  it('mutasi forum mencatat audit dan app_logs', async () => {
    const a = await loginSiswa(app, siswaA);
    const auditSebelum = await prisma.auditLog.count({ where: { table_name: 'forum_posting' } });
    const logSebelum = await prisma.appLogs.count({ where: { table_name: 'forum_posting' } });
    await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik audit', isi: 'Isi', kategoriId: await kategoriId() });
    expect(await prisma.auditLog.count({ where: { table_name: 'forum_posting' } })).toBe(auditSebelum + 1);
    expect(await prisma.appLogs.count({ where: { table_name: 'forum_posting' } })).toBe(logSebelum + 1);
  });

  it('ID, halaman, dan isi tidak valid ditolak 422', async () => {
    const a = await loginSiswa(app, siswaA);
    const kategori = await kategoriId();
    expect((await a.agent.get('/api/forum/topik/abc')).status).toBe(422);
    expect((await a.agent.get('/api/forum/topik?halaman=0')).status).toBe(422);
    expect((await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'x', isi: '   ', kategoriId: kategori })).status).toBe(422);
    expect((await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'x'.repeat(161), isi: 'isi', kategoriId: kategori })).status).toBe(422);
    expect((await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Tanpa kategori', isi: 'isi' })).status).toBe(422);
  });

  it('indeks kategori menyertakan pengaturan forum', async () => {
    const a = await loginSiswa(app, siswaA);
    const daftar = await a.agent.get('/api/forum/kategori');
    expect(daftar.body.data.pengaturan.nama).toBeTruthy();
    expect(Array.isArray(daftar.body.data.items)).toBe(true);
  });

  it('administrator mengubah nama forum dan kategori; siswa melihat judul baru', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const simpan = await admin.agent.put('/api/forum/pengaturan')
      .set(csrfHeaders(admin.csrfToken))
      .send({ nama: 'Forum PSSP Terpadu', deskripsi: 'Diskusi lintas provinsi.' });
    expect(simpan.status).toBe(200);
    expect(simpan.body.data.nama).toBe('Forum PSSP Terpadu');

    const a = await loginSiswa(app, siswaA);
    const daftar = await a.agent.get('/api/forum/kategori');
    expect(daftar.body.data.pengaturan.nama).toBe('Forum PSSP Terpadu');

    const kategori = await prisma.forumKategori.findFirst({ orderBy: { urutan: 'asc' } });
    const ubah = await admin.agent.patch(`/api/forum/kategori/${kategori!.id}`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ nama: 'Umum & Pengumuman', urutan: 9 });
    expect(ubah.status).toBe(200);
    expect(ubah.body.data.nama).toBe('Umum & Pengumuman');
    expect(ubah.body.data.urutan).toBe(9);
  });

  it('administrator menyematkan & mengunci topik; siswa tak boleh mengubahnya', async () => {
    const a = await loginSiswa(app, siswaA);
    const topik = await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: 'Topik moderasi lanjutan', isi: 'Isi', kategoriId: await kategoriId() });
    const id = topik.body.data.id;

    // Siswa tidak boleh menyematkan/mengunci.
    expect((await a.agent.patch(`/api/forum/topik/${id}`).set(csrfHeaders(a.csrfToken))
      .send({ dipin: true })).status).toBe(403);

    const admin = await loginAgent(app, adminEmail, PASS);
    const semat = await admin.agent.patch(`/api/forum/topik/${id}`).set(csrfHeaders(admin.csrfToken))
      .send({ dipin: true, dikunci: true });
    expect(semat.status).toBe(200);
    expect(semat.body.data.dipin).toBe(true);
    expect(semat.body.data.dikunci).toBe(true);

    // Topik terkunci masih dibaca, tapi tidak bisa dibalas.
    expect((await a.agent.get(`/api/forum/topik/${id}`)).status).toBe(200);
    expect((await a.agent.post(`/api/forum/topik/${id}/balasan`).set(csrfHeaders(a.csrfToken))
      .send({ isi: 'Masih boleh?' })).status).toBe(404);

    // Topik disematkan muncul paling atas di daftar.
    const daftar = await a.agent.get('/api/forum/topik');
    expect(daftar.body.data.items[0].id).toBe(id);
  });

  it('pencarian topik menyaring berdasarkan judul', async () => {
    const a = await loginSiswa(app, siswaA);
    const kata = `KataUnik${Date.now()}`;
    await a.agent.post('/api/forum/topik').set(csrfHeaders(a.csrfToken))
      .send({ judul: `Topik ${kata}`, isi: 'Isi', kategoriId: await kategoriId() });

    const cocok = await a.agent.get(`/api/forum/topik?cari=${kata}`);
    expect(cocok.status).toBe(200);
    expect(cocok.body.data.items.length).toBe(1);
    expect(cocok.body.data.cari).toBe(kata);

    const kosong = await a.agent.get('/api/forum/topik?cari=TidakAdaSamaSekali');
    expect(kosong.body.data.items.length).toBe(0);
  });

  it('mutasi pengaturan forum mencatat audit', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const sebelum = await prisma.auditLog.count({ where: { table_name: 'forum_pengaturan' } });
    await admin.agent.put('/api/forum/pengaturan').set(csrfHeaders(admin.csrfToken))
      .send({ nama: 'Forum Siswa PSSP' });
    expect(await prisma.auditLog.count({ where: { table_name: 'forum_pengaturan' } })).toBe(sebelum + 1);
  });
});
