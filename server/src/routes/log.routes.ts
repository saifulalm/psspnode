import { Router } from 'express';
import { listAppLogsHandler, listAuditLogsHandler } from '../controllers/log.controller';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { validateQuery } from '../middleware/errorHandler';
import { logQuerySchema } from '../repositories/query.schema';

/**
 * Router log aplikasi & jejak audit (READ-ONLY).
 *
 * ACL legacy memberi `list` + `view` untuk `app_logs` dan `audit_log` pada
 * semua role, jadi endpoint ini hanya butuh login + izin baca.
 */
export const logRouter = Router();

logRouter.get(
  '/app_logs',
  requireAuth,
  requirePermission('app_logs', 'list'),
  validateQuery(logQuerySchema),
  listAppLogsHandler,
);

logRouter.get(
  '/audit_log',
  requireAuth,
  requirePermission('audit_log', 'list'),
  validateQuery(logQuerySchema),
  listAuditLogsHandler,
);
