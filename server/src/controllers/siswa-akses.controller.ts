import type { Request, Response } from 'express';
import { validationError } from '../lib/errors';
import {
  FITUR_SISWA,
  aksesEfektifSiswa,
  daftarAksesSiswaTerpaginasi,
  ringkasanAksesSiswa,
  simpanAksesSiswa,
  type AksesSiswa,
  type FilterStatusAkses,
} from '../services/siswa-akses.service';
import { resolveStudentForUser } from '../services/portal.service';

/** Ubah id siswa dari parameter rute menjadi bigint, atau tolak 422. */
function idSiswa(nilai: unknown): bigint {
  if (typeof nilai !== 'string' || !/^[1-9]\d{0,18}$/.test(nilai)) {
    throw validationError('ID siswa tidak valid');
  }
  return BigInt(nilai);
}

/** Status akses yang sah pada query. */
const STATUS_AKSES: FilterStatusAkses[] = ['semua', 'diatur', 'otomatis', 'dimatikan'];

/**
 * GET /api/akses-siswa — daftar siswa + indikator + akses (berpaginasi).
 *
 * Query: `cari`, `provinsi`, `status`, `page`, `limit`.
 */
export async function daftarAksesSiswaHandler(req: Request, res: Response): Promise<void> {
  const query = (req as Request & { validatedQuery?: Record<string, string> }).validatedQuery ?? {};
  const status = (query.status ?? 'semua') as FilterStatusAkses;

  const hasil = await daftarAksesSiswaTerpaginasi({
    cari: query.cari,
    provinsi: query.provinsi,
    status: STATUS_AKSES.includes(status) ? status : 'semua',
    page: query.page ? Number(query.page) : undefined,
    limit: query.limit ? Number(query.limit) : undefined,
  });

  res.json({ data: hasil.data, meta: hasil.meta });
}

/**
 * GET /api/akses-siswa/ringkasan — angka ringkas untuk kartu statistik.
 *
 * Route statis harus didaftarkan SEBELUM `/:siswaId` supaya tak tertangkap
 * sebagai parameter id.
 */
export async function ringkasanAksesSiswaHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: await ringkasanAksesSiswa() });
}

/** GET /api/akses-siswa/:siswaId — akses efektif satu siswa. */
export async function detailAksesSiswaHandler(req: Request, res: Response): Promise<void> {
  res.json({ data: await aksesEfektifSiswa(idSiswa(req.params.siswaId)) });
}

/** PUT /api/akses-siswa/:siswaId — simpan centang administrator. */
export async function simpanAksesSiswaHandler(req: Request, res: Response): Promise<void> {
  const body = (req as Request & { validatedBody: Record<string, boolean | undefined> })
    .validatedBody;
  const akses: AksesSiswa = {};
  for (const fitur of FITUR_SISWA) {
    if (typeof body[fitur] === 'boolean') akses[fitur] = body[fitur];
  }
  const siswaId = idSiswa(req.params.siswaId);
  await simpanAksesSiswa(siswaId, akses, req.user!.id);
  res.json({ data: await aksesEfektifSiswa(siswaId) });
}

/** GET /api/portal/akses — akses efektif milik siswa yang sedang login. */
export async function aksesSiswaSendiriHandler(req: Request, res: Response): Promise<void> {
  const siswa = await resolveStudentForUser(req.user!);
  // Akun siswa yang belum tertaut ke baris `siswa` tidak punya fitur apa pun.
  res.json({ data: siswa ? await aksesEfektifSiswa(siswa.id) : [] });
}
