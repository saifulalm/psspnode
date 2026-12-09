import 'dotenv/config';
import { z } from 'zod';

/**
 * Konfigurasi environment server — divalidasi sekali saat boot.
 *
 * Gagal validasi harus menghentikan proses (bukan berjalan dengan konfigurasi
 * half-baked), karena itu `parse` (bukan `safeParse`) yang dipakai.
 *
 * Catatan: `envSchema` juga diekspor supaya aturan produksi bisa diuji
 * tanpa mengubah `process.env` global.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4010),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
    SESSION_SECRET: z.string().min(16, 'SESSION_SECRET minimal 16 karakter'),
    WEB_ORIGIN: z.string().default('http://localhost:5050'),
    /** Daftar origin CORS dipisah koma; bila kosong, pakai WEB_ORIGIN. */
    CORS_ORIGINS: z.string().optional(),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  })
  .superRefine((value, ctx) => {
    // Di produksi, tautan reset password dibangun dari WEB_ORIGIN. Kalau
    // nilai bawaan dipakai (localhost), tautan yang diserahkan ke user
    // menunjuk ke localhost — reset mustahil. WEB_ORIGIN juga mengikat
    // CORS, jadi nilainya tidak bisa seenaknya diubah.
    if (value.NODE_ENV === 'production' && value.WEB_ORIGIN.includes('localhost')) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGIN'],
        message:
          'WEB_ORIGIN wajib menunjuk host produksi (bukan localhost) saat NODE_ENV=production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
