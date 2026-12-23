import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery, type BuiltListQuery } from '../repositories/query';
import { buildRelationScopePredicate } from './scope.service';
import { unggahanAdaDiDisk, infoBerkas, namaUnggahan } from './berkas-arsip.service';

/**
 * Parameter query list `dokumen_upload` (halaman "Upload Dokumen").
 *
 * Legacy `Dokumen_uploadController` menampilkan berkas yang diunggah per
 * siswa: tipe dokumen, tahun akademik/semester, berkas, tanggal terbit &
 * kedaluwarsa, status, serta IP/IPK.
 */
export interface DokumenUploadListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  document_type_id?: string;
  siswa_id?: string;
  tahun_akademik?: string;
  semester?: string;
  /** Saring jenjang studi: S1, S2, S3, D3, D4, Profesi, dan sebagainya. */
  jenjang?: string;
  status?: string;
}

/** Kolom yang boleh dipakai sebagai dasar sorting. */
const UPLOAD_ORDER_COLUMNS = [
  'id',
  'filename',
  'tahun_akademik',
  'jenjang',
  'semester',
  'issue_date',
  'expiry_date',
  'status',
  'created_at',
  'updated_at',
] as const;

/** Predikat row-scope untuk tabel yang berelasi ke `siswa`. */
function scopePredicate(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Prisma.DokumenUploadWhereInput {
  return buildRelationScopePredicate<Prisma.DokumenUploadWhereInput>(user);
}

/**
 * Bangun query list unggahan dokumen.
 *
 * `tahun_akademik`, `document_type_id`, dan `siswa_id` adalah kolom
 * INTEGER/BigInt sehingga dinormalisasi lewat `exactFilters` — nilai string
 * mentah tak akan cocok dengan kolom numerik di Prisma.
 */
export function buildDokumenUploadQuery(
  params: DokumenUploadListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): BuiltListQuery {
  const query = buildListQuery({
    searchableColumns: [
      'filename',
      'original_filename',
      'file_type',
      'status',
      'notes',
      'dientry_oleh',
      'semester',
    ],
    numericSearchColumns: ['id', 'siswa_id', 'document_type_id', 'file_size'],
    decimalSearchColumns: ['ip', 'ipk'],
    intSearchColumns: ['tahun_akademik'],
    dateSearchColumns: ['issue_date', 'expiry_date', 'created_at', 'updated_at'],
    relationSearchColumns: {
      siswa: ['nama', 'nik', 'email', 'notelp', 'provinsi', 'kabkota'],
      dokumenTipe: ['nama_tipe', 'kode_tipe'],
    },
    relationNumericSearchColumns: { siswa: ['id'] },
    allowedOrderColumns: UPLOAD_ORDER_COLUMNS,
    defaultOrder: { created_at: 'desc' },
    orderby: params.orderby,
    ordertype: params.ordertype,
    exactFilters: {
      document_type_id: params.document_type_id,
      siswa_id: params.siswa_id,
      tahun_akademik: params.tahun_akademik,
    },
    filters: {
      semester: params.semester,
      jenjang: params.jenjang,
      status: params.status,
    },
    search: params.search,
    page: params.page,
    limit: params.limit,
  });

  const conditions: Prisma.DokumenUploadWhereInput[] = [
    query.where as unknown as Prisma.DokumenUploadWhereInput,
    scopePredicate(user),
    { is_deleted: false },
  ];

  return {
    ...query,
    where: { AND: conditions } as unknown as Prisma.SiswaWhereInput,
  };
}

/** Hasil list unggahan dokumen. */
export interface DokumenUploadListResult {
  data: unknown[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/** Daftar unggahan dokumen dengan search, filter, pagination, dan row-scope. */
export async function listDokumenUpload(
  params: DokumenUploadListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DokumenUploadListResult> {
  const query = buildDokumenUploadQuery(params, user);
  const where = query.where as unknown as Prisma.DokumenUploadWhereInput;

  const [rows, total] = await prisma.$transaction([
    prisma.dokumenUpload.findMany({
      where,
      orderBy: query.orderBy as Prisma.DokumenUploadOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
      include: {
        siswa: {
          select: {
            id: true,
            nama: true,
            nik: true,
            email: true,
            provinsi: true,
            kabkota: true,
          },
        },
        dokumenTipe: { select: { id: true, nama_tipe: true, kode_tipe: true } },
      },
    }),
    prisma.dokumenUpload.count({ where }),
  ]);

  return {
    data: rows.map((row) => ({
      ...row,
      berkas_ada: unggahanAdaDiDisk({
        filename: row.filename,
        file_path: row.file_path,
      }),
    })),
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/** Rincian satu unggahan — `null` bila tak ada / di luar row-scope. */
export async function getDokumenUploadDetail(
  id: bigint,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<unknown | null> {
  const row = await prisma.dokumenUpload.findFirst({
    where: {
      AND: [{ id }, scopePredicate(user), { is_deleted: false }],
    },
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
      dokumenTipe: { select: { id: true, nama_tipe: true, kode_tipe: true } },
    },
  });

  if (!row) return null;
  return {
    ...row,
    berkas_ada: unggahanAdaDiDisk({ filename: row.filename, file_path: row.file_path }),
  };
}

/** Angka ringkasan halaman Upload Dokumen dalam row-scope user. */
export interface DokumenUploadRingkasan {
  total: number;
  siswa: number;
  ukuran: number;
  hilang: number;
  terbaru: string | null;
  tipe: { id: number; nama: string; total: number }[];
  status: { nilai: string; total: number }[];
}

/** Ringkasan unggahan: jumlah, ukuran, tipe teratas, dan berkas hilang. */
export async function getDokumenUploadRingkasan(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DokumenUploadRingkasan> {
  const where: Prisma.DokumenUploadWhereInput = {
    AND: [scopePredicate(user), { is_deleted: false }],
  };

  const [total, siswaRows, terbaru, tipeRows, berkasRows] =
    await prisma.$transaction([
      prisma.dokumenUpload.count({ where }),
      prisma.dokumenUpload.findMany({ where, select: { siswa_id: true }, distinct: ['siswa_id'] }),
      prisma.dokumenUpload.findFirst({
        where,
        orderBy: { created_at: 'desc' },
        select: { created_at: true },
      }),
      prisma.dokumenUpload.findMany({
        where,
        select: { document_type_id: true, status: true },
      }),
      prisma.dokumenUpload.findMany({
        where,
        select: { filename: true, file_path: true, file_size: true },
      }),
    ]);

  const perTipe = new Map<string, number>();
  const perStatus = new Map<string, number>();
  for (const row of tipeRows) {
    const kunci = row.document_type_id === null ? null : String(row.document_type_id);
    if (kunci) perTipe.set(kunci, (perTipe.get(kunci) ?? 0) + 1);
    const status = row.status?.trim();
    if (status) perStatus.set(status, (perStatus.get(status) ?? 0) + 1);
  }

  const idTipe = [...perTipe.keys()].filter((id) => /^\d+$/.test(id));
  const namaTipe = idTipe.length
    ? await prisma.dokumenTipe.findMany({
        where: { id: { in: idTipe.map((id) => BigInt(id)) } },
        select: { id: true, nama_tipe: true },
      })
    : [];
  const petaTipe = new Map(namaTipe.map((row) => [String(row.id), row.nama_tipe]));

  return {
    total,
    siswa: siswaRows.length,
    ukuran: berkasRows.reduce((jumlah, row) => {
      const dariDb = Number(row.file_size ?? 0);
      if (dariDb > 0) return jumlah + dariDb;
      const tersimpan = infoBerkas(namaUnggahan(row));
      return jumlah + (tersimpan.ada ? tersimpan.ukuran : 0);
    }, 0),
    hilang: berkasRows.filter((row) => !unggahanAdaDiDisk(row)).length,
    terbaru: terbaru?.created_at ? terbaru.created_at.toISOString() : null,
    tipe: [...perTipe.entries()]
      .map(([id, totalTipe]) => ({
        id: Number(id),
        nama: petaTipe.get(id) ?? 'Tanpa tipe',
        total: totalTipe,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8),
    status: [...perStatus.entries()]
      .map(([nilai, totalStatus]) => ({ nilai, total: totalStatus }))
      .sort((a, b) => b.total - a.total),
  };
}

/**
 * Opsi dropdown filter dari data **tak terfilter**: tipe dokumen serta nilai
 * `tahun_akademik`, `semester`, dan `status` yang benar-benar terpakai.
 */
export async function getDokumenUploadOptions(): Promise<{
  tipe: { id: number; nama_tipe: string; kode_tipe: string }[];
  tahun_akademik: number[];
  semester: string[];
  jenjang: string[];
  status: string[];
}> {
  const [tipe, tahun, semester, jenjang, status] = await prisma.$transaction([
    prisma.dokumenTipe.findMany({ orderBy: { nama_tipe: 'asc' } }),
    prisma.dokumenUpload.findMany({
      where: { is_deleted: false, tahun_akademik: { not: null } },
      select: { tahun_akademik: true },
      distinct: ['tahun_akademik'],
      orderBy: { tahun_akademik: 'desc' },
    }),
    prisma.dokumenUpload.findMany({
      where: { is_deleted: false, semester: { not: null } },
      select: { semester: true },
      distinct: ['semester'],
    }),
    prisma.dokumenUpload.findMany({
      where: { is_deleted: false, jenjang: { not: null } },
      select: { jenjang: true },
      distinct: ['jenjang'],
      orderBy: { jenjang: 'asc' },
    }),
    prisma.dokumenUpload.findMany({
      where: { is_deleted: false, status: { not: null } },
      select: { status: true },
      distinct: ['status'],
    }),
  ]);

  return {
    tipe: tipe.map((row) => ({
      id: Number(row.id),
      nama_tipe: row.nama_tipe,
      kode_tipe: row.kode_tipe,
    })),
    tahun_akademik: tahun
      .map((row) => row.tahun_akademik)
      .filter((nilai): nilai is number => nilai !== null)
      .sort((a, b) => b - a),
    semester: semester
      .map((row) => row.semester)
      .filter((nilai): nilai is string => typeof nilai === 'string')
      .sort(),
    jenjang: jenjang
      .map((row) => row.jenjang)
      .filter((nilai): nilai is string => typeof nilai === 'string')
      .sort(),
    status: status
      .map((row) => row.status)
      .filter((nilai): nilai is string => typeof nilai === 'string')
      .sort(),
  };
}

/** Metadata yang boleh dikirim saat mengunggah dokumen peserta. */
export interface DokumenUnggahanBaru {
  /** Id baris `dokumen_tipe` (jenis dokumen). */
  tipeId: number;
  tahunAkademik?: number | null;
  semester?: string | null;
  jenjang?: string | null;
  status?: string | null;
  catatan?: string | null;
  tanggalTerbit?: Date | null;
  tanggalKadaluarsa?: Date | null;
  ipk?: number | null;
  ip?: number | null;
}

/**
 * Simpan satu berkas `dokumen_upload` untuk seorang peserta.
 *
 * Berkas fisik sudah ditulis oleh controller (`storeUpload`); fungsi ini
 * hanya mencatat barisnya supaya service tetap satu-satunya tempat yang
 * menyentuh Prisma untuk tabel `dokumen_upload`.
 *
 * @param siswaId Peserta pemilik berkas.
 * @param berkas Nama berkas tersimpan + path relatifnya.
 * @param data Metadata formulir unggah.
 * @param dientryOleh Nama user yang mengunggah.
 */
export async function buatDokumenUnggahan(
  siswaId: number,
  berkas: {
    filename: string;
    originalName?: string;
    relativePath: string;
    mimeType: string;
    size: number;
  },
  data: DokumenUnggahanBaru,
  dientryOleh: string | null,
): Promise<{ id: number; filename: string; path: string }> {
  const row = await prisma.dokumenUpload.create({
    data: {
      siswa_id: BigInt(siswaId),
      document_type_id: BigInt(data.tipeId),
      tahun_akademik: data.tahunAkademik ?? null,
      semester: data.semester ?? null,
      jenjang: data.jenjang ?? null,
      status: data.status ?? 'Pending',
      notes: data.catatan ?? null,
      issue_date: data.tanggalTerbit ?? null,
      expiry_date: data.tanggalKadaluarsa ?? null,
      ipk: data.ipk ?? null,
      ip: data.ip ?? null,
      filename: berkas.filename,
      // Nama asli dari perangkat user — bukan nama file tersimpan.
      original_filename: berkas.originalName ?? berkas.filename,
      file_path: berkas.relativePath,
      file_type: berkas.mimeType,
      file_size: berkas.size,
      dientry_oleh: dientryOleh,
      created_at: new Date(),
      updated_at: new Date(),
      is_deleted: false,
    },
  });

  return { id: Number(row.id), filename: row.filename, path: row.file_path };
}
