import type { Request, Response } from 'express';
import {
  getDokumenDetail,
  getDokumenRingkasan,
  listDokumen,
  type DokumenListParams,
} from '../services/dokumen-arsip.service';
import {
  getDokumenUploadDetail,
  getDokumenUploadOptions,
  getDokumenUploadRingkasan,
  listDokumenUpload,
  type DokumenUploadListParams,
} from '../services/dokumen-upload.service';
import { serialize } from '../lib/serialize';
import { notFound, unauthorized } from '../lib/errors';

/**
 * Controller Arsip & Dokumen (READ-ONLY).
 *
 * Padanan Node dari legacy `DokumenController.php` (tautan arsip per siswa)
 * dan `Dokumen_uploadController.php` (berkas terunggah). RBAC + row-scope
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

/** GET /api/dokumen */
export async function listDokumenHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<DokumenListParams>(req);
  const result = await listDokumen(query, currentUser(req));

  res.json({ data: serialize(result.data), meta: result.meta });
}

/** GET /api/dokumen/ringkasan */
export async function dokumenRingkasanHandler(
  req: Request,
  res: Response,
): Promise<void> {
  res.json({ data: serialize(await getDokumenRingkasan(currentUser(req))) });
}

/** GET /api/dokumen/:id */
export async function getDokumenHandler(req: Request, res: Response): Promise<void> {
  const raw = req.params.id;
  const id = typeof raw === 'string' ? parseId(raw) : null;
  const result = id === null ? null : await getDokumenDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Arsip dokumen dengan id ${raw} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}

/** GET /api/dokumen-upload */
export async function listDokumenUploadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = validatedQuery<DokumenUploadListParams>(req);
  const result = await listDokumenUpload(query, currentUser(req));

  res.json({ data: serialize(result.data), meta: result.meta });
}

/** GET /api/dokumen-upload/options */
export async function dokumenUploadOptionsHandler(
  _req: Request,
  res: Response,
): Promise<void> {
  res.json({ data: await getDokumenUploadOptions() });
}

/** GET /api/dokumen-upload/ringkasan */
export async function dokumenUploadRingkasanHandler(
  req: Request,
  res: Response,
): Promise<void> {
  res.json({ data: serialize(await getDokumenUploadRingkasan(currentUser(req))) });
}

/** GET /api/dokumen-upload/:id */
export async function getDokumenUploadHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const raw = req.params.id;
  const id = typeof raw === 'string' ? parseId(raw) : null;
  const result =
    id === null ? null : await getDokumenUploadDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Dokumen unggahan dengan id ${raw} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}
