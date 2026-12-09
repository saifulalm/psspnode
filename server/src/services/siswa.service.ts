import type { Prisma } from '@prisma/client';
import { JENIS_KELAMIN, type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery, type BuiltListQuery } from '../repositories/query';
import { applyRowScope } from './scope.service';

/**
 * Service list & detail Siswa.
 *
 * Paritas legacy:
 * - kolom pencarian: 12 kolom (id, nama, nik, jkelamin, tanggallahir, email,
 *   notelp, provinsi, kabkota, alamat, profilephoto, dientry_oleh),
 * - default order `id DESC`,
 * - default limit 100,
 * - baris yang sudah soft-deleted tidak pernah muncul.
 */

/**
 * Kolom yang bisa dicari — daftar persis seperti legacy.
 * `id` dipisah karena kolomnya numerik (tidak bisa di-LIKE).
 */
export const SISWA_SEARCHABLE_COLUMNS = [
  'nama',
  'nik',
  'email',
  'notelp',
  'provinsi',
  'kabkota',
  'alamat',
  'profilephoto',
  'dientry_oleh',
] as const;

/** Kolom enum yang ikut dicari — nilainya persis seperti enum MySQL. */
export const SISWA_ENUM_SEARCH_COLUMNS = {
  jkelamin: JENIS_KELAMIN,
} as const;

/** Kolom tanggal yang ikut dicari (dicocokkan sebagai rentang hari). */
export const SISWA_DATE_SEARCH_COLUMNS = ['tanggallahir'] as const;

/** Kolom numerik yang ikut dicari (dicocokkan Equality bila term berupa angka). */
export const SISWA_NUMERIC_SEARCH_COLUMNS = ['id'] as const;

/** Kolom yang boleh jadi dasar sorting. */
export const SISWA_ORDER_COLUMNS = [
  'id',
  'nama',
  'nik',
  'tanggallahir',
  'email',
  'provinsi',
  'kabkota',
  'created_at',
  'updated_at',
] as const;

/** Field yang boleh dipakai sebagai filter per-field. */
export const SISWA_FILTERABLE_FIELDS = [
  'provinsi',
  'kabkota',
  'jkelamin',
  'dientry_oleh',
] as const;

/**
 * Filter yang bertipe enum — nilainya harus salah satu dari daftar.
 * Nilai di luar daftar diabaikan (bukan error 500 dari Prisma).
 */
export const SISWA_ENUM_FILTER_FIELDS = {
  jkelamin: JENIS_KELAMIN,
} as const;

/** Parameter query list Siswa. */
export interface SiswaListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  provinsi?: string;
  kabkota?: string;
  jkelamin?: string;
}

/** Hasil list beserta metadata paginasi. */
export interface SiswaListResult {
  data: unknown[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/** Bangun query list Siswa (tanpa row-scope). */
export function buildSiswaQuery(params: SiswaListParams): BuiltListQuery {
  return buildListQuery({
    searchableColumns: SISWA_SEARCHABLE_COLUMNS,
    numericSearchColumns: SISWA_NUMERIC_SEARCH_COLUMNS,
    enumSearchColumns: SISWA_ENUM_SEARCH_COLUMNS,
    dateSearchColumns: SISWA_DATE_SEARCH_COLUMNS,
    allowedOrderColumns: SISWA_ORDER_COLUMNS,
    enumFilterFields: SISWA_ENUM_FILTER_FIELDS,
    defaultOrder: { id: 'desc' },
    filterableFields: SISWA_FILTERABLE_FIELDS,
    search: params.search,
    page: params.page,
    limit: params.limit,
    orderby: params.orderby,
    ordertype: params.ordertype,
    filters: {
      provinsi: params.provinsi,
      kabkota: params.kabkota,
      jkelamin: params.jkelamin,
    },
  });
}

/**
 * List Siswa dengan row-scope user.
 * `meta.total` dihitung setelah scoping supaya angka halaman konsisten.
 */
export async function listSiswa(
  params: SiswaListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<SiswaListResult> {
  const query = buildSiswaQuery(params);

  // Baris yang sudah soft-deleted tidak pernah muncul di list.
  const scopeWhere = applyRowScope({ deleted_at: null }, user) as Prisma.SiswaWhereInput;
  const where = {
    AND: [query.where, scopeWhere],
  } as Prisma.SiswaWhereInput;

  const [rows, total] = await prisma.$transaction([
    prisma.siswa.findMany({
      where,
      orderBy: query.orderBy as Prisma.SiswaOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
    }),
    prisma.siswa.count({ where }),
  ]);

  return {
    data: rows,
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Opsi filter wilayah untuk halaman Siswa.
 *
 * Nilai unik diambil dari baris yang terlihat oleh user (row-scope ikut
 * diterapkan) supaya dropdown tidak menawarkan provinsi di luar wewenangnya.
 */
export async function getSiswaWilayahOptions(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<{ provinsi: string[]; kabkota: string[] }> {
  const scopeWhere = applyRowScope({ deleted_at: null }, user) as Prisma.SiswaWhereInput;

  const rows = await prisma.siswa.findMany({
    where: scopeWhere,
    select: { provinsi: true, kabkota: true },
  });

  const unik = (nilai: (string | null)[]): string[] =>
    [...new Set(nilai.filter((item): item is string => Boolean(item && item.trim())))].sort();

  return {
    provinsi: unik(rows.map((row) => row.provinsi)),
    kabkota: unik(rows.map((row) => row.kabkota)),
  };
}

/**
 * Ambil satu siswa berdasarkan id (tanpa row-scope — dipakai service mutasi).
 */
export async function findSiswaById(id: number): Promise<{
  id: number;
  nama: string;
  email: string | null;
  provinsi: string | null;
  kabkota: string | null;
  deleted_at: Date | null;
} | null> {
  const row = await prisma.siswa.findUnique({ where: { id: BigInt(id) } });
  if (!row) return null;
  return {
    id: Number(row.id),
    nama: row.nama,
    email: row.email,
    provinsi: row.provinsi,
    kabkota: row.kabkota,
    deleted_at: row.deleted_at,
  };
}

/**
 * Ambil detail satu siswa dengan row-scope.
 *
 * Baris di luar wilayah user diperlakukan sebagai TIDAK ADA (null), bukan
 * 403 — supaya perbedaan status tidak membocorkan keberadaan baris milik
 * wilayah lain. Baris yang sudah soft-deleted juga dianggap tidak ada.
 *
 * @param id Id siswa.
 * @param user User yang sedang login.
 */
export async function getSiswaDetail(
  id: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<unknown | null> {
  const row = await prisma.siswa.findFirst({
    where: {
      id: BigInt(id),
      deleted_at: null,
      AND: [applyRowScope({}, user)],
    },
  });

  return row ?? null;
}
