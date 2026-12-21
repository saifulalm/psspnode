import { Router } from 'express';
import {
  gantiPasswordHandler,
  requestPasswordResetHandler,
  resetPasswordHandler,
} from '../controllers/password.controller';
import { validateBody } from '../middleware/errorHandler';
import { requireCsrf } from '../middleware/auth';
import {
  passwordResetIpRateLimiter,
  passwordResetRateLimiter,
} from '../middleware/rateLimit';
import {
  gantiPasswordSchema,
  requestResetSchema,
  resetPasswordSchema,
} from '../services/password.schema';

/**
 * Router modul password manager (`/api/password`).
 *
 * PENTING: endpoint `request-reset` & `reset` **tidak** memakai
 * `requireAuth` maupun `requireCsrf` — pengguna yang lupa password tidak punya
 * session, dan endpoint ini justru dibuat untuk dia. Otorisasi diberikan
 * oleh token reset itu sendiri (single-use, berlaku 1 hari).
 *
 * Endpoint `ganti` BERBEDA: dipakai pengguna yang sudah login (akun dengan
 * kata sandi awal `Pssp123` yang wajib diganti saat masuk pertama). Jadi
 * endpoint ini memerlukan session + CSRF.
 */
export const passwordRouter = Router();

passwordRouter.post(
  '/request-reset',
  // Dua lapis proteksi: per IP (mencegah iterasi email berbeda) lalu per
  // (IP + email) (mencegah spam untuk satu email).
  passwordResetIpRateLimiter,
  passwordResetRateLimiter,
  validateBody(requestResetSchema),
  requestPasswordResetHandler,
);

passwordRouter.post('/reset', validateBody(resetPasswordSchema), resetPasswordHandler);

passwordRouter.post(
  '/ganti',
  // Mutasi → wajib CSRF (double-submit) seperti mutasi lain.
  requireCsrf,
  validateBody(gantiPasswordSchema),
  gantiPasswordHandler,
);
