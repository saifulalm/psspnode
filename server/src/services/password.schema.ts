import { z } from 'zod';

/**
 * Skema validasi body endpoint modul password manager.
 *
 * Dipisah dari controller agar controller hanya-boh-urvad handling HTTP.
 */

/** Body permintaan tautan reset password. */
export const requestResetSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email wajib diisi')
    .email('Format email tidak valid'),
});

/**
 * Body penetapan kata sandi baru.
 *
 * `password` dan `cpassword` keduanya wajib — kecocokannya diperiksa di
 * service (pesan error legacy "Your password confirmation is not consistent").
 *
 * `key` TIDAK divalidasi min(1) di sini: legacy menampilkan "Invalid
 * Password Reset Key" untuk key kosong, jadi validasinya berada di service
 * (400, bukan 422).
 */
export const resetPasswordSchema = z.object({
  key: z.string().trim(),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter'),
  cpassword: z.string().min(8, 'Konfirmasi kata sandi minimal 8 karakter'),
});

/** Tipe body permintaan tautan reset. */
export type RequestResetInput = z.infer<typeof requestResetSchema>;

/** Tipe body penetapan kata sandi baru. */
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
