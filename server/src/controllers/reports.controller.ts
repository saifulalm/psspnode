import type { Request, Response } from 'express';
import { unauthorized } from '../lib/errors';
import { serialize } from '../lib/serialize';
import {
  ambilReport,
  daftarReport,
  duplikasiReport,
  hapusReport,
  simpanReport,
  ubahReport,
  type KonfigurasiReport,
} from '../services/reports.config.service';
import {
  ambilNilaiField,
  jalankanPivot,
  skemaDataset,
  type QueryReportParams,
} from '../services/reports.query.service';

/**
 * Controller Report Center (R26).
 *
 * Enam handler:
 * - `GET /api/reports/datasets` — skema 6 dataset untuk builder.
 * - `GET /api/reports/nilai` — nilai unik satu field (dalam row-scope).
 * - `POST /api/reports/query` — eksekusi pivot.
 * - `GET /api/reports` — daftar report milik user.
 * - `POST /api/reports` — simpan report baru.
 * - `PATCH /api/reports/:id` — ubah report (pemilik saja).
 * - `DELETE /api/reports/:id` — hapus report (pemilik saja).
 *
 * Row-scope ditegakkan di service layer — controller tak pernah melihat
 * data mentah.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** Ambil body yang sudah divalidasi oleh middleware `validateBody`. */
function validatedBody<T>(req: Request): T {
  return (req as Request & { validatedBody?: T }).validatedBody as T;
}

/** Ambil query yang sudah divalidasi oleh middleware `validateQuery`. */
function validatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}

/** Ambil id numerik dari `:id`; null bila bukan angka yang sah. */
function parseId(raw: unknown): string | null {
  const teks = Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '');
  return /^\d{1,18}$/.test(teks) ? teks : null;
}

/** GET /api/reports/datasets */
export async function datasetsHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: serialize(skemaDataset()) });
}

/** GET /api/reports/nilai */
export async function nilaiHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<{ dataset: string; field: string }>(req);
  const hasil = await ambilNilaiField(query, currentUser(req));
  res.json({ data: serialize(hasil) });
}

/** POST /api/reports/query */
export async function queryHandler(req: Request, res: Response): Promise<void> {
  const body = validatedBody<QueryReportParams>(req);
  const hasil = await jalankanPivot(body, currentUser(req));
  res.json({ data: serialize(hasil) });
}

/** GET /api/reports */
export async function listHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json({ data: serialize(await daftarReport(Number(user.id))) });
}

/** GET /api/reports/:id */
export async function detailHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = parseId(req.params.id);
  if (!id) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Report tidak ditemukan' },
    });
    return;
  }
  res.json({ data: serialize(await ambilReport(id, Number(user.id))) });
}

/** POST /api/reports */
export async function simpanHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const body = validatedBody<{
    nama: string;
    dataset: string;
    konfigurasi: KonfigurasiReport;
  }>(req);

  const report = await simpanReport({
    nama: body.nama,
    dataset: body.dataset,
    konfigurasi: body.konfigurasi,
    userId: Number(user.id),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl,
  });

  res.status(201).json({ data: serialize(report) });
}

/** PATCH /api/reports/:id */
export async function ubahHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = parseId(req.params.id);
  if (!id) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Report tidak ditemukan' },
    });
    return;
  }
  const body = validatedBody<{
    nama?: string;
    dataset?: string;
    konfigurasi?: KonfigurasiReport;
  }>(req);

  const report = await ubahReport({
    id,
    ...(body.nama !== undefined ? { nama: body.nama } : {}),
    ...(body.dataset !== undefined ? { dataset: body.dataset } : {}),
    ...(body.konfigurasi !== undefined ? { konfigurasi: body.konfigurasi } : {}),
    userId: Number(user.id),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl,
  });

  res.json({ data: serialize(report) });
}

/** DELETE /api/reports/:id */
export async function hapusHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = parseId(req.params.id);
  if (!id) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Report tidak ditemukan' },
    });
    return;
  }

  await hapusReport({
    id,
    userId: Number(user.id),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl,
  });

  res.json({ data: { id } });
}

/** POST /api/reports/:id/duplikat */
export async function duplikatHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = parseId(req.params.id);
  if (!id) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Report tidak ditemukan' },
    });
    return;
  }
  const body = validatedBody<{ nama?: string }>(req) ?? {};

  const report = await duplikasiReport({
    id,
    ...(body.nama ? { namaBaru: body.nama } : {}),
    userId: Number(user.id),
  });

  res.status(201).json({ data: serialize(report) });
}
