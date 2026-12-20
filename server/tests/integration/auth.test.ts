import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createUser, createUserWithLegacyHash, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Kontrak autentikasi:
 * - login menghasilkan session cookie httpOnly,
 * - kredensial salah tidak membocorkan informasi apakah email terdaftar,
 * - `GET /api/auth/me` mengembalikan user + permission sesuai role,
 * - logout menghapus session,
 * - hash bcrypt legacy (`$2y$`) tetap bisa diverifikasi.
 */
describe('Auth API', () => {
  const adminEmail = uniqueEmail('admin');
  const pass = 'Admin123!';

  beforeAll(async () => {
    await resetDatabase();
    await createUser({ email: adminEmail, password: pass, roles: 'administrator' });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('login dengan kredensial benar mengembalikan user dan cookie session', async () => {
    const app = buildApp();
    const response = await request(app).post('/api/auth/login').send({
      username: adminEmail,
      password: pass,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(adminEmail);
    expect(response.body.data.user.roles).toBe('administrator');
    expect(response.body.data.user.password).toBeUndefined();

    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('pssp.sid='))).toBe(true);
    expect(cookies.some((c) => c.includes('HttpOnly'))).toBe(true);
  });

  it('jalur siswa hanya membuat sesi dengan email akun siswa', async () => {
    const email = uniqueEmail('siswa');
    const nama = uniqueEmail('nama-siswa');
    await createUser({ email, password: pass, roles: 'siswa', name: nama });
    const app = buildApp();
    for (const username of [nama, adminEmail]) {
      const agent = request.agent(app);
      const hasil = await agent.post('/api/auth/login/siswa').send({ username, password: pass });
      expect(hasil.status).toBe(401);
      expect(hasil.headers['set-cookie']).toBeUndefined();
      expect((await agent.get('/api/auth/me')).status).toBe(401);
    }
    const agent = request.agent(app);
    const hasil = await agent.post('/api/auth/login/siswa').send({ username: email, password: pass });
    expect(hasil.status).toBe(200);
    expect(hasil.body.data.user.roles).toBe('siswa');
    expect((await agent.get('/api/auth/me')).body.data.user.email).toBe(email);
  });

  it('login dengan password salah ditolak tanpa membocorkan keberadaan email', async () => {
    const app = buildApp();
    const response = await request(app).post('/api/auth/login').send({
      username: adminEmail,
      password: 'PasswordSalah123!',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('login dengan email yang tidak terdaftar memberi pesan yang sama', async () => {
    const app = buildApp();
    const response = await request(app).post('/api/auth/login').send({
      username: uniqueEmail('hantu'),
      password: pass,
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(response.body.error.message).toBe(
      (await request(buildApp()).post('/api/auth/login').send({ username: adminEmail, password: 'x' }))
        .body.error.message,
    );
  });

  it('GET /api/auth/me tanpa login ditolak 401', async () => {
    const app = buildApp();
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/auth/me setelah login mengembalikan user + permissions', async () => {
    const app = buildApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username: adminEmail, password: pass });

    const response = await agent.get('/api/auth/me');
    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(adminEmail);
    expect(response.body.data.permissions.siswa).toContain('delete');
  });

  it('POST /api/auth/logout menghapus session', async () => {
    const app = buildApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username: adminEmail, password: pass });

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(200);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('hash bcrypt legacy ber-prefix $2y$ tetap dapat diverifikasi', async () => {
    const email = uniqueEmail('legacy');
    await createUserWithLegacyHash({ email, password: 'Lama12345!', roles: 'administrator' });

    const app = buildApp();
    const response = await request(app).post('/api/auth/login').send({
      username: email,
      password: 'Lama12345!',
    });

    expect(response.status).toBe(200);
  });

  /**
   * Token CSRF hanya terkirim di response login. Setelah halaman di-reload,
   * frontend hanya punya session cookie — sehingga `/api/auth/me` WAJIB
   * mengirim ulang token CSRF, kalau tidak semua mutasi gagal 403.
   */
  it('GET /api/auth/me mengirim ulang token CSRF', async () => {
    const app = buildApp();
    const agent = request.agent(app);

    const login = await agent
      .post('/api/auth/login')
      .send({ username: adminEmail, password: pass });

    const tokenLogin = login.body.data.csrfToken;
    expect(tokenLogin).toBeTruthy();

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.csrfToken).toBe(tokenLogin);
  });

  /**
   * Paritas legacy: form login legacy berlabel "Username Or Email" dan
   * `IndexController::login_user()` mencari `name` ATAU `email`.
   * `auth.service` sebelumnya hanya mencari email — user yang login dengan
   * username tidak bisa masuk.
   */
  it('login dengan USERNAME (bukan email) berhasil — paritas legacy', async () => {
    const email = uniqueEmail('username');
    const nama = 'Operator Wilayah';
    await createUser({ email, password: pass, roles: 'administrator', name: nama });

    const app = buildApp();
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: nama, password: pass });

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(email);
  });

  /**
   * Paritas legacy: `IndexController` mengizinkan `account_status` berupa
   * `active` **dan** `pending`. Menolak `pending` adalah regresi paritas.
   */
  it('login dengan account_status=pending diizinkan — paritas legacy', async () => {
    const email = uniqueEmail('pending');
    await createUser({
      email,
      password: pass,
      roles: 'administrator',
      account_status: 'pending',
    });

    const app = buildApp();
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: pass });

    expect(response.status).toBe(200);
  });

  /**
   * Legacy mengarahkan user yang email-nya belum diverifikasi ke halaman
   * verifikasi, bukan menolaknya. Sistem baru tidak punya alur kirim email,
   * jadi user ditolak — tapi dengan kode error TERBEDA supaya pesan ke user
   * jelas (bukan "password salah" yang menyesatkan).
   */
  it('login dengan email_status=pending ditolak dengan kode EMAIL_NOT_VERIFIED', async () => {
    const email = uniqueEmail('unverified');
    await createUser({
      email,
      password: pass,
      roles: 'administrator',
      email_status: 'pending',
    });

    const app = buildApp();
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: pass });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  /**
   * `account_status` yang bukan active/pending (mis. `banned`) tetap ditolak
   * dengan pesan kredensial generik.
   */
  it('account_status yang tidak aktif ditolak dengan INVALID_CREDENTIALS', async () => {
    const email = uniqueEmail('banned');
    await createUser({
      email,
      password: pass,
      roles: 'administrator',
      account_status: 'banned',
    });

    const app = buildApp();
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: pass });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});
