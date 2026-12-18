import { Router } from 'express';
import {
  datasetsHandler,
  detailHandler,
  duplikatHandler,
  hapusHandler,
  listHandler,
  nilaiHandler,
  queryHandler,
  simpanHandler,
  ubahHandler,
} from '../controllers/reports.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requireReportAccess } from '../middleware/rbac';
import { validateBody, validateQuery } from '../middleware/errorHandler';
import {
  laporanNilaiQuerySchema,
  reportsDuplikatSchema,
  reportsQuerySchema,
  reportsSimpanSchema,
  reportsUbahSchema,
} from '../repositories/query.schema';

/**
 * Router Report Center (R26).
 *
 * Endpoint DATA (`/datasets`, `/nilai`, `/query`) memakai
 * `requireReportAccess()` — role tanpa hak isi dashboard tetap boleh
 * lewat, tapi jawabannya kosong (fail-closed row-scope), bukan 403, supaya
 * shell aplikasi tak terkunci.
 *
 * Endpoint KONFIGURASI (CRUD report pribadi) hanya butuh login — report
 * pribadi bukan data lintas wilayah, jadi semua role yang login boleh
 * mengelola reportnya sendiri. Mutasi wajib lewat `requireCsrf`.
 */
export const reportsRouter = Router();

reportsRouter.get(
  '/datasets',
  requireAuth,
  requireReportAccess(),
  datasetsHandler,
);

reportsRouter.get(
  '/nilai',
  requireAuth,
  requireReportAccess(),
  validateQuery(laporanNilaiQuerySchema),
  nilaiHandler,
);

reportsRouter.post(
  '/query',
  requireAuth,
  requireReportAccess(),
  validateBody(reportsQuerySchema),
  queryHandler,
);

reportsRouter.get('/', requireAuth, listHandler);

reportsRouter.get('/:id', requireAuth, detailHandler);

reportsRouter.post(
  '/',
  requireAuth,
  requireCsrf,
  validateBody(reportsSimpanSchema),
  simpanHandler,
);

reportsRouter.post(
  '/:id/duplikat',
  requireAuth,
  requireCsrf,
  validateBody(reportsDuplikatSchema),
  duplikatHandler,
);

reportsRouter.patch(
  '/:id',
  requireAuth,
  requireCsrf,
  validateBody(reportsUbahSchema),
  ubahHandler,
);

reportsRouter.delete(
  '/:id',
  requireAuth,
  requireCsrf,
  hapusHandler,
);
