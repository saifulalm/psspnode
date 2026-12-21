import { Router } from 'express';
import {
  createPembayaranHandler,
  deletePembayaranHandler,
  getPembayaranHandler,
  getRincianPembayaranHandler,
  listPembayaranHandler,
  optionsPembayaranHandler,
  printPembayaranHandler,
  updatePembayaranHandler,
} from '../controllers/pembayaran.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { requireFiturSiswa } from '../middleware/fiturSiswa';
import { validateBody, validateQuery } from '../middleware/errorHandler';
import { pembayaranQuerySchema } from '../repositories/query.schema';
import {
  pembayaranSchema,
  pembayaranUpdateSchema,
} from '../services/pembayaran.mutation.service';

/**
 * Router Pembayaran (Invoice & Transkrip).
 *
 * RBAC ditegakkan di server — menyembunyikan tombol di UI bukan penjaga tunggal.
 *
 * Route `/options` didaftarkan SEBELUM `/:id` supaya path `/options` tidak
 * tertangkap sebagai parameter `id`.
 */
export const pembayaranRouter = Router();

// Role siswa hanya melihat modul yang diaktifkan administrator untuk dirinya.
pembayaranRouter.use(requireAuth, requireFiturSiswa('pembayaran'));

pembayaranRouter.get(
  '/',
  requireAuth,
  requirePermission('pembayaran', 'list'),
  validateQuery(pembayaranQuerySchema),
  listPembayaranHandler,
);

pembayaranRouter.get(
  '/options',
  requireAuth,
  requirePermission('pembayaran', 'list'),
  optionsPembayaranHandler,
);

pembayaranRouter.post(
  '/',
  requireAuth,
  requireCsrf,
  requirePermission('pembayaran', 'add'),
  validateBody(pembayaranSchema),
  createPembayaranHandler,
);

pembayaranRouter.get(
  '/:id',
  requireAuth,
  requirePermission('pembayaran', 'view'),
  getPembayaranHandler,
);

pembayaranRouter.get(
  '/:id/rincian',
  requireAuth,
  requirePermission('pembayaran', 'view'),
  getRincianPembayaranHandler,
);

pembayaranRouter.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requirePermission('pembayaran', 'edit'),
  validateBody(pembayaranUpdateSchema),
  updatePembayaranHandler,
);

pembayaranRouter.delete(
  '/:id',
  requireAuth,
  requireCsrf,
  requirePermission('pembayaran', 'delete'),
  deletePembayaranHandler,
);

// Print preview hanya butuh izin `printpreview` — mengikuti ACL legacy:
// semua role punya `printpreview`, tapi hanya administrator yang punya
// `add`/`edit`/`delete`.
pembayaranRouter.post(
  '/:id/print',
  requireAuth,
  requirePermission('pembayaran', 'printpreview'),
  printPembayaranHandler,
);
