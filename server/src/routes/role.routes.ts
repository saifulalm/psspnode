import { Router } from 'express';
import { z } from 'zod';
import {
  daftarRoleHandler,
  matriksRoleHandler,
  metaAksiHandler,
  perbaruiMetaRoleHandler,
  selisihMatriksHandler,
  sinkronkanMatriksHandler,
} from '../controllers/role.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';
import { validateBody } from '../middleware/errorHandler';

/**
 * Router registry role & hak akses.
 *
 * Hanya administrator yang boleh mengakses. Matriks hak akses sendiri
 * ditegakkan dari kode (`ROLE_PAGES` di `@pssp/shared`); router ini
 * menyediakan PENGLIHATAN rinci + penyelarasan tabel `role_permissions` yang
 * display-only.
 */
const metaRoleSchema = z
  .object({
    display_name: z.string().trim().max(80).optional(),
    description: z.string().trim().max(240).optional(),
  })
  .strict();

export const roleRouter = Router();

roleRouter.use(requireAuth, requireRole('administrator'));

// Route statis harus didaftarkan SEBELUM `/:role` supaya path
// `/matrix/actions` tidak tertangkap sebagai parameter role.
roleRouter.get('/matrix/actions', metaAksiHandler);
roleRouter.get('/matrix/selisih', selisihMatriksHandler);
roleRouter.post('/matrix/sinkron', requireCsrf, sinkronkanMatriksHandler);

roleRouter.get('/', daftarRoleHandler);
roleRouter.get('/:role/matrix', matriksRoleHandler);
roleRouter.patch('/:role', requireCsrf, validateBody(metaRoleSchema), perbaruiMetaRoleHandler);
