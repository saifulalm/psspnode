import { Router } from 'express';
import {
  cocokAkademikHandler,
  createJurusanHandler,
  createUniversitasHandler,
  deleteJurusanHandler,
  deleteUniversitasHandler,
  getAkademikRingkasanHandler,
  getSebaranHandler,
  getUniversitasHandler,
  listJurusanHandler,
  listUniversitasHandler,
  updateJurusanHandler,
  updateUniversitasHandler,
} from '../controllers/akademik.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { requireFiturSiswa } from '../middleware/fiturSiswa';
import { validateBody, validateQuery } from '../middleware/errorHandler';
import {
  cocokAkademikQuerySchema,
  jurusanQuerySchema,
  universitasQuerySchema,
} from '../repositories/query.schema';
import {
  jurusanSchema,
  jurusanUpdateSchema,
  universitasSchema,
  universitasUpdateSchema,
} from '../services/akademik.mutation.service';

/**
 * Route Profil Universitas & Jurusan.
 *
 * Baca: list + detail (dipakai halaman Profil Universitas, Jurusan, dan
 * panel Sebaran Provinsi). Tulis: CRUD penuh yang dijaga permission per aksi
 * (`add`/`edit`/`delete`) persis seperti matriks ACL legacy.
 */
export const universitasRouter = Router();

// Role siswa hanya melihat modul yang diaktifkan administrator untuk dirinya.
universitasRouter.use(requireAuth, requireFiturSiswa('universitas'));

universitasRouter.get(
  '/',
  requirePermission('universitas', 'list'),
  validateQuery(universitasQuerySchema),
  listUniversitasHandler,
);
universitasRouter.post(
  '/',
  requirePermission('universitas', 'add'),
  validateBody(universitasSchema),
  createUniversitasHandler,
);
universitasRouter.get(
  '/:id',
  requirePermission('universitas', 'view'),
  getUniversitasHandler,
);
universitasRouter.patch(
  '/:id',
  requirePermission('universitas', 'edit'),
  validateBody(universitasUpdateSchema),
  updateUniversitasHandler,
);
universitasRouter.delete(
  '/:id',
  requirePermission('universitas', 'delete'),
  deleteUniversitasHandler,
);

export const jurusanRouter = Router();
// Jurusan & ringkasan akademik termasuk modul "Profil Universitas".
jurusanRouter.use(requireAuth, requireFiturSiswa('universitas'));
jurusanRouter.get(
  '/',
  requirePermission('jurusan', 'list'),
  validateQuery(jurusanQuerySchema),
  listJurusanHandler,
);
jurusanRouter.post(
  '/',
  requirePermission('jurusan', 'add'),
  validateBody(jurusanSchema),
  createJurusanHandler,
);
jurusanRouter.patch(
  '/:id',
  requirePermission('jurusan', 'edit'),
  validateBody(jurusanUpdateSchema),
  updateJurusanHandler,
);
jurusanRouter.delete(
  '/:id',
  requirePermission('jurusan', 'delete'),
  deleteJurusanHandler,
);

export const akademikRouter = Router();
// Jurusan & ringkasan akademik termasuk modul "Profil Universitas".
akademikRouter.use(requireAuth, requireFiturSiswa('universitas'));
akademikRouter.get(
  '/ringkasan',
  requirePermission('universitas', 'list'),
  getAkademikRingkasanHandler,
);
akademikRouter.get(
  '/sebaran',
  requirePermission('universitas', 'list'),
  getSebaranHandler,
);
akademikRouter.get(
  '/cocok',
  requirePermission('universitas', 'list'),
  validateQuery(cocokAkademikQuerySchema),
  cocokAkademikHandler,
);
