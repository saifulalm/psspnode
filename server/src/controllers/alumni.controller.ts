import type { Request, Response } from 'express';
import {
  getAlumniDetail,
  getAlumniRingkasan,
  listAlumni,
  type AlumniListParams,
} from '../services/alumni.service';
import { serialize } from '../lib/serialize';
import { notFound, unauthorized } from '../lib/errors';

/**
 * Controller modul Alumni (READ-ONLY) — R20.
 *
 * Padanan Node dari legacy `AlumniController.php`. RBAC + row-scope
 * ditegakkan di server, bukan hanya dengan menyembunyikan menu.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** Ambil query yang sudah divalidasi oleh middleware `validateQuery`. */
function validatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}

/** Parse `:id` sebagai BigInt; `null` bila bukan angka yang sah. */
function parseId(raw: string): bigint | null {
  if (!/^\d+$/.test(raw)) return null;
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

/** GET /api/alumni */
export async function listAlumniHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<AlumniListParams>(req);
  const result = await listAlumni(query, currentUser(req));

  res.json({ data: serialize(result.data), meta: result.meta });
}

/** GET /api/alumni/ringkasan */
export async function alumniRingkasanHandler(req: Request, res: Response): Promise<void> {
  res.json({ data: serialize(await getAlumniRingkasan(currentUser(req))) });
}

/** GET /api/alumni/:id */
export async function getAlumniHandler(req: Request, res: Response): Promise<void> {
  const raw = req.params.id;
  const id = typeof raw === 'string' ? parseId(raw) : null;
  const result = id === null ? null : await getAlumniDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Alumni dengan id ${raw} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}
