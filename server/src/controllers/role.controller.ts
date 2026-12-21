import type { Request, Response } from 'express';
import { unauthorized } from '../lib/errors';
import {
  daftarRole,
  matriksRole,
  metaAksi,
  perbaruiMetaRole,
  selisihMatriks,
  sinkronkanMatriks,
} from '../services/role.service';

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/**
 * Ambil satu parameter rute sebagai string.
 *
 * Express 5-current(|string[]) — ambil nilai pertamanya supaya tak perlu
 * cast di setiap pemanggil.
 */
function param(req: Request, nama: string): string {
  const nilai = req.params[nama];
  return Array.isArray(nilai) ? (nilai[0] ?? '') : (nilai ?? '');
}

/** GET /api/roles — daftar role + metadata + jumlah akun. */
export async function daftarRoleHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: await daftarRole() });
}

/** GET /api/roles/:role/matrix — matriks rinci satu role. */
export async function matriksRoleHandler(req: Request, res: Response): Promise<void> {
  res.json({ data: await matriksRole(param(req, 'role')) });
}

/** GET /api/roles/matrix/actions — daftar aksi untuk header kolom matriks. */
export async function metaAksiHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: metaAksi() });
}

/** GET /api/roles/matrix/selisih — perbedaan kode vs tabel DB. */
export async function selisihMatriksHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: await selisihMatriks() });
}

/** POST /api/roles/matrix/sinkron — salin matriks kode ke tabel DB. */
export async function sinkronkanMatriksHandler(req: Request, res: Response): Promise<void> {
  const hasil = await sinkronkanMatriks({
    userId: currentUser(req).id,
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  });
  res.json({ data: hasil });
}

/** PATCH /api/roles/:role — ubah nama & deskripsi tampilan role. */
export async function perbaruiMetaRoleHandler(req: Request, res: Response): Promise<void> {
  const body = (req as Request & { validatedBody: { display_name?: string; description?: string } })
    .validatedBody;
  const hasil = await perbaruiMetaRole(
    param(req, 'role'),
    { display_name: body.display_name, description: body.description },
    {
      userId: currentUser(req).id,
      serverIp: req.ip ?? null,
      requestUrl: req.originalUrl ?? null,
    },
  );
  res.json({ data: hasil });
}
