import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import {
  allowedActions,
  ROLE_PAGES,
  EXCLUDE_PAGE_ACTIONS,
  EXCLUDE_PAGE_CHECK,
  type Action,
} from '@pssp/shared';
import { getUserById, login } from '../services/auth.service';
import { unauthorized } from '../lib/errors';
import { resetLoginRateLimit } from '../middleware/rateLimit';

/**
 * Controller autentikasi.
 * Mengatur session cookie httpOnly + token CSRF (double-submit).
 */

/**
 * Susun peta halaman -> aksi yang boleh untuk role tertentu.
 *
 * Halaman exclude (mis. `home`, dipakai menu "Dashboard") **juga** disertakan
 * dengan aksi `['list', 'view']` — paritas dengan legacy `libs/ACL.php` yang
 * selalu mengizinkan halaman exclude. Tanpa ini frontend menyaring menu
 * "Dashboard" karena `permissions['home']` undefined.
 */
function buildPermissions(role: string): Record<string, Action[]> {
  const pages = ROLE_PAGES[role.toLowerCase().trim() as keyof typeof ROLE_PAGES];
  if (!pages) return {};
  const result: Record<string, Action[]> = {};

  // Halaman exclude — bukan bagian dari ROLE_PAGES, tapi tetap boleh diakses.
  for (const page of EXCLUDE_PAGE_CHECK) {
    result[page] = [...EXCLUDE_PAGE_ACTIONS];
  }

  for (const page of Object.keys(pages)) {
    result[page] = allowedActions(role, page);
  }
  return result;
}

/** POST /api/auth/login */
export async function loginHandler(req: Request, res: Response): Promise<void> {
  const { username, password } = req.body as { username?: string; password?: string };

  const user = await login(String(username ?? ''), String(password ?? ''));

  // Login berhasil → kuota percobaan direset. Tanpa ini, pengguna sah yang
  // salah ketik password beberapa kali lalu akhirnya benar tetap terkunci
  // sampai jendela 15 menit habis.
  resetLoginRateLimit(req);

  // Token CSRF: cookie httpOnly + nilai yang sama dikirim di body agar
  // frontend bisa mengembalikannya lewat header `X-CSRF-Token`.
  const csrfToken = randomBytes(32).toString('hex');

  // Session id di-*regenerate* setelah autentikasi berhasil. Tanpa ini, id
  // session yang dibuat BEFORE login (mis. saat membuka halaman login) tetap
  // dipakai sesudahnya — Attackers bisa "menanam" id session miliknya dan
  // merebut sesi user yang baru login (session fixation).
  await new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });

  req.session.user = user;
  req.session.csrfToken = csrfToken;

  res.cookie('csrf_token', csrfToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: 8 * 60 * 60 * 1000,
  });

  res.json({
    data: {
      user,
      permissions: buildPermissions(user.roles),
      csrfToken,
    },
  });
}

/** POST /api/auth/login/siswa — email siswa saja. */
export async function studentLoginHandler(req: Request, res: Response): Promise<void> {
  const { username, password } = req.body as { username?: string; password?: string };
  const user = await login(String(username ?? ''), String(password ?? ''), { mode: 'siswa' });
  resetLoginRateLimit(req);
  const csrfToken = randomBytes(32).toString('hex');
  await new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
  req.session.user = user;
  req.session.csrfToken = csrfToken;
  res.cookie('csrf_token', csrfToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: 8 * 60 * 60 * 1000,
  });
  res.json({ data: { user, permissions: buildPermissions(user.roles), csrfToken } });
}

/** POST /api/auth/logout */
export function logoutHandler(req: Request, res: Response): void {
  req.session.destroy(() => {
    res.clearCookie('csrf_token');
    res.json({ data: { success: true } });
  });
}

/** GET /api/auth/me */
export async function meHandler(req: Request, res: Response): Promise<void> {
  const sessionUser = req.session?.user;
  if (!sessionUser) {
    throw unauthorized();
  }

  // Selalu baca user terbaru dari DB agar perubahan role/status langsung berlaku.
  const user = await getUserById(sessionUser.id);
  if (!user) {
    throw unauthorized('Sesi tidak valid lagi. Silakan login kembali.');
  }

  res.json({
    data: {
      user,
      permissions: buildPermissions(user.roles),
      // Token CSRF dikirim ulang di sini: setelah halaman di-reload, frontend
      // hanya punya session cookie — tanpa token ini semua mutasi gagal 403.
      csrfToken: req.session?.csrfToken ?? null,
    },
  });
}
