import { Router } from 'express';
import {
  dokumenRingkasanHandler,
  dokumenUploadOptionsHandler,
  dokumenUploadRingkasanHandler,
  getDokumenHandler,
  getDokumenUploadHandler,
  listDokumenHandler,
  listDokumenUploadHandler,
} from '../controllers/dokumen.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { validateQuery } from '../middleware/errorHandler';
import {
  dokumenQuerySchema,
  dokumenUploadQuerySchema,
} from '../repositories/query.schema';

/**
 * Router Arsip & Dokumen (READ-ONLY).
 *
 * ACL legacy: `dokumen` dan `dokumen_upload` memberi `list` + `view` pada
 * role yang berwenang. Endpoint tulis (unggah/hapus berkas) belum dimigrasi.
 */
export const dokumenRouter = Router();

dokumenRouter.get(
  '/dokumen',
  requireAuth,
  requirePermission('dokumen', 'list'),
  validateQuery(dokumenQuerySchema),
  listDokumenHandler,
);

dokumenRouter.get(
  '/dokumen/ringkasan',
  requireAuth,
  requirePermission('dokumen', 'list'),
  dokumenRingkasanHandler,
);

dokumenRouter.get(
  '/dokumen/:id',
  requireAuth,
  requirePermission('dokumen', 'view'),
  getDokumenHandler,
);

dokumenRouter.get(
  '/dokumen-upload/options',
  requireAuth,
  requirePermission('dokumen_upload', 'list'),
  dokumenUploadOptionsHandler,
);

dokumenRouter.get(
  '/dokumen-upload/ringkasan',
  requireAuth,
  requirePermission('dokumen_upload', 'list'),
  dokumenUploadRingkasanHandler,
);

dokumenRouter.get(
  '/dokumen-upload',
  requireAuth,
  requirePermission('dokumen_upload', 'list'),
  validateQuery(dokumenUploadQuerySchema),
  listDokumenUploadHandler,
);

dokumenRouter.get(
  '/dokumen-upload/:id',
  requireAuth,
  requirePermission('dokumen_upload', 'view'),
  getDokumenUploadHandler,
);
