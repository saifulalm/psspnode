import { Router } from 'express';
import { z } from 'zod';
import {
  daftarAksesSiswaHandler,
  detailAksesSiswaHandler,
  ringkasanAksesSiswaHandler,
  simpanAksesSiswaHandler,
} from '../controllers/siswa-akses.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';
import { validateBody, validateQuery } from '../middleware/errorHandler';

/**
 * Router pengaturan akses fitur per siswa.
 *
 * Membaca & mengubah hanya untuk administrator (`users:list` / `users:edit`)
 * — menyembunyikan centang di UI bukan penjaga tunggal, endpoint ini yang
 * menolak role lain dengan 403.
 */
const aksesSchema = z
  .object({
    beasiswa: z.boolean().optional(),
    pembayaran: z.boolean().optional(),
    dokumen: z.boolean().optional(),
    universitas: z.boolean().optional(),
  })
  .strict();

/** Query daftar Akses Siswa. */
const daftarSchema = z.object({
  cari: z.string().trim().max(120).optional(),
  provinsi: z.string().trim().max(120).optional(),
  status: z.enum(['semua', 'diatur', 'otomatis', 'dimatikan']).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export const aksesSiswaRouter = Router();

aksesSiswaRouter.get(
  '/',
  requireAuth,
  requireRole('administrator'),
  validateQuery(daftarSchema),
  daftarAksesSiswaHandler,
);

// Route statis harus didaftarkan SEBELUM `/:siswaId` supaya path
// `/ringkasan` tidak tertangkap sebagai parameter id.
aksesSiswaRouter.get(
  '/ringkasan',
  requireAuth,
  requireRole('administrator'),
  ringkasanAksesSiswaHandler,
);

aksesSiswaRouter.get(
  '/:siswaId',
  requireAuth,
  requireRole('administrator'),
  detailAksesSiswaHandler,
);

aksesSiswaRouter.put(
  '/:siswaId',
  requireAuth,
  requireCsrf,
  requireRole('administrator'),
  validateBody(aksesSchema),
  simpanAksesSiswaHandler,
);
