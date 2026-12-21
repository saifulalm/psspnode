import type { NextFunction, Request, Response } from 'express';
import { canAccessDashboard, isAllowed, type Action } from '@pssp/shared';
import { forbidden, unauthorized } from '../lib/errors';

/**
 * Guard RBAC — paritas dengan legacy `libs/ACL.php`.
 *
 * Matriks hak akses di-hardcode di `@pssp/shared` (sumber tunggal), tabel
 * `role_permissions` di database **tidak** dipakai untuk gating.
 */
export function requirePermission(page: string, action: Action) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.session?.user;
    if (!user) {
      next(unauthorized());
      return;
    }

    if (!isAllowed(user.roles, page, action)) {
      next(
        forbidden(
          `Role "${user.roles}" tidak memiliki izin "${action}" pada halaman "${page}"`,
        ),
      );
      return;
    }

    next();
  };
}

/**
 * Guard peran eksplisit.
 *
 * `requirePermission` memakai matriks ACL legacy, dan role `siswa` memang
 * punya `list` pada halaman `users`. Untuk tindakan yang KHUSUS administrator
 * (mis. mengatur akses siswa), matriks itu tak cukup — peran diperiksa
 * langsung.
 *
 * @param roles Peran yang boleh.
 */
export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.session?.user;
    if (!user) {
      next(unauthorized());
      return;
    }
    const peran = user.roles.trim().toLowerCase();
    if (!roles.map((nilai) => nilai.toLowerCase()).includes(peran)) {
      next(forbidden('Halaman ini khusus administrator'));
      return;
    }
    next();
  };
}

/**
 * Guard akses isi halaman Dashboard.
 *
 * Paritas dengan legacy `app/views/partials/home/index.php`: dashboard
 * legacy menyisipkan iframe Zoho Analytics **hanya** untuk role
 * Administrator, Kemendagri, Provinsi, dan KabKota. Role `siswa`,
 * `gubernur`, dan `kemenlu` mendapat **kotak kosong** — bukan 403.
 *
 * Legacy `HomeController::index()` sendiri **tidak** menolak role mana pun
 * (halaman `home` ada di `EXCLUDE_PAGE_CHECK`). Kalau Node membalas 403,
 * role `siswa` login → diarahkan ke `/` → halaman kosong tanpa shell,
 * tanpa sidebar, dan tanpa jalan keluar — padahal ACL-nya memberi
 * `v_biodata`, `v_akademik`, `v_alumni` (halaman pribadi siswa).
 *
 * Karena itu guard ini **tidak menolak akses**, tapi menandai role yang
 * dashboard-nya kosong. Endpoint tetap membalas 200 dengan angka nol
 * (row-scope fail-closed) supaya shell & menu tetap bisa dipakai.
 *
 * CATATAN: data dashboard untuk role `siswa` kini 0 baris (fail-closed),
 * bukan agregat global seperti sebelumnya — itu kebocoran lintas wilayah.
 */
export function requireDashboardAccess() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.session?.user;
    if (!user) {
      next(unauthorized());
      return;
    }

    // Role tanpa hak isi dashboard TETAP boleh lewat — responsnya kosong
    // karena row-scope fail-closed, bukan karena error.
    next();
  };
}

/**
 * Guard akses isi Report Center.
 *
 * Paritas dengan `requireDashboardAccess()`: guard ini **tidak menolak
 * akses**, tapi membiarkan role tanpa hak isi dashboard lewat — responsnya
 * kosong karena row-scope fail-closed, bukan karena error.
 *
 * Alasan: Report Center memakai page key `home` (agar `ROLE_PAGES` tetap
 * identik dengan `docs/legacy-acl-matrix.json`), jadi role `siswa`/
 * `gubernur`/`kemenlu` tak melihat menunya. Kalau endpoint membalas 403,
 * user yang somehow sampai ke halaman itu akan mendapat jalan buntu.
 *
 * Data report TIDAK bocor ke role ini: `scope.service.ts` mengembalikan
 * 0 baris untuk role di luar CASE legacy.
 */
export function requireReportAccess() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.session?.user;
    if (!user) {
      next(unauthorized());
      return;
    }

    next();
  };
}

/**
 * apakah role ini melihat dashboard berisi (iframe Zoho di legacy).
 *
 * Dipakai di frontend untuk menyembunyikan menu "Dashboard" bagi role
 * yang dashboardnya kosong — persis legacy, yang tak menampilkan iframe
 * untuk role di luar empat role utama.
 *
 * @param role Role user (boleh huruf besar/kecil).
 */
export function hasDashboardContent(role: string | undefined | null): boolean {
  return canAccessDashboard(role);
}
