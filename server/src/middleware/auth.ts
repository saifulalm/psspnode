import type { NextFunction, Request, Response } from 'express';
import type { CurrentUser } from '@pssp/shared';
import { unauthorized, AppError } from '../lib/errors';

/** Deklarasi augmentasi Express agar `req.session` & `req.user` terbaca typed. */
declare module 'express-session' {
  interface SessionData {
    user?: CurrentUser;
    csrfToken?: string;
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: CurrentUser;
    }
  }
}

/**
 * Guard autentikasi.
 * Menolak request tanpa session user dengan 401 `UNAUTHORIZED`.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const user = req.session?.user;
  if (!user) {
    next(unauthorized());
    return;
  }
  req.user = user;
  next();
}

/**
 * Guard "wajib ganti kata sandi".
 *
 * Akun siswa yang dibuat otomatis dengan kata sandi awal (`Pssp123`) punya
 * flag `must_change_password`. Selama flag itu menyala, pengguna hanya boleh
 * memakai endpoint yang memang dibutuhkan untuk mengganti kata sandi —
 * endpoint lain menolak dengan 403.
 *
 * Penegakan dilakukan di SERVER, bukan hanya redirect di frontend: kalau
 * hanya sisi UI, permintaan langsung ke API tetap bisa melewati.
 *
 * Endpoint yang tetap boleh diakses saat flag menyala:
 * - `GET  /api/auth/me` — frontend perlu tahu statusnya,
 * - `POST /api/password/ganti` — tempat mengganti kata sandi,
 * - `POST /api/auth/logout` — supaya pengguna bisa keluar.
 */
export function requirePasswordChangeDone(req: Request, _res: Response, next: NextFunction): void {
  const user = req.session?.user;
  if (!user?.wajib_ganti_password) {
    next();
    return;
  }

  const path = req.path;
  const boleh =
    path === '/auth/me' ||
    path === '/password/ganti' ||
    path === '/auth/logout';

  if (boleh) {
    next();
    return;
  }

  next(
    new AppError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Anda harus mengganti kata sandi terlebih dahulu sebelum memakai aplikasi.',
    ),
  );
}

/**
 * Guard CSRF double-submit cookie.
 *
 * Token dibaca dari cookie `csrf_token` (httpOnly, dibuat saat login) dan
 * harus sama dengan header `X-CSRF-Token`. Cookie httpOnly tidak bisa dibaca
 * JavaScript, jadi frontend taking header dari response login.
 */
export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  // Hanya method mutasi yang perlu CSRF.
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }

  const cookieToken = (req.cookies as Record<string, string> | undefined)?.csrf_token;
  const headerToken = req.get('x-csrf-token');

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(
      new AppError(
        403,
        'INVALID_CSRF_TOKEN',
        'Token CSRF tidak valid atau kedaluwarsa. Silakan muat ulang halaman.',
      ),
    );
    return;
  }

  next();
}
