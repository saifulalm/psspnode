import { Router } from 'express';
import {
  createBeasiswaHandler,
  deleteBeasiswaHandler,
  getBeasiswaHandler,
  listBeasiswaHandler,
  listPesertaBeasiswaHandler,
  printBeasiswaHandler,
  updateBeasiswaHandler,
} from '../controllers/beasiswa.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { requireFiturSiswa } from '../middleware/fiturSiswa';
import { validateBody, validateQuery } from '../middleware/errorHandler';
import { beasiswaQuerySchema } from '../repositories/query.schema';
import {
  beasiswaSchema,
  beasiswaUpdateSchema,
} from '../services/beasiswa.mutation.service';

/**
 * Router Beasiswa.
 * RBAC ditegakkan di server — menyembunyikan tombol di UI bukan penjaga tunggal.
 */
export const beasiswaRouter = Router();

// Role siswa hanya melihat modul yang diaktifkan administrator untuk dirinya.
beasiswaRouter.use(requireAuth, requireFiturSiswa('beasiswa'));

beasiswaRouter.get(
  '/',
  requireAuth,
  requirePermission('beasiswa', 'list'),
  validateQuery(beasiswaQuerySchema),
  listBeasiswaHandler,
);

// Daftar yang dikelompokkan per PESERTA — dipakai halaman Profil
// Beasiswa supaya jenjang S1 & S2 milik peserta yang sama tampil
// bersama. Route didaftarkan SEBELUM `/:id` supaya path `/peserta`
// tidak tertangkap sebagai parameter `id`.
beasiswaRouter.get(
  '/peserta',
  requireAuth,
  requirePermission('beasiswa', 'list'),
  validateQuery(beasiswaQuerySchema),
  listPesertaBeasiswaHandler,
);

beasiswaRouter.post(
  '/',
  requireAuth,
  requireCsrf,
  requirePermission('beasiswa', 'add'),
  validateBody(beasiswaSchema),
  createBeasiswaHandler,
);

beasiswaRouter.get(
  '/:id',
  requireAuth,
  requirePermission('beasiswa', 'view'),
  getBeasiswaHandler,
);

beasiswaRouter.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requirePermission('beasiswa', 'edit'),
  validateBody(beasiswaUpdateSchema),
  updateBeasiswaHandler,
);

beasiswaRouter.delete(
  '/:id',
  requireAuth,
  requireCsrf,
  requirePermission('beasiswa', 'delete'),
  deleteBeasiswaHandler,
);

// Print preview hanya butuh izin `printpreview` (bukan `view`), mengikuti ACL
// legacy: semua role punya `printpreview`, tapi hanya administrator yang punya
// `add`/`edit`/`delete`.
beasiswaRouter.post(
  '/:id/print',
  requireAuth,
  requirePermission('beasiswa', 'printpreview'),
  printBeasiswaHandler,
);
