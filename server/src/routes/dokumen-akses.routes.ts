import { Router } from 'express';
import { z } from 'zod';
import {
  bacaPengaturanHandler,
  setelPasswordHandler,
  simpanPengaturanHandler,
  tautanUnduhHandler,
  verifikasiUnduhHandler,
} from '../controllers/dokumen-akses.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requirePermission, requireRole } from '../middleware/rbac';
import { validateBody } from '../middleware/errorHandler';

/**
 * Router pengaturan akses dokumen (`/api/dokumen-akses`).
 *
 * Membaca aturan boleh siapa saja yang login (viewer butuh tahu mode aktif);
 * MENGUBAH aturan hanya administrator. Verifikasi kata sandi unduh hanya
 * administrator — pengguna lain meminta tautan dari administrator.
 */

const pengaturanSchema = z
  .object({
    mode_unduh: z.enum(['bebas', 'perlu_password', 'diblokir']),
    izinkan_klik_kanan: z.boolean().optional(),
    masa_tiket_detik: z.coerce.number().int().min(15).max(900).optional(),
    catatan: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const verifikasiSchema = z
  .object({
    filename: z.string().trim().min(1).max(255),
    password: z.string().min(1).max(200),
  })
  .strict();

export const dokumenAksesRouter = Router();

dokumenAksesRouter.get('/pengaturan', requireAuth, bacaPengaturanHandler);

dokumenAksesRouter.put(
  '/pengaturan',
  requireAuth,
  requireCsrf,
  requireRole('administrator'),
  validateBody(pengaturanSchema),
  simpanPengaturanHandler,
);

// Route statis `/password` & `/tautan` sebelum apa pun yang memakai `:filename`.
dokumenAksesRouter.put(
  '/password',
  requireAuth,
  requireCsrf,
  requireRole('administrator'),
  validateBody(
    z.object({ password: z.string().max(200) }).strict(),
  ),
  setelPasswordHandler,
);

dokumenAksesRouter.post(
  '/verifikasi',
  requireAuth,
  requireCsrf,
  requirePermission('dokumen', 'view'),
  validateBody(verifikasiSchema),
  verifikasiUnduhHandler,
);

dokumenAksesRouter.get(
  '/tautan/:filename',
  requireAuth,
  requirePermission('dokumen', 'view'),
  tautanUnduhHandler,
);
