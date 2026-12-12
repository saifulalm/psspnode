import type { Request, Response } from 'express';
import { getDashboardStats } from '../services/dashboard.service';
import { getDashboardDetail, getDashboardAnalytics, type DashboardDetailDimensi } from '../services/dashboard.analytics.service';
import { getPermissionMatrix, getPermissionsForRole, listUsers } from '../services/user.service';
import { unauthorized } from '../lib/errors';

/**
 * Controller dashboard & pengguna.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** GET /api/dashboard/stats */
export async function dashboardStatsHandler(req: Request, res: Response): Promise<void> {
  const stats = await getDashboardStats(currentUser(req));

  res.json({ data: stats });
}

/**
 * GET /api/dashboard/analytics
 *
 * Agregasi lanjutan untuk dashboard: sebaran per provinsi/status/jenjang/
 * negara, tren bulanan, serta ringkasan finansial. Seluruh angka dibatasi
 * row-scope user di service layer.
 */
export async function dashboardAnalyticsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as {
    provinsi?: string;
    status_siswa?: string;
    status_beasiswa?: string;
    jenjang_pendidikan?: string;
    negara?: string;
  };

  const analytics = await getDashboardAnalytics(
    {
      provinsi: query.provinsi,
      statusSiswa: query.status_siswa,
      statusBeasiswa: query.status_beasiswa,
      jenjang: query.jenjang_pendidikan,
      negara: query.negara,
    },
    currentUser(req),
  );

  res.json({ data: analytics });
}

/**
 * GET /api/dashboard/analytics/detail
 *
 * Drill-down satu irisan grafik Analysis: mengembalikan daftar peserta yang
 * membentuk angka pada baris yang diklik, memakai filter & row-scope yang
 * sama dengan endpoint analytics.
 */
export async function dashboardAnalyticsDetailHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as {
    dimensi: DashboardDetailDimensi;
    nilai: string;
    provinsi?: string;
    status_siswa?: string;
    status_beasiswa?: string;
    jenjang_pendidikan?: string;
    negara?: string;
    limit?: string;
    offset?: string;
    q?: string;
    f_jenjang?: string;
    f_status_siswa?: string;
    f_status_beasiswa?: string;
    f_tahun?: string;
  };

  const detail = await getDashboardDetail(
    {
      dimensi: query.dimensi,
      nilai: query.nilai,
      provinsi: query.provinsi,
      statusSiswa: query.status_siswa,
      statusBeasiswa: query.status_beasiswa,
      jenjang: query.jenjang_pendidikan,
      negara: query.negara,
      limit: query.limit ? Number(query.limit) : undefined,
      offset: query.offset ? Number(query.offset) : undefined,
      q: query.q,
      fJenjang: query.f_jenjang,
      fStatusSiswa: query.f_status_siswa,
      fStatusBeasiswa: query.f_status_beasiswa,
      fTahun: query.f_tahun,
    },
    currentUser(req),
  );

  res.json({ data: detail });
}

/** GET /api/users */
export async function listUsersHandler(_req: Request, res: Response): Promise<void> {
  const users = await listUsers();

  res.json({ data: users });
}

/** GET /api/users/permissions — matriks permission seluruh role. */
export async function permissionMatrixHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: { matrix: getPermissionMatrix() } });
}

/** GET /api/permissions/me — hak akses role yang sedang login. */
export async function myPermissionsHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);

  res.json({
    data: {
      role: user.roles,
      permissions: getPermissionsForRole(user.roles),
    },
  });
}
