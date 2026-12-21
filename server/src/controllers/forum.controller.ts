import type { Request, Response } from 'express';
import { validationError } from '../lib/errors';
import {
  bacaPengaturan,
  daftarKategori,
  daftarTopik,
  detailTopik,
  moderasiTopik,
  sembunyikanPosting,
  simpanPengaturan,
  tulisPosting,
  ubahKategori,
} from '../services/forum.service';

/** Ubah parameter ID menjadi bigint, atau tolak 422. */
function idPosting(nilai: unknown): bigint {
  if (typeof nilai !== 'string' || !/^[1-9]\d{0,18}$/.test(nilai) || BigInt(nilai) > 9223372036854775807n) {
    throw validationError('ID posting tidak valid');
  }
  return BigInt(nilai);
}

/** Ubah nomor halaman dari query string (default 1). */
function nomorHalaman(nilai: unknown): number {
  if (nilai === undefined) return 1;
  if (typeof nilai !== 'string' || !/^[1-9]\d{0,6}$/.test(nilai)) {
    throw validationError('Nomor halaman tidak valid');
  }
  return Number(nilai);
}

/** Indeks forum: seluruh kategori + statistik + pengaturan forum. */
export async function listKategori(_req: Request, res: Response) {
  res.json({ data: await daftarKategori() });
}

/** Pengaturan forum (nama & deskripsi). */
export async function bacaPengaturanForum(_req: Request, res: Response) {
  res.json({ data: await bacaPengaturan() });
}

/** Simpan pengaturan forum (khusus administrator). */
export async function simpanPengaturanForum(req: Request, res: Response) {
  const { nama, deskripsi } = (req as Request & {
    validatedBody: { nama: string; deskripsi?: string };
  }).validatedBody;
  res.json({ data: await simpanPengaturan(req.user!.id, { nama, deskripsi }) });
}

/** Ubah kategori forum (khusus administrator). */
export async function ubahKategoriForum(req: Request, res: Response) {
  const body = (req as Request & {
    validatedBody: { nama?: string; deskripsi?: string | null; urutan?: number };
  }).validatedBody;
  res.json({
    data: await ubahKategori(req.user!.id, idPosting(req.params.id), {
      ...(body.nama !== undefined ? { nama: body.nama } : {}),
      ...(body.deskripsi !== undefined ? { deskripsi: body.deskripsi } : {}),
      ...(body.urutan !== undefined ? { urutan: body.urutan } : {}),
    }),
  });
}

/** Moderasi topik: sematkan / kunci / ubah judul (khusus administrator). */
export async function moderasiTopikForum(req: Request, res: Response) {
  const body = (req as Request & {
    validatedBody: { dipin?: boolean; dikunci?: boolean; judul?: string };
  }).validatedBody;
  res.json({
    data: await moderasiTopik(req.user!.id, idPosting(req.params.id), {
      ...(body.dipin !== undefined ? { dipin: body.dipin } : {}),
      ...(body.dikunci !== undefined ? { dikunci: body.dikunci } : {}),
      ...(body.judul !== undefined ? { judul: body.judul } : {}),
    }),
  });
}

/** Daftar topik satu kategori (atau semua kategori bila `kategori` kosong). */
export async function listForum(req: Request, res: Response) {
  const kategori = typeof req.query.kategori === 'string' && req.query.kategori.trim()
    ? req.query.kategori.trim()
    : undefined;
  const cari = typeof req.query.cari === 'string' && req.query.cari.trim()
    ? req.query.cari.trim()
    : undefined;
  res.json({ data: await daftarTopik(kategori, nomorHalaman(req.query.halaman), cari) });
}

/** Detail topik + satu halaman balasan. */
export async function detailForum(req: Request, res: Response) {
  res.json({ data: await detailTopik(idPosting(req.params.id), nomorHalaman(req.query.halaman)) });
}

/** Buat topik baru di kategori tertentu. */
export async function buatTopik(req: Request, res: Response) {
  const { isi, judul, kategoriId } = (req as Request & {
    validatedBody: { isi: string; judul: string; kategoriId: string };
  }).validatedBody;
  res.status(201).json({ data: await tulisPosting(req.user!.id, isi, { judul, kategoriId: BigInt(kategoriId) }) });
}

/** Buat balasan baru pada satu topik. */
export async function buatBalasan(req: Request, res: Response) {
  const { isi } = (req as Request & { validatedBody: { isi: string } }).validatedBody;
  res.status(201).json({ data: await tulisPosting(req.user!.id, isi, { parentId: idPosting(req.params.id) }) });
}

/** Sembunyikan topik atau balasan (khusus administrator). */
export async function moderasiForum(req: Request, res: Response) {
  await sembunyikanPosting(req.user!.id, idPosting(req.params.id));
  res.status(204).end();
}
