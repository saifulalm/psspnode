import { Router } from 'express';
import { listAppLogsHandler, listAuditLogsHandler } from '../controllers/log.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { validateQuery } from '../middleware/errorHandler';
import { logQuerySchema } from '../repositories/query.schema';
import { requireNotSiswa } from '../middleware/blokirSiswa';

/**
 * Router log aplikasi & jejak audit (READ-ONLY).
 *
 * ACL legacy memberi `list` + `view` untuk `app_logs` dan `audit_log` pada
 * semua role, jadi endpoint ini hanya butuh login + izin baca.
 *
 * Role `siswa` tetap dikecualikan: log aplikasi memuat jejak audit seluruh
 * aksi (termasuk aksi administrator) lengkap dengan `old_data`/`new_data` —
 * bukan data pribadi peserta, jadi tak relevan bagi portal mahasiswa. Guard
 * `requireNotSiswa` menutupnya tanpa mengubah matriks ACL, jadi paritas
 * legacy tetap utuh.
 */
export const logRouter = Router();

logRouter.get(
  '/app_logs',
  requireAuth,
  requireNotSiswa(),
  requirePermission('app_logs', 'list'),
  validateQuery(logQuerySchema),
  listAppLogsHandler,
);

logRouter.get(
  '/audit_log',
  requireAuth,
  requireNotSiswa(),
  requirePermission('audit_log', 'list'),
  validateQuery(logQuerySchema),
  listAuditLogsHandler,
);
