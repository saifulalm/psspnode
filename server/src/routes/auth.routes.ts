import { Router } from 'express';
import { z } from 'zod';
import { loginHandler, studentLoginHandler, logoutHandler, meHandler } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/errorHandler';
import { loginRateLimiter } from '../middleware/rateLimit';

/**
 * Router autentikasi.
 * Sesi disimpan pada cookie httpOnly `pssp.sid`.
 *
 * `POST /login` dilindungi rate limiter (5 percobaan per 15 menit per
 * kombinasi IP + username) untuk menghambat brute-force.
 */
export const authRouter = Router();

const loginSchema = z.object({
  username: z.string().min(1, 'Email wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

authRouter.post('/login', loginRateLimiter, validateBody(loginSchema), loginHandler);
authRouter.post('/login/siswa', loginRateLimiter, validateBody(loginSchema), studentLoginHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
