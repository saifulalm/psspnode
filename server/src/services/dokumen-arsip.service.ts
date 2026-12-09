import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery, type BuiltListQuery } from '../repositories/query';
import { buildRelationScopePredicate } from './scope.service';
import { lengkapiBarisArsip } from './berkas-arsip.service';

/**
 * Parameter query list Arsip & Dokumen (`dokumen`).
 *
 * Halaman legacy `DokumenController` menampilkan satu baris per siswa berisi
 * tautan berkas (KTP, FERPA, I20, passport, visa, sponsor, kurikulum,
 * transkrip, invoice) beserta status & tanggalnya.
 */
export interface DokumenListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  provinsi?: string;
  siswa_id?: string;
  tahun_akademik?: string;
  /** Saring jenjang studi: S1, S2, S3, D3, D4, Profesi, dan sebagainya. */
  jenjang?: string;
  status_transkrip?: string;
  status_invoice?: string;
}

/** Kolom yang boleh dipakai sebagai dasar sorting. */
const DOKUMEN_ORDER_COLUMNS = [
  'id',
  'nama_siswa',
  'provinsi',
  'tahun_akademik',
  'jenjang',
  'status_transkrip',
  'status_invoice',
  'tanggal_transkrip',
  'tanggal_invoice',
  'created_at',
  'updated_at',
] as const;

/** Predikat row-scope untuk tabel yang berelasi ke `siswa`. */
function scopePredicate(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Prisma.DokumenWhereInput {
  return buildRelationScopePredicate<Prisma.DokumenWhereInput>(user);
}

/** Normalisasi id numerik dari query string; `null` bila tak valid. */
function toId(nilai: string | undefined): bigint | null {
  if (!nilai || !/^\d+$/.test(nilai)) return null;
  try {
    return BigInt(nilai);
  } catch {
    return null;
  }
}

/**
 * Bangun WHERE list arsip dari parameter query.
 *
 * Filter id memakai BigInt yang sudah divalidasi — Prisma melempar error
 * internal bila menerima string pada kolom BigInt.
 */
export function buildDokumenQuery(
  params: DokumenListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): BuiltListQuery {
  const query = buildListQuery({
    searchableColumns: [
      'ktp',
      'ferpa',
      'i20',
      'passport',
      'visa',
      'surat_sponsor',
      'panduan_kurikulum',
      'transkrip',
      'link_transkrip',
      'invoice',
      'link_invoice',
      'keterangan',
      'dientry_oleh',
      'tahun_akademik',
      'jenjang',
      'status_transkrip',
      'status_invoice',
    ],
    numericSearchColumns: ['id', 'siswa_id'],
    relationSearchColumns: {
      siswa: ['nama', 'nik', 'email', 'notelp', 'provinsi', 'kabkota', 'alamat'],
    },
    relationDateSearchColumns: { siswa: ['tanggallahir'] },
    relationNumericSearchColumns: { siswa: ['id'] },
    allowedOrderColumns: DOKUMEN_ORDER_COLUMNS,
    defaultOrder: { created_at: 'desc' },
    orderby: params.orderby,
    ordertype: params.ordertype,
    filters: {
      tahun_akademik: params.tahun_akademik,
      jenjang: params.jenjang,
      status_transkrip: params.status_transkrip,
      status_invoice: params.status_invoice,
      provinsi: params.provinsi,
    },
    relationFilters: {
      provinsi: { relation: 'siswa', column: 'provinsi' },
    },
    search: params.search,
    page: params.page,
    limit: params.limit,
  });

  const conditions: Prisma.DokumenWhereInput[] = [
    query.where as Prisma.DokumenWhereInput,
    scopePredicate(user),
    { deleted_at: null },
  ];

  const siswaId = toId(params.siswa_id);
  if (siswaId !== null) conditions.push({ siswa_id: siswaId });

  return {
    ...query,
    where: { AND: conditions } as unknown as Prisma.SiswaWhereInput,
  };
}

/** Baris arsip yang dikirim ke klien. */
export interface DokumenListResult {
  data: unknown[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/** Daftar arsip dokumen dengan search, filter, pagination, dan row-scope. */
export async function listDokumen(
  params: DokumenListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DokumenListResult> {
  const query = buildDokumenQuery(params, user);
  const where = query.where as unknown as Prisma.DokumenWhereInput;

  const [rows, total] = await prisma.$transaction([
    prisma.dokumen.findMany({
      where,
      orderBy: query.orderBy as Prisma.DokumenOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
      include: {
        siswa: {
          select: {
            id: true,
            nama: true,
            nik: true,
            email: true,
            notelp: true,
            provinsi: true,
            kabkota: true,
          },
        },
      },
    }),
    prisma.dokumen.count({ where }),
  ]);

  return {
    data: rows.map((row) => lengkapiBarisArsip(row as unknown as Record<string, unknown>)),
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/** Rincian satu baris arsip — `null` bila tak ada / di luar row-scope. */
export async function getDokumenDetail(
  id: bigint,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<unknown | null> {
  const row = await prisma.dokumen.findFirst({
    where: { AND: [{ id }, scopePredicate(user), { deleted_at: null }] },
    include: {
      siswa: {
        select: {
          id: true,
          nama: true,
          nik: true,
          email: true,
          notelp: true,
          provinsi: true,
          kabkota: true,
          alamat: true,
        },
      },
    },
  });

  return row === null
    ? null
    : lengkapiBarisArsip(row as unknown as Record<string, unknown>);
}

/** Angka ringkasan yang dipakai header & filter halaman arsip. */
export interface DokumenRingkasan {
  total: number;
  siswa: number;
  transkripSiap: number;
  invoiceSiap: number;
  tahun: { nilai: string; total: number }[];
  jenjang: { nilai: string; total: number }[];
  provinsi: { nilai: string; total: number }[];
  statusTranskrip: { nilai: string; total: number }[];
  statusInvoice: { nilai: string; total: number }[];
}

/** Ringkasan arsip dalam row-scope user. */
export async function getDokumenRingkasan(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DokumenRingkasan> {
  const where: Prisma.DokumenWhereInput = {
    AND: [scopePredicate(user), { deleted_at: null }],
  };

  const [total, siswaRows, transkripSiap, invoiceSiap, agregatRows, provinsiRows] =
    await prisma.$transaction([
      prisma.dokumen.count({ where }),
      prisma.dokumen.findMany({ where, select: { siswa_id: true }, distinct: ['siswa_id'] }),
      prisma.dokumen.count({
        where: { AND: [where, { NOT: [{ transkrip: null }, { transkrip: '' }] }] },
      }),
      prisma.dokumen.count({
        where: { AND: [where, { NOT: [{ invoice: null }, { invoice: '' }] }] },
      }),
      prisma.dokumen.findMany({
        where,
        select: { tahun_akademik: true, jenjang: true, status_transkrip: true, status_invoice: true },
      }),
      prisma.dokumen.findMany({
        where,
        select: { siswa: { select: { provinsi: true } } },
      }),
    ]);

  const tambah = (map: Map<string, number>, kunci: string | null) => {
    if (!kunci) return;
    map.set(kunci, (map.get(kunci) ?? 0) + 1);
  };
  const urut = (map: Map<string, number>) =>
    [...map.entries()]
      .map(([nilai, total]) => ({ nilai, total }))
      .sort((a, b) => b.total - a.total);

  const perTahun = new Map<string, number>();
  const perJenjang = new Map<string, number>();
  const perStatusTranskrip = new Map<string, number>();
  const perStatusInvoice = new Map<string, number>();
  const perProvinsi = new Map<string, number>();

  for (const row of agregatRows) {
    tambah(perTahun, row.tahun_akademik?.trim() || null);
    tambah(perJenjang, row.jenjang?.trim() || 'Belum tercatat');
    tambah(perStatusTranskrip, row.status_transkrip?.trim() || null);
    tambah(perStatusInvoice, row.status_invoice?.trim() || null);
  }
  for (const row of provinsiRows) {
    tambah(perProvinsi, row.siswa?.provinsi?.trim() || 'Tidak tercatat');
  }

  return {
    total,
    siswa: siswaRows.length,
    transkripSiap,
    invoiceSiap,
    tahun: urut(perTahun).sort((a, b) => b.nilai.localeCompare(a.nilai)),
    jenjang: urut(perJenjang),
    provinsi: urut(perProvinsi),
    statusTranskrip: urut(perStatusTranskrip),
    statusInvoice: urut(perStatusInvoice),
  };
}
