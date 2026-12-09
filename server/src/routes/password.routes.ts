import { Router } from 'express';
import {
  requestPasswordResetHandler,
  resetPasswordHandler,
} from '../controllers/password.controller';
import { validateBody } from '../middleware/errorHandler';
import {
  passwordResetIpRateLimiter,
  passwordResetRateLimiter,
} from '../middleware/rateLimit';
import {
  requestResetSchema,
  resetPasswordSchema,
} from '../services/password.schema';

/**
 * Router modul password manager (`/api/password`).
 *
 * PENTING: kedua endpoint **tidak** memakai `requireAuth` maupun
 * `requireCsrf` — pengguna yang lupa password tidak punya session, dan
 * endpoint ini justru dibuat untuk dia. Otorisasi diberikan oleh token
 * reset itu sendiri (single-use, berlaku 1 hari).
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
