import type { Request, Response } from 'express';
import {
  getSiswaDetail,
  getSiswaWilayahOptions,
  listSiswa,
  type SiswaListParams,
} from '../services/siswa.service';
import { listBeasiswaBySiswa } from '../services/beasiswa.service';
import { listDokumenSiswa, listUnggahanSiswa } from '../services/dokumen.service';
import {
  bulkDeleteSiswa,
  createSiswa,
  deleteSiswa,
  updateSiswa,
  type MutationContext,
} from '../services/siswa.mutation.service';
import { serialize } from '../lib/serialize';
import { notFound, unauthorized } from '../lib/errors';

/**
 * Controller Siswa.
 *
 * R1 mencakup list, create, update, soft-delete, dan bulk delete.
 * Mutasi enforcing RBAC + row-scope di server — menyembunyikan tombol di UI
 * bukan penjaga tunggal.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** Susun konteks mutasi (user, IP, URL) untuk pencatatan audit. */
function mutationContext(req: Request): MutationContext {
  return {
    user: currentUser(req),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  };
}

/** Ambil body yang sudah divalidasi oleh middleware `validateBody`. */
function validatedBody<T>(req: Request): T {
  return (req as Request & { validatedBody?: T }).validatedBody as T;
}

/** Ambil query yang sudah divalidasi oleh middleware `validateQuery`. */
function validatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}

/** GET /api/siswa */
export async function listSiswaHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<SiswaListParams>(req);

  const params: SiswaListParams = {
    search: query.search,
    page: query.page,
    limit: query.limit,
    orderby: query.orderby,
    ordertype: query.ordertype,
    provinsi: query.provinsi,
    kabkota: query.kabkota,
    jkelamin: query.jkelamin,
  };

  const result = await listSiswa(params, currentUser(req));

  res.json({
    data: serialize(result.data),
    meta: result.meta,
  });
}

/**
 * GET /api/siswa/options
 *
 * Opsi filter wilayah (provinsi & kabkota) yang terlihat oleh user.
 */
export async function optionsSiswaHandler(req: Request, res: Response): Promise<void> {
  const result = await getSiswaWilayahOptions(currentUser(req));
  res.json({ data: result });
}

/**
 * GET /api/siswa/:id
 *
 * Baris di luar row-scope_user dianggap tidak ada (404), bukan 403 — supaya
 * keberadaan baris milik wilayah lain tidak bocor.
 */
export async function getSiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await getSiswaDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}

/** POST /api/siswa */
export async function createSiswaHandler(req: Request, res: Response): Promise<void> {
  const input = validatedBody<Parameters<typeof createSiswa>[0]>(req);
  const result = await createSiswa(input, mutationContext(req));

  res.status(201).json({ data: serialize(result.data) });
}

/** PATCH /api/siswa/:id */
export async function updateSiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const input = validatedBody<Parameters<typeof updateSiswa>[1]>(req);
  const result = await updateSiswa(id, input, mutationContext(req));

  res.json({ data: serialize(result.data) });
}

/** DELETE /api/siswa/:id */
export async function deleteSiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await deleteSiswa(id, mutationContext(req));

  res.json({ data: { id: result.id, deleted: true } });
}

/** POST /api/siswa/bulk-delete */
export async function bulkDeleteSiswaHandler(req: Request, res: Response): Promise<void> {
  const body = validatedBody<{ ids: number[] }>(req);
  const result = await bulkDeleteSiswa(body.ids, mutationContext(req));

  res.json({ data: { deleted: result.deleted } });
}

/**
 * GET /api/siswa/:id/beasiswa
 *
 * Mengembalikan **SEMUA** baris `beasiswa` milik seorang siswa — inilah
 * endpoint yang menjawab kasus "mahasiswa sudah ada jenjang S2, maka S1
 * juga harus terbaca detail".
 *
 * Tabel `beasiswa` punya FK `siswa_id` **tanpa** constraint UNIQUE, jadi
 * satu siswa boleh punya banyak baris (S1, S2, S3). Yang belum ada di
 * versi sebelumnya adalah cara membacanya sekaligus — `GET /api/beasiswa/:id`
 * hanya mengambil satu baris.
 *
 * Row-scope mengikuti wilayah `siswa` — peserta di luar wilayah user
 * menghasilkan array kosong (bukan 403), konsisten dengan modul lain.
 */
export async function listSiswaBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await listBeasiswaBySiswa(id, currentUser(req));

  res.json({ data: serialize(result) });
}

/**
 * GET /api/siswa/:id/dokumen
 *
 * Dokumen peserta (KTP, FERPA, transkrip, invoice, dst). Dipakai tab
 * "Arsip & Dokumen" pada halaman profil beasiswa (R15).
 *
 * Peserta di luar wilayah user diperlakukan sama dengan peserta yang
 * tak ada (404) — konsisten dengan `GET /api/siswa/:id`, dan mencegah
 * kebocoran keberadaan peserta lewat perbedaan kode status.
 */
export async function listSiswaDokumenHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await listDokumenSiswa(id, currentUser(req));

  if (!result) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}

/**
 * GET /api/siswa/:id/unggahan
 *
 * Berkas yang benar-benar diunggah (`dokumen_upload`) beserta jenjang, tahun
 * akademik, dan IP/IPK transkrip. Melengkapi `GET /api/siswa/:id/dokumen`
 * yang hanya memuat tautan administratif lama.
 */
export async function listSiswaUnggahanHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await listUnggahanSiswa(id, currentUser(req));

  if (!result) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}
