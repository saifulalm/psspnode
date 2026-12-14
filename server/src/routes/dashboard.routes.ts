import { Router } from 'express';
import {
  dashboardStatsHandler,
  dashboardAnalyticsHandler,
  dashboardAnalyticsDetailHandler,
  dashboardDemografiHandler,
  dashboardProvinsiHandler,
} from '../controllers/dashboard.controller';
import { requireAuth } from '../middleware/auth';
import { requireDashboardAccess } from '../middleware/rbac';
import { validateQuery } from '../middleware/errorHandler';
import {
  dashboardAnalyticsDetailQuerySchema,
  dashboardAnalyticsQuerySchema,
  dashboardDemografiQuerySchema,
  dashboardProvinsiQuerySchema,
} from '../repositories/query.schema';

/**
 * Router dashboard.
 * Statistik dashboard dibatasi row-scope user (dihitung di service).
 *
 * `requireDashboardAccess` dipakai karena halaman `home` adalah halaman
 * exclude di legacy (route-nya boleh diakses semua role), tetapi ISI
 * dashboard hanya untuk role Administrator/Kemendagri/Provinsi/KabKota.
 */
export const dashboardRouter = Router();

dashboardRouter.get('/stats', requireAuth, requireDashboardAccess(), dashboardStatsHandler);

dashboardRouter.get(
  '/analytics',
  requireAuth,
  requireDashboardAccess(),
  validateQuery(dashboardAnalyticsQuerySchema),
  dashboardAnalyticsHandler,
);

dashboardRouter.get(
  '/analytics/demografi',
  requireAuth,
  requireDashboardAccess(),
  validateQuery(dashboardDemografiQuerySchema),
  dashboardDemografiHandler,
);

dashboardRouter.get(
  '/analytics/provinsi',
  requireAuth,
  requireDashboardAccess(),
  validateQuery(dashboardProvinsiQuerySchema),
  dashboardProvinsiHandler,
);

dashboardRouter.get(
  '/analytics/detail',
  requireAuth,
  requireDashboardAccess(),
  validateQuery(dashboardAnalyticsDetailQuerySchema),
  dashboardAnalyticsDetailHandler,
);
