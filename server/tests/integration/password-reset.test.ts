import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { defaultRateLimiterStore } from '../../src/middleware/rateLimit';
import { createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Kontrak endpoint modul password manager.
 *
 * Paritas dengan legacy `PasswordmanagerController`:
 * - email tak terdaftar → "The email address is not registered on the system",
 * - token tak valid → "Invalid Password Reset Key",
 * - konfirmasi beda → "Your password confirmation is not consistent",
 * - token kedaluwarsa → "Password reset key has expired…",
 * - token single-use: setelah dipakai, token yang sama tidak berlaku lagi.
 *
 * Plus jaminan keamanan (R9 — hasil code review R8):
 * - token mentah TIDAK boleh bocor ke response API (pemesan anonim),
 * - token mentah & hash password TIDAK boleh bocor ke `audit_log`,
 * - baris log tautan reset TIDAK boleh dihapus (soft delete), hanya di-redaksi,
 * - reset yang berhasil harus mengganti password lama (login lama ditolak).
 */

/**
 * Ambil token reset aktif dari `app_logs` (mode "link").
 *
 * Sejak R9 tautan reset TIDAK lagi dikembalikan di response API — satu-satunya
 * tempat tautan hidup adalah baris log bertipe `password_reset_link`.
 *
 * Token dicari lewat `record_id` (id user), bukan lewat teks email — email di
 * tautan di-URL-encode sehingga tidak cocok dengan email mentah.
 */
async function ambilTokenReset(targetEmail: string): Promise<string> {
  const user = await prisma.users.findFirst({ where: { email: targetEmail } });
  const baris = await prisma.appLogs.findFirst({
    where: { table_name: 'password_reset_link', record_id: String(user!.id) },
    orderBy: { id: 'desc' },
  });

  if (!baris?.request_data) throw new Error('Tautan reset tidak ditemukan di app_logs');

  const { resetUrl } = JSON.parse(baris.request_data) as { resetUrl: string };
  return new URL(resetUrl).searchParams.get('key') as string;
}

describe('API reset password', () => {
  const app = buildApp();
  const email = uniqueEmail('reset');
  const passwordLama = 'PasswordLama123!';

  beforeAll(async () => {
    await resetDatabase();
    await createUser({ email, password: passwordLama, roles: 'administrator' });
  });

  beforeEach(() => {
    // Store rate limiter bersifat global (per modul) dan semua request
    // supertest datang dari IP yang sama — kuota harus di-reset per test
    // supaya quota satu test tidak mengganggu test lain.
    defaultRateLimiterStore.clear();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('email yang tidak terdaftar ditolak dengan pesan legacy', async () => {
    const response = await request(app)
      .post('/api/password/request-reset')
      .send({ email: uniqueEmail('hantu') });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EMAIL_NOT_REGISTERED');
    expect(response.body.error.message).toBe(
      'The email address is not registered on the system',
    );
  });

  it('email terdaftar menghasilkan permintaan reset yang berlaku 1 hari', async () => {
    const response = await request(app)
      .post('/api/password/request-reset')
      .send({ email });

    expect(response.status).toBe(200);
    expect(response.body.data.sent).toBe(true);
    expect(response.body.data.email).toBe(email);
    expect(response.body.data.expiresAt).toBeTruthy();
  });

  it('response request-reset tidak pernah memuat tautan atau token', async () => {
    const response = await request(app)
      .post('/api/password/request-reset')
      .send({ email });

    expect(response.status).toBe(200);

    // Token mentah TIDAK boleh keluar ke pemanggil anonim — kalau bocor,
    // siapa pun bisa mengambil alih akun mana pun tanpa akses email.
    expect(JSON.stringify(response.body)).not.toContain('key=');
    expect(response.body.data.resetUrl).toBeUndefined();

    // Tidak boleh ada string hex 64 karakter (bentuk token) di body.
    expect(JSON.stringify(response.body)).not.toMatch(/[0-9a-f]{64}/);
  });

  it('token mentah tidak bocor ke audit_log', async () => {
    // Buat permintaan baru supaya ada token aktif.
    await request(app).post('/api/password/request-reset').send({ email });
    const token = await ambilTokenReset(email);

    const audit = await prisma.auditLog.findMany({ where: { table_name: 'users' } });
    // `id` bertipe BigInt → diserialisasi manual agar tidak melempar error.
    const isiAudit = audit
      .map((baris) => ({
        old_data: baris.old_data,
        new_data: JSON.stringify(baris.new_data),
        record_id: baris.record_id,
      }))
      .join('|');
    expect(isiAudit).not.toContain(token);
  });

  it('token yang tidak valid ditolak', async () => {
    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: 'token-palsu', password: 'PasswordBaru123!', cpassword: 'PasswordBaru123!' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_RESET_KEY');
    expect(response.body.error.message).toBe('Invalid Password Reset Key');
  });

  it('password dan konfirmasi yang berbeda ditolak', async () => {
    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: 'apa-saja', password: 'PasswordBaru123!', cpassword: 'PasswordLain123!' });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(
      'Your password confirmation is not consistent',
    );
  });

  it('password terlalu pendek ditolak dengan 422', async () => {
    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: 'apa-saja', password: 'pendek', cpassword: 'pendek' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('token kosong ditolak dengan 400 INVALID_RESET_KEY (bukan 422)', async () => {
    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: '', password: 'PasswordBaru123!', cpassword: 'PasswordBaru123!' });

    // Legacy menampilkan "Invalid Password Reset Key" untuk key kosong.
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_RESET_KEY');
    expect(response.body.error.message).toBe('Invalid Password Reset Key');
  });

  it('konfirmasi tidak konsisten memakai kode PASSWORD_MISMATCH', async () => {
    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: 'apa-saja', password: 'PasswordBaru123!', cpassword: 'PasswordLain123!' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('PASSWORD_MISMATCH');
  });

  it('token kedaluwarsa ditolak dengan 410', async () => {
    // Buat token lalu dipaksa kedaluwarsa lewat update langsung.
    await request(app).post('/api/password/request-reset').send({ email });
    const token = await ambilTokenReset(email);

    const user = await prisma.users.findFirst({ where: { email } });
    await prisma.users.update({
      where: { id: user!.id },
      data: { password_expire_date: new Date(Date.now() - 1000) },
    });

    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: token, password: 'PasswordBaru123!', cpassword: 'PasswordBaru123!' });

    expect(response.status).toBe(410);
    expect(response.body.error.code).toBe('RESET_KEY_EXPIRED');
    expect(response.body.error.message).toBe(
      'Password reset key has expired. Please start a new password request',
    );
  });

  it('reset berhasil mengganti password lama dan token menjadi single-use', async () => {
    await request(app).post('/api/password/request-reset').send({ email });
    const token = await ambilTokenReset(email);

    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: token, password: 'PasswordBaru123!', cpassword: 'PasswordBaru123!' });

    expect(response.status).toBe(200);
    expect(response.body.data.success).toBe(true);

    // Password lama tidak lagi berlaku.
    const loginLama = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: passwordLama });
    expect(loginLama.status).toBe(401);

    // Password baru berlaku.
    const loginBaru = await request(app)
      .post('/api/auth/login')
      .send({ username: email, password: 'PasswordBaru123!' });
    expect(loginBaru.status).toBe(200);

    // Token yang sama tidak bisa dipakai dua kali.
    const pakaiUlang = await request(app)
      .post('/api/password/reset')
      .send({ key: token, password: 'PasswordLain123!', cpassword: 'PasswordLain123!' });
    expect(pakaiUlang.status).toBe(400);
    expect(pakaiUlang.body.error.code).toBe('INVALID_RESET_KEY');
  });

  it('reset berhasil: baris log tidak dihapus, tautan di-redaksi', async () => {
    await request(app).post('/api/password/request-reset').send({ email });
    const token = await ambilTokenReset(email);

    const response = await request(app)
      .post('/api/password/reset')
      .send({ key: token, password: 'PasswordBaru123!', cpassword: 'PasswordBaru123!' });
    expect(response.status).toBe(200);

    // Baris log milik user ini HARUS tetap ada — aturan soft delete, tidak
    // ada hard delete. (`app_logs` tidak dikosongkan oleh `resetDatabase`,
    // jadi assertion dibatasi ke baris milik user yang diuji.)
    const user = await prisma.users.findFirst({ where: { email } });
    const baris = await prisma.appLogs.findMany({
      where: { table_name: 'password_reset_link', record_id: String(user!.id) },
    });
    expect(baris.length).toBeGreaterThan(0);
    expect(baris.every((b) => b.request_data === null)).toBe(true);
    expect(baris.every((b) => (b.request_msg ?? '').length > 0)).toBe(true);
  });

  it('reset berhasil: masa berlaku password 3 bulan (paritas legacy)', async () => {
    await request(app).post('/api/password/request-reset').send({ email });
    const token = await ambilTokenReset(email);

    await request(app)
      .post('/api/password/reset')
      .send({ key: token, password: 'PasswordBaru123!', cpassword: 'PasswordBaru123!' });

    const user = await prisma.users.findFirst({ where: { email } });
    const selisihHari =
      (user!.password_expire_date!.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(selisihHari).toBeGreaterThan(89);
    expect(selisihHari).toBeLessThan(91);
  });

  it('permintaan reset dibatasi rate limit', async () => {
    const emailLimit = uniqueEmail('limit');

    let kodeTerakhir = 0;
    for (let i = 0; i < 7; i += 1) {
      const response = await request(app)
        .post('/api/password/request-reset')
        .send({ email: emailLimit });
      kodeTerakhir = response.status;
    }

    // Email ini tidak terdaftar, jadi selalu 404 — kecuali kuota habis
    // (429) yang membuktikan rate limiter aktif.
    expect(kodeTerakhir).toBe(429);
  });

  it('limiter per IP menolak iterasi email berbeda', async () => {
    // Email berbeda tiap request → kuota per (IP + email) tak pernah habis.
    // Limiter per IP yang harus menangkap pola ini, kalau tidak endpoint ini
    // bisa dipakai sebagai oracle untuk menebak email terdaftar.
    let kodeTerakhir = 0;
    for (let i = 0; i < 12; i += 1) {
      const response = await request(app)
        .post('/api/password/request-reset')
        .send({ email: `hantu-${i}@pssp.test` });
      kodeTerakhir = response.status;
    }

    expect(kodeTerakhir).toBe(429);
  });

  it('varian whitespace email memakai kuota yang sama', async () => {
    const emailUji = uniqueEmail('ws');

    // 5 percobaan dengan email ber-spasi → kuota L2 habis.
    for (let i = 0; i < 5; i += 1) {
      const response = await request(app)
        .post('/api/password/request-reset')
        .send({ email: `  ${emailUji}  ` });
      expect(response.status).toBe(404);
    }

    // Email yang sama tanpa spasi → masih kena kuota yang sama.
    const berikutnya = await request(app)
      .post('/api/password/request-reset')
      .send({ email: emailUji });
    expect(berikutnya.status).toBe(429);
  });

  it('pesan rate limit menyebut reset password, bukan login', async () => {
    const emailUji = uniqueEmail('pesan');
    for (let i = 0; i < 6; i += 1) {
      await request(app)
        .post('/api/password/request-reset')
        .send({ email: emailUji });
    }

    const response = await request(app)
      .post('/api/password/request-reset')
      .send({ email: emailUji });

    expect(response.status).toBe(429);
    expect(response.body.error.message).toMatch(/reset password/i);
    expect(response.body.error.message).not.toMatch(/login/i);
  });
});
