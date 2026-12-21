import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { AppError } from '../lib/errors';
import { writeAudit } from './audit.service';
import { normalizeBcryptHash } from './auth.service';
import { env } from '../config/env';

/**
 * Service reset password (modul `passwordmanager`).
 *
 * Paritas dengan legacy `app/controllers/PasswordmanagerController.php`:
 * - legacy membuat `password_reset_key` berformat `md5(key . APP_ID)` dan
 *   mengisinya ke kolom `users.password_reset_key`,
 * - masa berlaku token 1 hari (`format_date("+1day")`),
 * - masa berlaku password setelah diganti 3 bulan (`format_date("3 months")`).
 *
 * PENDEKATAN BARU (sengaja menyimpang dari legacy):
 * - token dibuat acak (32 byte) memakai `crypto.randomBytes`,
 * - yang DISIMPAN ke database adalah hash SHA-256 token tersebut, bukan
 *   md5+garam statis. md5 tidak lagi layak untuk token reset modern, dan
 *   `APP_ID` adalah konstanta legacy yang tidak ada di sistem baru.
 * - nilai token mentah hanya muncul di tautan yang dikirim ke user; kalau
 *   tautan bocor (mis. dari log), penyerang tetap butuh hash-nya yang tak
 *   pernah ditulis di mana pun.
 *
 * Aturan audit (batasan skill `pssp-nodejs-project-ops`):
 * - setiap mutasi `users` menulis `audit_log` **dan** `app_logs`,
 * - token mentah maupun hash password **tidak pernah** masuk audit.
 */

/** Masa berlaku token reset: 1 hari (paritas legacy `format_date("+1day")`). */
export const PASSWORD_RESET_TTL_MS = 24 * 60 * 60 * 1000;

/** Masa berlaku password setelah diganti: 3 bulan (paritas legacy). */
export const PASSWORD_EXPIRE_AFTER_RESET_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Nama tabel log yang memuat tautan reset password.
 *
 * Baris bertipe ini adalah SATU-SATUNYA tempat tautan reset hidup (mode
 * "link", lihat spec §4.1) — karena itu baris ini perlu perlakuan khusus:
 * - tidak boleh dihapus (aturan soft delete), hanya di-redaksi,
 * - hanya boleh dibaca role `administrator` (lihat `log.service`).
 */
export const PASSWORD_RESET_LINK_TABLE = 'password_reset_link';

/**
 * Pesan pengganti ketika tautan reset di-redaksi.
 *
 * Dipakai saat token sudah dipakai: nilai tautan dihapus (null) tapi jejaknya
 * tetap ada sebagai bukti bahwa permintaan reset pernah dibuat.
 */
export const REDACTED_LOG_MESSAGE = 'Tautan reset password telah disamarkan (token sudah dipakai)';

/** Jumlah digit bcrypt yang dipakai — sama dengan `auth.service` & seed. */
const BCRYPT_ROUNDS = 10;

/**
 * Buat token reset acak.
 *
 * 32 byte acak → 64 karakter heksadesimal. Nilai inilah yang marched
 * (dibagikan) ke user; yang disimpan di database hanya hash-nya.
 */
export function generateResetToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Hash token reset dengan SHA-256.
 *
 * Deterministik — jadi pencarian user berdasarkan token bisa memakai
 * perbandingan langsung, tanpa perlu decrypt.
 */
export function hashResetToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Susun tautan reset password yang dikirim ke user.
 *
 * Paritas legacy: `SITE_ADDR . "Passwordmanager/updatepassword?key=…&email=…&user=…"`.
 * Semua parameter di-URL-encode karena `user` bisa mengandung spasi.
 */
export function buildResetUrl(token: string, email: string, userName: string): string {
  // Parameter di-URL-encode satu per satu agar spasi menjadi `%20`
  // (bukan `+` seperti `URLSearchParams`) — lebih eksplisit dan enak dibaca
  // saat tautan disalin manual oleh operator.
  return (
    `${env.WEB_ORIGIN}/passwordmanager/updatepassword` +
    `?key=${encodeURIComponent(token)}` +
    `&email=${encodeURIComponent(email)}` +
    `&user=${encodeURIComponent(userName)}`
  );
}

/** Konteks request untuk pencatatan audit. */
export interface PasswordResetContext {
  /** Alamat IP server (untuk `audit_log.server_ip`). */
  serverIp?: string | null;
  /** URL request (untuk `audit_log`/`app_logs.request_url`). */
  requestUrl?: string | null;
}

/**
 * Minta tautan reset password untuk sebuah email.
 *
 * Mengembalikan **hanya** metadata permintaan — tautan reset itu sendiri
 * TIDAK dikembalikan ke pemanggil. Alasannya (temuan code review R9):
 * endpoint ini tanpa autentikasi, jadi kalau token ikut di response, siapa pun
 * bisa meminta tautan untuk email admin lalu mengubah password-nya — takeover
 * akun tanpa akses email.
 *
 * Tautan hanya hidup di baris `app_logs` bertipe `password_reset_link`, yang
 * hanya boleh dibaca role `administrator` (operator).
 *
 * @throws AppError 404 bila email tidak terdaftar.
 */
export async function requestPasswordReset(input: {
  email: string;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<{ email: string; expiresAt: Date }> {
  const email = input.email.trim();

  // Cari user case-insensitive — form login legacy juga begitu.
  const user = await prisma.users.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, deleted_at: null },
  });

  if (!user) {
    // Paritas legacy: pesan "The email address is not registered on the system".
    // Kode error dibedakan dari 404 generik supaya frontend bisa memberi
    // pesan yang tepat (email belum terdaftar vs sumber daya tidak ada).
    throw new AppError(
      404,
      'EMAIL_NOT_REGISTERED',
      'The email address is not registered on the system',
    );
  }

  const token = generateResetToken();
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
  const tokenHash = hashResetToken(token);

  const resetUrl = buildResetUrl(token, user.email, user.name);

  // Mutasi `users` + audit + baris log terjadi dalam SATU transaksi — kalau audit
  // gagal, password_reset_key tidak boleh tertinggal ter-set tanpa jejak.
  await prisma.$transaction(async (tx) => {
    await tx.users.update({
      where: { id: user.id },
      data: {
        password_reset_key: tokenHash,
        password_expire_date: expiresAt,
      },
    });

    // Audit mutasi `users` — TANPA nilai token (hanya penanda bahwa key
    // sudah diatur), supaya token tidak bocor lewat log.
    await writeAudit({
      table: 'users',
      action: 'UPDATE',
      recordId: String(user.id),
      oldData: { passwordResetKeyDiatur: false },
      newData: {
        passwordResetKeyDiatur: true,
        passwordExpireDate: expiresAt.toISOString(),
      },
      userId: Number(user.id),
      serverIp: input.serverIp ?? null,
      requestUrl: input.requestUrl ?? null,
      tx,
    });

    // Tautan reset dicatat di baris `app_logs` terpisah — ini tempat operator
    // mengambil tautan untuk diteruskan ke user (mode "link", lihat spec §4.1).
    //
    // Baris tautan LAMA untuk user yang sama disamarkan lebih dulu: token
    // sebelumnya sudah tidak berlaku (password_reset_key ditimpa), jadi
    // membiarkannya aktif hanya membuat operator salah mengambil tautan basi.
    await tx.appLogs.updateMany({
      where: { table_name: PASSWORD_RESET_LINK_TABLE, record_id: String(user.id) },
      data: { request_data: null, request_msg: REDACTED_LOG_MESSAGE },
    });

    await tx.appLogs.create({
      data: {
        timestamp: new Date(),
        action: 'INSERT',
        table_name: PASSWORD_RESET_LINK_TABLE,
        record_id: String(user.id),
        user_id: String(user.id),
        server_ip: input.serverIp ?? null,
        request_url: input.requestUrl ?? null,
        request_data: JSON.stringify({
          resetUrl,
          expiresAt: expiresAt.toISOString(),
        }),
        request_completed: 'true',
      },
    });
  });

  // Tautan sengaja TIDAK dikembalikan.
  return { email: user.email, expiresAt };
}

/**
 * Ganti kata sandi oleh pengguna yang sedang login.
 *
 * Dipakai untuk kasus "akun dibuat dengan kata sandi awal, wajib diganti
 * saat masuk pertama". Berbeda dari `resetPassword`, fungsi ini tidak butuh
 * token reset — sesi sudah ada dan identitas pengguna sudah terbukti
 * (password lama dicocokkan).
 *
 * Setelah berhasil, flag `must_change_password` dimatikan sehingga akun
 * bebas memakai aplikasi.
 *
 * @param input Data pengguna & kata sandi baru.
 */
export async function gantiPasswordSendiri(input: {
  userId: number;
  passwordLama: string;
  password: string;
  cpassword: string;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<void> {
  if (input.password !== input.cpassword) {
    throw new AppError(
      400,
      'PASSWORD_MISMATCH',
      'Your password confirmation is not consistent',
    );
  }

  const user = await prisma.users.findFirst({
    where: { id: BigInt(input.userId), deleted_at: null },
  });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
  }

  // Password lama WAJIB dicocokkan — tanpa ini, siapa pun yang punya sesi
  // (mis. lewat XSS) bisa mengubah kata sandi akun lain.
  const cocokLama = await bcrypt.compare(
    input.passwordLama,
    normalizeBcryptHash(user.password),
  );
  if (!cocokLama) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Kata sandi lama salah');
  }

  // Menolak kata sandi yang sama dengan yang lama — tidak ada gunanya.
  const samaDenganLama = await bcrypt.compare(input.password, user.password);
  if (samaDenganLama) {
    throw new AppError(
      422,
      'PASSWORD_UNCHANGED',
      'Kata sandi baru harus berbeda dari kata sandi lama.',
    );
  }

  const newHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.users.update({
      where: { id: user.id },
      data: {
        password: newHash,
        must_change_password: false,
        password_expire_date: new Date(Date.now() + PASSWORD_EXPIRE_AFTER_RESET_MS),
      },
    });

    // Hash password TIDAK pernah ditulis ke log.
    await writeAudit({
      table: 'users',
      action: 'UPDATE',
      recordId: String(user.id),
      oldData: { passwordDiubah: false },
      newData: { passwordDiubah: true, mustChangePassword: false },
      userId: input.userId,
      serverIp: input.serverIp ?? null,
      requestUrl: input.requestUrl ?? null,
      tx,
    });
  });
}

/**
 * Tetapkan kata sandi baru memakai token reset.
 *
 * Token bersifat single-use: setelah berhasil dipakai, `password_reset_key`
 * dikosongkan sehingga token yang sama tidak bisa dipakai lagi.
 *
 * @throws AppError 400 bila konfirmasi tidak cocok atau token tak valid,
 * @throws AppError 410 bila token kedaluwarsa.
 */
export async function resetPassword(input: {
  key: string;
  password: string;
  cpassword: string;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<void> {
  // Token kosong — paritas legacy: "Invalid Password Reset Key".
  if (!input.key) {
    throw new AppError(400, 'INVALID_RESET_KEY', 'Invalid Password Reset Key');
  }

  // Konfirmasi kata sandi dicek lebih dulu — pesan legacy memakai kata
  // "not consistent" (bukan "tidak cocok").
  if (input.password !== input.cpassword) {
    throw new AppError(
      400,
      'PASSWORD_MISMATCH',
      'Your password confirmation is not consistent',
    );
  }

  const tokenHash = hashResetToken(input.key);
  const user = await prisma.users.findFirst({
    where: { password_reset_key: tokenHash, deleted_at: null },
  });

  if (!user) {
    // Paritas legacy: "Invalid Password Reset Key".
    throw new AppError(400, 'INVALID_RESET_KEY', 'Invalid Password Reset Key');
  }

  if (!user.password_expire_date || user.password_expire_date.getTime() <= Date.now()) {
    // Paritas legacy: "Password reset key has expired. Please start a new password request".
    throw new AppError(
      410,
      'RESET_KEY_EXPIRED',
      'Password reset key has expired. Please start a new password request',
    );
  }

  const newHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  // Mutasi `users` + audit + redaksi log terjadi dalam SATU transaksi — kalau
  // audit gagal, perubahan password tidak boleh tertinggal tanpa jejak.
  await prisma.$transaction(async (tx) => {
    await tx.users.update({
      where: { id: user.id },
      data: {
        password: newHash,
        password_reset_key: null,
        password_expire_date: new Date(Date.now() + PASSWORD_EXPIRE_AFTER_RESET_MS),
      },
    });

    // Audit mutasi `users` — hash password TIDAK pernah ditulis ke log.
    await writeAudit({
      table: 'users',
      action: 'UPDATE',
      recordId: String(user.id),
      oldData: { passwordDiubah: false, resetKeyDiatur: true },
      newData: { passwordDiubah: true, resetKeyDihapus: true },
      userId: Number(user.id),
      serverIp: input.serverIp ?? null,
      requestUrl: input.requestUrl ?? null,
      tx,
    });

    // Tautan reset yang sudah dipakai di-SAMARKAN, bukan dihapus — baris log
    // adalah jejak audit, tidak boleh ada hard delete. Nilai tautan (token)
    // dihapus supaya tidak bisa dipakai ulang.
    await tx.appLogs.updateMany({
      where: { table_name: PASSWORD_RESET_LINK_TABLE, record_id: String(user.id) },
      data: { request_data: null, request_msg: REDACTED_LOG_MESSAGE },
    });
  });
}
