import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Kontrak login siswa & penggantian kata sandi wajib:
 *
 * - alamat login siswa adalah EMAIL profil peserta,
 * - peserta yang emailnya terisi tapi belum punya akun mendapat akun otomatis
 *   dengan kata sandi awal `Pssp123`,
 * - selama `must_change_password` menyala, endpoint lain menolak (403) —
 *   bertahap ditegakkan SERVER, bukan cuma redirect di UI,
 * - setelah kata sandi diganti, akun bebas memakai aplikasi,
 * - akun lama tidak ikut berubah.
 */
describe('Login siswa & wajib ganti kata sandi', () => {
  const PASSWORD_AWAL = 'Pssp123';

  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('siswa tanpa email profil diabaikan — tak ada akun yang dibuat', async () => {
    // Profil tanpa email: `siswa.email` di schema nullable.
    const siswaId = await prisma.siswa.create({
      data: { nama: 'Tanpa Email', email: null },
    });

    const sebelum = await prisma.users.count({ where: { roles: 'siswa' } });

    const app = buildApp();
    const response = await request(app)
      .post('/api/auth/login/siswa')
      .send({ username: uniqueEmail('hantu'), password: PASSWORD_AWAL });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');

    // Akun untuk profil tanpa email tetap tak dibuat.
    const sesudah = await prisma.users.count({ where: { roles: 'siswa' } });
    expect(sesudah).toBe(sebelum);
    expect(Number(siswaId.id)).toBeGreaterThan(0);
  });

  it('login siswa memakai email profil dan membuat akun otomatis bila belum ada', async () => {
    const email = uniqueEmail('profil');
    const siswaId = await createSiswa({ nama: 'Peserta Baru', email });

    const app = buildApp();
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login/siswa')
      .send({ username: email, password: PASSWORD_AWAL });

    expect(login.status).toBe(200);
    expect(login.body.data.user.email).toBe(email);
    expect(login.body.data.user.roles).toBe('siswa');
    // Flag wajib-ganti menyala sampai pengguna mengganti kata sandinya.
    expect(login.body.data.user.wajib_ganti_password).toBe(true);

    // Akun dibuat dan tertaut ke baris `siswa`.
    const akun = await prisma.users.findFirst({ where: { email } });
    expect(akun).not.toBeNull();
    expect(akun?.roles).toBe('siswa');
    expect(akun?.must_change_password).toBe(true);

    const siswa = await prisma.siswa.findFirst({ where: { id: BigInt(siswaId) } });
    expect(Number(siswa?.user_id)).toBe(Number(akun?.id));
  });

  it('akun lama siswa tetap bisa login walau profilnya belum ada', async () => {
    const email = uniqueEmail('lama');
    await createUser({ email, password: 'LamaSiswa123!', roles: 'siswa' });

    const app = buildApp();
    const response = await request(app)
      .post('/api/auth/login/siswa')
      .send({ username: email, password: 'LamaSiswa123!' });

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(email);
    // Akun lama TIDAK diberi flag wajib-ganti — tak ada yang berubah.
    expect(response.body.data.user.wajib_ganti_password).toBe(false);
  });

  it('server menolak endpoint lain selama flag wajib-ganti menyala', async () => {
    const email = uniqueEmail('wajib');
    await createSiswa({ nama: 'Peserta Wajib', email });

    const app = buildApp();
    const agent = request.agent(app);
    const login = await agent
      .post('/api/auth/login/siswa')
      .send({ username: email, password: PASSWORD_AWAL });
    expect(login.status).toBe(200);

    // Endpoint biasa ditolak.
    const daftar = await agent.get('/api/siswa');
    expect(daftar.status).toBe(403);
    expect(daftar.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Tapi endpoint yang dibutuhkan untuk mengganti kata sandi tetap boleh.
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.wajib_ganti_password).toBe(true);
  });

  it('ganti kata sandi dengan kata sandi lama yang benar memaksa flag mati', async () => {
    const email = uniqueEmail('ganti');
    await createSiswa({ nama: 'Peserta Ganti', email });

    const app = buildApp();
    const agent = request.agent(app);
    await agent
      .post('/api/auth/login/siswa')
      .send({ username: email, password: PASSWORD_AWAL });

    const csrf = await agent.get('/api/auth/me');
    const token = csrf.body.data.csrfToken;

    const ganti = await agent
      .post('/api/password/ganti')
      .set('X-CSRF-Token', token)
      .send({
        password_lama: PASSWORD_AWAL,
        password: 'SiswaBaru123!',
        cpassword: 'SiswaBaru123!',
      });

    expect(ganti.status).toBe(200);

    // Flag mati di database.
    const akun = await prisma.users.findFirst({ where: { email } });
    expect(akun?.must_change_password).toBe(false);

    // Endpoint lain boleh dipakai lagi.
    const daftar = await agent.get('/api/siswa');
    expect(daftar.status).not.toBe(403);

    // Kata sandi baru berlaku, yang lama tidak.
    const app2 = buildApp();
    const agent2 = request.agent(app2);
    const loginLama = await agent2
      .post('/api/auth/login/siswa')
      .send({ username: email, password: PASSWORD_AWAL });
    expect(loginLama.status).toBe(401);

    const loginBaru = await agent2
      .post('/api/auth/login/siswa')
      .send({ username: email, password: 'SiswaBaru123!' });
    expect(loginBaru.status).toBe(200);
  });

  it('ganti kata sandi ditolak bila kata sandi lama salah', async () => {
    const email = uniqueEmail('salah');
    await createSiswa({ nama: 'Peserta Salah', email });

    const app = buildApp();
    const agent = request.agent(app);
    await agent
      .post('/api/auth/login/siswa')
      .send({ username: email, password: PASSWORD_AWAL });

    const csrf = await agent.get('/api/auth/me');
    const token = csrf.body.data.csrfToken;

    const ganti = await agent
      .post('/api/password/ganti')
      .set('X-CSRF-Token', token)
      .send({
        password_lama: 'SalahSekali123!',
        password: 'SiswaBaru123!',
        cpassword: 'SiswaBaru123!',
      });

    expect(ganti.status).toBe(401);

    // Flag tetap menyala.
    const akun = await prisma.users.findFirst({ where: { email } });
    expect(akun?.must_change_password).toBe(true);
  });
});
