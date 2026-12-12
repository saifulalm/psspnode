import { Router } from 'express';
import {
  bulkDeleteSiswaHandler,
  createSiswaHandler,
  deleteSiswaHandler,
  getSiswaHandler,
  listSiswaBeasiswaHandler,
  listSiswaDokumenHandler,
  listSiswaUnggahanHandler,
  listSiswaHandler,
  optionsSiswaHandler,
  updateSiswaHandler,
} from '../controllers/siswa.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { validateBody, validateQuery } from '../middleware/errorHandler';
import { siswaQuerySchema } from '../repositories/query.schema';
import {
  bulkDeleteSchema,
  siswaSchema,
  siswaUpdateSchema,
} from '../services/siswa.mutation.service';

/**
 * Router Siswa.
 * RBAC ditegakkan di server — menyembunyikan tombol di UI bukan penjaga tunggal.
 */
export const siswaRouter = Router();

siswaRouter.get(
  '/',
  requireAuth,
  requirePermission('siswa', 'list'),
  validateQuery(siswaQuerySchema),
  listSiswaHandler,
);

// Route options harus didaftarkan SEBELUM `/:id` supaya path `/options`
// tidak tertangkap sebagai parameter `id`.
siswaRouter.get(
  '/options',
  requireAuth,
  requirePermission('siswa', 'list'),
  optionsSiswaHandler,
);

// Route bulk-delete harus didaftarkan SEBELUM `/:id` supaya path
// `/bulk-delete` tidak tertangkap sebagai parameter `id`.
siswaRouter.post(
  '/bulk-delete',
  requireAuth,
  requireCsrf,
  requirePermission('siswa', 'delete'),
  validateBody(bulkDeleteSchema),
  bulkDeleteSiswaHandler,
);

// Multi-jenjang: SEMUA baris `beasiswa` milik seorang siswa (S1, S2, S3).
// Route harus didaftarkan SEBELUM `/:id` supaya path `/123/beasiswa`
// tidak tertangkap sebagai `id` oleh handler `GET /:id`.
siswaRouter.get(
  '/:id/beasiswa',
  requireAuth,
  requirePermission('beasiswa', 'view'),
  listSiswaBeasiswaHandler,
);

// Dokumen peserta (KTP, FERPA, transkrip, invoice). Route harus
// didaftarkan SEBELUM `/:id` supaya path `/123/dokumen` tidak tertangkap
// sebagai `id` oleh handler `GET /:id`.
siswaRouter.get(
  '/:id/dokumen',
  requireAuth,
  requirePermission('dokumen', 'view'),
  listSiswaDokumenHandler,
);

// Berkas yang diunggah lewat aplikasi (`dokumen_upload`), termasuk jenjang
// dan IP/IPK transkrip. Juga harus SEBELUM `/:id`.
siswaRouter.get(
  '/:id/unggahan',
  requireAuth,
  requirePermission('dokumen', 'view'),
  listSiswaUnggahanHandler,
);

siswaRouter.post(
  '/',
  requireAuth,
  requireCsrf,
  requirePermission('siswa', 'add'),
  validateBody(siswaSchema),
  createSiswaHandler,
);

siswaRouter.get(
  '/:id',
  requireAuth,
  requirePermission('siswa', 'view'),
  getSiswaHandler,
);

siswaRouter.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  requirePermission('siswa', 'edit'),
  validateBody(siswaUpdateSchema),
  updateSiswaHandler,
);

siswaRouter.delete(
  '/:id',
  requireAuth,
  requireCsrf,
  requirePermission('siswa', 'delete'),
  deleteSiswaHandler,
);
