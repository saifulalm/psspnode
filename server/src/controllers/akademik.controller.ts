import type { Request, Response } from 'express';
import {
  cocokAkademik,
  getAkademikRingkasan,
  getSebaranProvinsi,
  getUniversitasDetail,
  listJurusan,
  listUniversitas,
  type CocokAkademikParams,
  type JurusanListParams,
  type UniversitasListParams,
} from '../services/akademik.service';
import {
  createJurusan,
  createUniversitas,
  deleteJurusan,
  deleteUniversitas,
  updateJurusan,
  updateUniversitas,
  type AkademikMutationContext,
  type JurusanInput,
  type JurusanUpdateInput,
  type UniversitasInput,
  type UniversitasUpdateInput,
} from '../services/akademik.mutation.service';
import { notFound, unauthorized } from '../lib/errors';
import { serialize } from '../lib/serialize';

/** Query yang sudah dikoersi & divalidasi middleware `validateQuery`. */
function validatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}

/** Body yang sudah divalidasi middleware `validateBody`. */
function validatedBody<T>(req: Request): T {
  return (req as Request & { validatedBody?: T }).validatedBody as T;
}

/** Konteks audit mutasi dari request. */
function mutationContext(req: Request): AkademikMutationContext {
  return {
    user: requireUser(req),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  };
}

/** Ambil user sesi atau lempar 401. */
function requireUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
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

/** GET /api/universitas — daftar universitas + jurusan aktifnya. */
export async function listUniversitasHandler(req: Request, res: Response): Promise<void> {
  requireUser(req);
  const result = await listUniversitas(validatedQuery<UniversitasListParams>(req));
  res.json(serialize(result));
}

/** GET /api/universitas/:id — detail satu universitas. */
export async function getUniversitasHandler(req: Request, res: Response): Promise<void> {
  requireUser(req);
  const raw = req.params.id;
  const id = typeof raw === 'string' ? parseId(raw) : null;
  const detail = id === null ? null : await getUniversitasDetail(id);

  if (!detail) {
    throw notFound(`Universitas dengan id ${raw} tidak ditemukan`);
  }

  res.json(serialize({ data: detail }));
}

/** GET /api/jurusan — daftar jurusan lintas universitas. */
export async function listJurusanHandler(req: Request, res: Response): Promise<void> {
  requireUser(req);
  const result = await listJurusan(validatedQuery<JurusanListParams>(req));
  res.json(serialize(result));
}

/** GET /api/akademik/ringkasan — angka ringkas untuk halaman profil. */
export async function getAkademikRingkasanHandler(_req: Request, res: Response): Promise<void> {
  const result = await getAkademikRingkasan();
  res.json(serialize({ data: result }));
}

/** GET /api/akademik/sebaran — sebaran mahasiswa aktif per provinsi. */
export async function getSebaranHandler(req: Request, res: Response): Promise<void> {
  const result = await getSebaranProvinsi(requireUser(req));
  res.json(serialize({ data: result }));
}

/** GET /api/akademik/cocok — cocokkan nama kampus/jurusan dengan mahasiswa aktif. */
export async function cocokAkademikHandler(req: Request, res: Response): Promise<void> {
  const result = await cocokAkademik(validatedQuery<CocokAkademikParams>(req));
  res.json(serialize({ data: result }));
}

/** POST /api/universitas */
export async function createUniversitasHandler(req: Request, res: Response): Promise<void> {
  const result = await createUniversitas(validatedBody<UniversitasInput>(req), mutationContext(req));
  res.status(201).json({ data: result });
}

/** PATCH /api/universitas/:id */
export async function updateUniversitasHandler(req: Request, res: Response): Promise<void> {
  const result = await updateUniversitas(
    Number(req.params.id),
    validatedBody<UniversitasUpdateInput>(req),
    mutationContext(req),
  );
  res.json({ data: result });
}

/** DELETE /api/universitas/:id */
export async function deleteUniversitasHandler(req: Request, res: Response): Promise<void> {
  const result = await deleteUniversitas(Number(req.params.id), mutationContext(req));
  res.json({ data: result });
}

/** POST /api/jurusan */
export async function createJurusanHandler(req: Request, res: Response): Promise<void> {
  const result = await createJurusan(validatedBody<JurusanInput>(req), mutationContext(req));
  res.status(201).json({ data: result });
}

/** PATCH /api/jurusan/:id */
export async function updateJurusanHandler(req: Request, res: Response): Promise<void> {
  const result = await updateJurusan(
    Number(req.params.id),
    validatedBody<JurusanUpdateInput>(req),
    mutationContext(req),
  );
  res.json({ data: result });
}

/** DELETE /api/jurusan/:id */
export async function deleteJurusanHandler(req: Request, res: Response): Promise<void> {
  const result = await deleteJurusan(Number(req.params.id), mutationContext(req));
  res.json({ data: result });
}
