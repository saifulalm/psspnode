import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

/**
 * Registry role, matriks hak akses, dan kunci role siswa.
 *
 * Yang dijaga:
 * 1. Matriks yang ditampilkan = matriks yang ditegakkan server (kode),
 * 2. Hanya administrator yang boleh membaca/menulis endpoint role,
 * 3. **Role siswa tunggal** — akun yang tertaut ke baris `siswa` terkunci
 *    pada role `siswa` dan tak bisa dipindah ke role petugas.
 */

const PASS = 'Role123!';

describe('Registry role & hak akses', () => {
  let app: ReturnType<typeof buildApp>;
  let adminEmail: string;
  let petugasEmail: string;
  let siswaEmail: string;
  let siswaUserId: number;
  let petugasUserId: number;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    adminEmail = uniqueEmail('role-admin');
    petugasEmail = uniqueEmail('role-petugas');
    siswaEmail = uniqueEmail('role-siswa');

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator', name: 'Admin' });
    const petugas = await createUser({
      email: petugasEmail,
      password: PASS,
      roles: 'provinsi',
      name: 'Petugas Provinsi',
    });
    petugasUserId = petugas.id;
    const akunSiswa = await createUser({
      email: siswaEmail,
      password: PASS,
      roles: 'siswa',
      name: 'Mahasiswa Satu',
    });
    siswaUserId = akunSiswa.id;

    // Akun siswa tertaut ke baris peserta → role terkunci.
    await createSiswa({
      nama: 'Mahasiswa Satu',
      email: siswaEmail,
      user_id: siswaUserId,
      provinsi: 'Papua',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('administrator melihat seluruh role beserta jumlah akunnya', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/roles');
    expect(response.status).toBe(200);

    const role = response.body.data.find((item: { role: string }) => item.role === 'siswa');
    expect(role).toBeDefined();
    expect(role.role_siswa).toBe(true);
    // Tujuh role legacy.
    expect(response.body.data.length).toBe(7);
  });

  it('matriks role menampilkan halaman dan aksi yang ditegakkan server', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/roles/administrator/matrix');
    expect(response.status).toBe(200);

    const body = response.body.data;
    const users = body.halaman.find((row: { halaman: string }) => row.halaman === 'users');
    expect(users).toBeDefined();
    // `users` punya aksi `accountedit` di ROLE_PAGES administrator.
    expect(users.aksi).toContain('accountedit');
    // Label humans readable, bukan nama teknis mentah.
    expect(body.label_aksi.list).toBeTruthy();
  });

  it('role tak dikenal ditolak 422', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/roles/role-hantu/matrix');
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('INVALID_ROLE');
  });

  it('matriks role siswa menandai halaman yang diblokir server', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/roles/siswa/matrix');
    expect(response.status).toBe(200);

    const body = response.body.data;
    const users = body.halaman.find((row: { halaman: string }) => row.halaman === 'users');
    // ACL legacy mencentang `list`, tapi server menutupnya untuk siswa.
    expect(users.aksi).toContain('list');
    expect(users.dibatasi).toBe(true);

    // Halaman data pribadi peserta tak diblokir.
    const beasiswa = body.halaman.find((row: { halaman: string }) => row.halaman === 'beasiswa');
    expect(beasiswa.dibatasi).toBe(false);
  });

  it('ringkasan role melaporkan jumlah halaman yang diblokir', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.get('/api/roles');
    expect(response.status).toBe(200);

    const siswa = response.body.data.find((item: { role: string }) => item.role === 'siswa');
    // `users`, `roles`, `role_permissions`, `app_logs`, `audit_log`.
    expect(siswa.jumlah_halaman_terblokir).toBe(5);
    // Jumlah halaman yang dihitung = akses efektif (blokir tak dihitung).
    expect(siswa.jumlah_halaman).toBeLessThan(36);

    // Role petugas tak punya halaman yang diblokir.
    const provinsi = response.body.data.find((item: { role: string }) => item.role === 'provinsi');
    expect(provinsi.jumlah_halaman_terblokir).toBe(0);
  });

  it('siswa tak boleh membaca log aplikasi dan jejak audit', async () => {
    const siswa = await loginAgent(app, siswaEmail, PASS);
    // ACL legacy memberi `list` pada `app_logs` & `audit_log` untuk semua
    // role — server menutupnya untuk siswa.
    expect((await siswa.agent.get('/api/app_logs')).status).toBe(403);
    expect((await siswa.agent.get('/api/audit_log')).status).toBe(403);
  });

  it('role selain administrator tak boleh accessing endpoint role', async () => {
    const petugas = await loginAgent(app, petugasEmail, PASS);
    expect((await petugas.agent.get('/api/roles')).status).toBe(403);
    expect((await petugas.agent.get('/api/roles/siswa/matrix')).status).toBe(403);
  });

  it('sinkronisasi menyalin matriks kode ke tabel role_permissions', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent.post('/api/roles/matrix/sinkron').set(csrfHeaders(admin.csrfToken));
    expect(response.status).toBe(200);
    expect(response.body.data.ditulis).toBeGreaterThan(0);

    // Setelah sinkron, tak ada lagi selisih antara kode dan tabel.
    const selisih = await admin.agent.get('/api/roles/matrix/selisih');
    expect(selisih.status).toBe(200);
    expect(selisih.body.data).toEqual([]);

    const audit = await prisma.auditLog.findFirst({
      where: { table_name: 'role_permissions' },
      orderBy: { id: 'desc' },
    });
    expect(audit).toBeTruthy();
  });

  it('metadata tampilan role bisa disunting administrator', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent
      .patch('/api/roles/gubernur')
      .set(csrfHeaders(admin.csrfToken))
      .send({ display_name: 'Gubernur Provinsi', description: 'Akses utama provinsi' });
    expect(response.status).toBe(200);
    expect(response.body.data.label).toBe('Gubernur Provinsi');

    // Kembalikan supaya test lain tak terpengaruh.
    await admin.agent
      .patch('/api/roles/gubernur')
      .set(csrfHeaders(admin.csrfToken))
      .send({ display_name: 'Gubernur', description: 'Akses utama wilayah provinsi' });
  });

  it('akun siswa tertaut ke baris peserta terkunci pada role siswa', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);
    const response = await admin.agent
      .patch(`/api/users/${siswaUserId}/role`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ role: 'provinsi' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ROLE_SISWA_LOCKED');

    // Akun petugas biasa tetap bisa diubah role-nya.
    const ok = await admin.agent
      .patch(`/api/users/${petugasUserId}/role`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ role: 'kabkota' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.roles).toBe('kabkota');
  });

  it('akun siswa tak boleh mengubah role-nya sendiri', async () => {
    const siswa = await loginAgent(app, siswaEmail, PASS);
    const response = await siswa.agent
      .patch(`/api/users/${siswaUserId}/role`)
      .set(csrfHeaders(siswa.csrfToken))
      .send({ role: 'administrator' });
    expect(response.status).toBe(403);
  });

  it('administrator bisa membuat akun mahasiswa dan menautkannya ke peserta', async () => {
    const admin = await loginAgent(app, adminEmail, PASS);

    // Peserta tanpa akun: dibuatkan akun + tautan ke baris peserta.
    const dibuat = await createSiswa({
      nama: 'Mahasiswa Baru',
      email: uniqueEmail('mahasiswa-baru'),
      provinsi: 'Papua',
    });
    const response = await admin.agent
      .post(`/api/users/students/${dibuat}/account`)
      .set(csrfHeaders(admin.csrfToken))
      .send({});
    // 201 = akun baru dibuat (bukan sekadar ditautkan).
    expect(response.status).toBe(201);
    expect(response.body.data.created).toBe(true);

    // Akun hasil pembuatan: role `siswa` dan tertaut ke baris peserta.
    const akun = await prisma.users.findFirst({
      where: { email: response.body.data.email },
      select: { roles: true, must_change_password: true },
    });
    expect(akun?.roles).toBe('siswa');
    // Password awal wajib diganti saat masuk pertama.
    expect(akun?.must_change_password).toBe(true);

    const peserta = await prisma.siswa.findFirst({
      where: { id: BigInt(dibuat) },
      select: { user_id: true },
    });
    expect(Number(peserta?.user_id)).toBe(response.body.data.id);

    // Akun bertaut tak bisa dipindah ke role petugas.
    const ganti = await admin.agent
      .patch(`/api/users/${response.body.data.id}/role`)
      .set(csrfHeaders(admin.csrfToken))
      .send({ role: 'administrator' });
    expect(ganti.status).toBe(409);
    expect(ganti.body.error.code).toBe('ROLE_SISWA_LOCKED');
  });

  it('siswa tak boleh membuat akun mahasiswa', async () => {
    const siswa = await loginAgent(app, siswaEmail, PASS);
    const dibuat = await createSiswa({
      nama: 'Mahasiswa Tanpa Akun',
      email: uniqueEmail('mahasiswa-tanpa-akun'),
    });
    const response = await siswa.agent
      .post(`/api/users/students/${dibuat}/account`)
      .set(csrfHeaders(siswa.csrfToken))
      .send({});
    expect(response.status).toBe(403);
  });
});
