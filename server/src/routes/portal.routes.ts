import { Router } from 'express';
import {
  getPortalProfilHandler,
  updatePortalProfilHandler,
} from '../controllers/portal.controller';
import { aksesSiswaSendiriHandler } from '../controllers/siswa-akses.controller';
import { portalOverviewHandler } from '../controllers/user-admin.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { validateBody } from '../middleware/errorHandler';
import { portalProfilSchema } from '../services/portal.schema';

/**
 * Router portal mahasiswa.
 *
 * Membaca data milik akun yang login (`req.session.user`); role diverifikasi
 * di service. Satu-satunya mutasi yang diizinkan adalah profil kontak dan
 * domisili milik mahasiswa itu sendiri.
 */
export const portalRouter = Router();

portalRouter.get('/me', requireAuth, portalOverviewHandler);
portalRouter.get('/profil', requireAuth, getPortalProfilHandler);

// Akses fitur milik siswa yang login — sumber kebenaran menu portal.
portalRouter.get('/akses', requireAuth, aksesSiswaSendiriHandler);
portalRouter.patch(
  '/profil',
  requireAuth,
  requireCsrf,
  validateBody(portalProfilSchema),
  updatePortalProfilHandler,
);
