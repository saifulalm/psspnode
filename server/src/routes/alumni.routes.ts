import { Router } from 'express';
import {
  alumniRingkasanHandler,
  getAlumniHandler,
  listAlumniHandler,
} from '../controllers/alumni.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { validateQuery } from '../middleware/errorHandler';
import { alumniQuerySchema } from '../repositories/query.schema';

/**
 * Router modul Alumni (READ-ONLY) — R20.
 *
 * ACL legacy: halaman `alumni` memberi `list` + `view` pada role yang
 * berwenang; `add`/`edit`/`delete` hanya untuk administrator dan ditunda
 * ke R21 (keputusan D2 di spec R20).
 *
 * Row-scope ditegakkan di service layer (`buildAlumniScopePredicate`) —
 * menu disembunyikan saja tak cukup.
 */
export const alumniRouter = Router();

alumniRouter.get(
  '/alumni',
  requireAuth,
  requirePermission('alumni', 'list'),
  validateQuery(alumniQuerySchema),
  listAlumniHandler,
);

alumniRouter.get(
  '/alumni/ringkasan',
  requireAuth,
  requirePermission('alumni', 'list'),
  alumniRingkasanHandler,
);

alumniRouter.get(
  '/alumni/:id',
  requireAuth,
  requirePermission('alumni', 'view'),
  getAlumniHandler,
);
