import type { Request, Response } from 'express';
import {
  gantiPasswordSendiri,
  requestPasswordReset,
  resetPassword,
} from '../services/password-reset.service';
import type {
  GantiPasswordInput,
  RequestResetInput,
  ResetPasswordInput,
} from '../services/password.schema';
import { unauthorized } from '../lib/errors';

/**
 * Controller modul password manager.
 *
 * Kedua endpoint **tidak** memerlukan session login — justru itu tujuan
 * modul ini (user yang lupa password tidak bisa login). Otorisasi diberikan
 * oleh token reset itu sendiri.
 */

/**
 * POST /api/password/request-reset
 *
 * Membuat tautan reset password untuk sebuah email.
 *
 * Balasan HANYA memuat metadata (`sent`, `email`, `expiresAt`) — tautan
 * reset **tidak** dikembalikan ke pemanggil (mode "link", lihat spec §4.1):
 * endpoint ini tanpa autentikasi, jadi mengembalikan token mentah akan
 * memungkinkan takeover akun tanpa akses email. Tautan tersimpan di
 * `app_logs` dan hanya bisa dibaca role `administrator`.
 */
export async function requestPasswordResetHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as RequestResetInput;

  const hasil = await requestPasswordReset({
    email: body.email,
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  });

  res.json({
    data: {
      sent: true,
      email: hasil.email,
      expiresAt: hasil.expiresAt.toISOString(),
    },
  });
}

/** POST /api/password/reset — menetapkan kata sandi baru lewat token. */
export async function resetPasswordHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as ResetPasswordInput;

  await resetPassword({
    key: body.key,
    password: body.password,
    cpassword: body.cpassword,
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  });

  res.json({ data: { success: true } });
}

/**
 * POST /api/password/ganti — pengguna yang sudah login mengganti kata
 * sandinya sendiri.
 *
 * Dipakai untuk kasus "akun dibuat dengan kata sandi awal, wajib diganti
 * saat masuk pertama". Endpoint ini memerlukan session login yang valid
 * DAN kata sandi lama yang benar.
 */
export async function gantiPasswordHandler(req: Request, res: Response): Promise<void> {
  const user = req.session?.user;
  if (!user) {
    throw unauthorized();
  }

  const body = req.body as GantiPasswordInput;

  await gantiPasswordSendiri({
    userId: user.id,
    passwordLama: body.password_lama,
    password: body.password,
    cpassword: body.cpassword,
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  });

  // Flag pada session ikut dimatikan — kalau tidak, guard server masih
  // menolak semua endpoint lain walau password sudah diganti.
  req.session.user = { ...user, wajib_ganti_password: false };

  res.json({ data: { success: true } });
}
