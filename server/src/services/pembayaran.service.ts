import type { Prisma } from '@prisma/client';
import { type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery, type BuiltListQuery } from '../repositories/query';
import { buildPembayaranScopePredicate, buildSiswaScopePredicate } from './scope.service';

/**
 * Service list & detail Pembayaran (Invoice & Transkrip).
 *
 * Tabel `pembayaran` (20 kolom) adalah domain "Invoice & Transkrip" —
 * memuat link & tanggal rilis transkrip, link & tanggal rilis invoice,
 * total invoice, bukti pembayaran, dan status pembayaran.
 *
 * Paritas legacy `app/controllers/PembayaranController.php`:
 * - 28 kolom `pembayaran.*` + 8 kolom `siswa.*` ikut dicari,
 * - default order `siswa_nama ASC` lalu `Tahun_Akademik DESC`,
 * - default limit 100 (`MAX_RECORD_COUNT`),
 * - row-scope mengikuti `siswa.provinsi` / `siswa.kabkota`.
 *
 * CATATAN SNAPSHOT: `pembayaran.Provinsi` & `pembayaran.Nama_Siswa` adalah
 * kolom **snapshot** (diisi dari input klien) — bisa stale/kosong. Karena
 * row-scope legacy & agregasi dashboard memakai relasi `siswa`, filter pun
 * harus lewat relasi yang sama (lihat `relationFilters` di bawah).
 */

/**
 * Kolom `pembayaran.*` yang bisa dicari — daftar persis seperti legacy
 * `PembayaranController::index()`.
 *
 * Kolom TANGGAL & NUMERIK sengaja TIDAK ada di sini — Prisma tidak mendukung
 * `contains` pada `DateTime`/`Int`/`Decimal`. Kolom-kolom itu ditangani lewat
 * daftar terpisah di bawah.
 */
export const PEMBAYARAN_SEARCHABLE_COLUMNS = [
  'nama_siswa',
  'provinsi',
  'semester',
  'transcript_link',
  'invoice_link',
  'keterangan_invoice',
  'bukti_pembayaran',
  'status_pembayaran',
  'dientry_oleh',
] as const;

/**
 * Kolom relasi `siswa.*` yang ikut dicari — 8 kolom teks legacy.
 *
 * Dicocokkan lewat RELASI (`siswa: { OR: [...] }`), bukan kolom datar,
 * supaya `?search=Andi` menemukan peserta yang namanya ada di tabel
 * `siswa` walau kolom snapshot `Nama_Siswa` kosong.
 */
export const PEMBAYARAN_RELATION_SEARCH_COLUMNS = [
  'nama',
  'nik',
  'email',
  'notelp',
  'provinsi',
  'kabkota',
  'alamat',
] as const;

/** Kolom enum pada relasi `siswa` (`siswa.jkelamin`). */
export const PEMBAYARAN_RELATION_ENUM_SEARCH_COLUMNS = {
  siswa: { jkelamin: ['Pria', 'Wanita'] },
} as const;

/** Kolom tanggal pada relasi `siswa` (`siswa.tanggallahir`). */
export const PEMBAYARAN_RELATION_DATE_SEARCH_COLUMNS = {
  siswa: ['tanggallahir'],
} as const;

/** Kolom numerik bulat pada relasi `siswa` (`siswa.id`). */
export const PEMBAYARAN_RELATION_NUMERIC_SEARCH_COLUMNS = {
  siswa: ['id'],
} as const;

/** Kolom DECIMAL yang ikut dicari — dicocokkan dengan kesamaan numerik. */
export const PEMBAYARAN_DECIMAL_SEARCH_COLUMNS = ['total_invoice'] as const;

/** Kolom INTEGER yang ikut dicari — dicocokkan dengan kesamaan numerik. */
export const PEMBAYARAN_INT_SEARCH_COLUMNS = ['tahun_akademik'] as const;

/** Kolom NUMERIK di dalam tabel (`pembayaran.id`, `pembayaran.siswa_id`). */
export const PEMBAYARAN_NUMERIC_SEARCH_COLUMNS = ['id', 'siswa_id'] as const;

/** Kolom tanggal yang ikut dicari — sebagai rentang hari bila format YYYY-MM-DD. */
export const PEMBAYARAN_DATE_SEARCH_COLUMNS = [
  'tanggal_rilis_transcript',
  'tanggal_rilis_invoice',
  'tanggal_pembayaran',
] as const;

/**
 * Nilai `Status_Pembayaran` — PERSIS sama dengan legacy
 * (`app/views/partials/pembayaran/belum_dibayar.php:201-209`).
 *
 * Ketiganya string bebas di database (kolom `text`), jadi daftar ini dipakai
 * untuk (a) normalisasi filter agar case-insensitive, dan (b) offering
 * filter dropdown di UI.
 */
export const STATUS_PEMBAYARAN = ['Belum Dibayar', 'Siap Dibayar', 'Sudah Dibayar'] as const;

/** Tipe nilai status pembayaran. */
export type StatusPembayaran = (typeof STATUS_PEMBAYARAN)[number];

/**
 * Kolom yang boleh jadi dasar sorting.
 *
 * Legacy `pembayaran/list.php` punya 6 tautan sort:
 * `Tahun_Akademik`, `Semester`, `Transcript_Link`,
 * `Tanggal_Rilis_Transcript`, `Invoice_Link`, `Tanggal_Rilis_Invoice`.
 * Semuanya dipertahankan, ditambah `status_pembayaran`, `total_invoice`,
 * `tanggal_pembayaran` (dipakai filter cepat modern).
 */
export const PEMBAYARAN_ORDER_COLUMNS = [
  'id',
  'tahun_akademik',
  'semester',
  'jenjang',
  'status_pembayaran',
  'total_invoice',
  'transcript_link',
  'tanggal_rilis_transcript',
  'invoice_link',
  'tanggal_rilis_invoice',
  'tanggal_pembayaran',
  'created_at',
  'updated_at',
] as const;

/** Field yang boleh dipakai sebagai filter per-field. */
export const PEMBAYARAN_FILTERABLE_FIELDS = [
  'status_pembayaran',
  'status_pembayaran_exact',
  'tahun_akademik',
  'semester',
  'jenjang',
  'provinsi',
  'siswa_id',
] as const;

/** Parameter query list Pembayaran. */
export interface PembayaranListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  /** Filter per-field gaya legacy (`?field=...&value=...`). */
  field?: string;
  value?: string;
  status_pembayaran?: string;
  /** Filter status persis (bukan case-insensitive contains). */
  status_pembayaran_exact?: string;
  tahun_akademik?: string;
  semester?: string;
  /** Saring jenjang studi: S1, S2, S3, D3, D4, Profesi, Lisensi, Associate Degree. */
  jenjang?: string;
  provinsi?: string;
  siswa_id?: string;
}

/** Hasil list beserta metadata paginasi. */
export interface PembayaranListResult {
  data: unknown[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/**
 * Susun filter per-field.
 *
 * Legacy memakai gaya `?field=nama&value=x`. Sistem baru mendukung gaya itu
 * **dan** penulisan langsung (`?status_pembayaran=Belum Dibayar`).
 */
export function buildPembayaranFilters(
  params: PembayaranListParams,
): Record<string, string | undefined> {
  const filters: Record<string, string | undefined> = {
    semester: params.semester,
    provinsi: params.provinsi,
  };

  // Filter status persis: nilai harus salah satu dari 3 status legacy.
  // Pencocokan case-insensitive (paritas MySQL collation `utf8_general_ci`).
  const statusPersis = params.status_pembayaran_exact?.trim();
  if (statusPersis) {
    const kanonik = STATUS_PEMBAYARAN.find(
      (nilai) => nilai.toLowerCase() === statusPersis.toLowerCase(),
    );
    // Nilai di luar daftar diabaikan — bukan error 500 dari Prisma.
    if (kanonik) {
      filters.status_pembayaran = kanonik;
    }
  }

  // Gaya legacy `?field=...&value=...` — hanya jika field memang boleh difilter.
  const legacyField = params.field?.trim().toLowerCase();
  const legacyValue = params.value?.trim();
  if (
    legacyField &&
    legacyValue &&
    (PEMBAYARAN_FILTERABLE_FIELDS as readonly string[]).includes(legacyField)
  ) {
    if (legacyField === 'status_pembayaran') {
      filters.status_pembayaran = legacyValue;
    } else if (legacyField === 'status_pembayaran_exact') {
      const kanonik = STATUS_PEMBAYARAN.find(
        (nilai) => nilai.toLowerCase() === legacyValue.toLowerCase(),
      );
      if (kanonik) filters.status_pembayaran = kanonik;
    } else {
      filters[legacyField] = legacyValue;
    }
  }

  return filters;
}

/**
 * Normalisasi parameter `siswa_id` menjadi angka untuk kolom BIGINT.
 *
 * Query string selalu mengirim string. Prisma hanya menerima angka untuk
 * kolom BIGINT — string angka ditolak (`invalid digit found in string`),
 * dan string non-angka juga ditolak (HTTP 500). Jadi:
 * - string angka sah → angka (dipakai sebagai filter PERSIS),
 * - nilai lain / kosong → `undefined` (filter diabaikan, bukan error).
 *
 * @param nilai Nilai mentah dari query string.
 */
function normalizeSiswaId(nilai: string | undefined): number | undefined {
  if (nilai === undefined || nilai === null) return undefined;

  const teks = String(nilai).trim();
  if (!/^\d+$/.test(teks)) return undefined;

  const angka = Number(teks);
  // Nilai di luar rentang int8 tak bisa disimpan — abaikan filter.
  if (!Number.isSafeInteger(angka) || angka > Number.MAX_SAFE_INTEGER) return undefined;

  return angka;
}

/** Bangun query list Pembayaran (tanpa row-scope). */
export function buildPembayaranQuery(params: PembayaranListParams): BuiltListQuery {
  return buildListQuery({
    searchableColumns: PEMBAYARAN_SEARCHABLE_COLUMNS,
    numericSearchColumns: PEMBAYARAN_NUMERIC_SEARCH_COLUMNS,
    decimalSearchColumns: PEMBAYARAN_DECIMAL_SEARCH_COLUMNS,
    intSearchColumns: PEMBAYARAN_INT_SEARCH_COLUMNS,
    dateSearchColumns: PEMBAYARAN_DATE_SEARCH_COLUMNS,
    relationSearchColumns: { siswa: PEMBAYARAN_RELATION_SEARCH_COLUMNS },
    relationEnumSearchColumns: PEMBAYARAN_RELATION_ENUM_SEARCH_COLUMNS,
    relationDateSearchColumns: PEMBAYARAN_RELATION_DATE_SEARCH_COLUMNS,
    relationNumericSearchColumns: PEMBAYARAN_RELATION_NUMERIC_SEARCH_COLUMNS,
    allowedOrderColumns: PEMBAYARAN_ORDER_COLUMNS,
    defaultOrder: { tahun_akademik: 'desc' },
    filterableFields: [
      ...PEMBAYARAN_FILTERABLE_FIELDS,
      'status_pembayaran',
    ],
    // `tahun_akademik` bertipe INTEGER — query string selalu mengirim
    // string, dan `equals` dengan string tak cocok dengan kolom int.
    // Filter ini karena itu lewat `exactFilters` (yang menormalkan
    // string angka → number), bukan `filters`.
    //
    // `siswa_id` bertipe BIGINT — dikembalikan juga lewat `exactFilters`
    // karena nilainya harus cocok PERSIS (bukan `contains`). Tanpa ini
    // filter `?siswa_id=` diam-diam DIABAIKAN dan endpoint mengembalikan
    // semua baris — bukan hanya baris peserta tersebut.
    exactFilters: {
      tahun_akademik: params.tahun_akademik,
      // `siswa_id` bertipe BIGINT. Nilainya harus berupa ANGKA — string
      // angka tak bisa dipakai langsung, dan string non-angka (mis.
      // `?siswa_id=abc`) akan membuat Prisma melempar error internal
      // (HTTP 500). Nilai yang tak valid diabaikan (filter tak
      // diterapkan), bukan error.
      siswa_id: normalizeSiswaId(params.siswa_id),
      // `jenjang` dibandingkan PERSIS supaya "S1" tidak ikut mencocokkan
      // "S1 + Profesi Apoteker".
      jenjang: params.jenjang?.trim() || undefined,
    },
    // `Provinsi` di tabel `pembayaran` adalah kolom SNAPSHOT — bisa
    // stale/kosong. Row-scope legacy & agregasi dashboard memakai relasi
    // `siswa`, jadi filter harus lewat relasi yang sama supaya angka
    // konsisten.
    relationFilters: {
      provinsi: { relation: 'siswa', column: 'provinsi' },
    },
    search: params.search,
    page: params.page,
    limit: params.limit,
    orderby: params.orderby,
    ordertype: params.ordertype,
    filters: buildPembayaranFilters(params),
  });
}

/**
 * Ambil detail satu pembayaran dengan row-scope.
 *
 * Baris di luar row-scope user diperlakukan sebagai TIDAK ADA (null),
 * bukan 403 — supaya keberadaan baris milik wilayah lain tidak bocor.
 *
 * @param id Id pembayaran.
 * @param user User yang sedang login.
 */
export async function getPembayaranDetail(
  id: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<unknown | null> {
  const row = await prisma.pembayaran.findFirst({
    where: {
      id: BigInt(id),
      deleted_at: null,
      AND: [buildPembayaranScopePredicate<Prisma.PembayaranWhereInput>(user)],
    },
    include: {
      siswa: {
        select: {
          nama: true,
          provinsi: true,
          kabkota: true,
          nik: true,
          email: true,
          notelp: true,
          alamat: true,
          jkelamin: true,
        },
      },
    },
  });

  return row ?? null;
}

/**
 * List Pembayaran dengan row-scope user.
 * `meta.total` dihitung setelah scoping.
 */
export async function listPembayaran(
  params: PembayaranListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<PembayaranListResult> {
  const query = buildPembayaranQuery(params);

  // Row-scope memakai relasi `siswa` (provinsi/kabkota) — sama seperti
  // legacy dan sama seperti modul `beasiswa`.
  const scopeWhere = buildPembayaranScopePredicate<Prisma.PembayaranWhereInput>(user);

  const where = {
    AND: [query.where, scopeWhere, { deleted_at: null }],
  } as Prisma.PembayaranWhereInput;

  const [rows, total] = await prisma.$transaction([
    prisma.pembayaran.findMany({
      where,
      orderBy: query.orderBy as Prisma.PembayaranOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
      include: {
        siswa: {
          select: {
            id: true,
            nama: true,
            provinsi: true,
            kabkota: true,
            nik: true,
            email: true,
            notelp: true,
            jkelamin: true,
          },
        },
      },
    }),
    prisma.pembayaran.count({ where }),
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
 * Opsi dropdown untuk filter & form (nama siswa, provinsi, kab/kota).
 *
 * PENTING: opsi harus diturunkan dari data **tak terfilter** — kalau
 * berasal dari agregat yang sedang difilter, daftar opsi menyusut jadi
 * satu nilai (user terkunci di filter yang sedang aktif).
 *
 * Sumber opsi:
 * - `m_tahun_akademik.tahun_akademik` — daftar tahun akademik,
 * - `m_semester.semester` — daftar semester,
 * - `siswa` — nama peserta + provinsi + kab/kota (dibatasi row-scope).
 *
 * @param user User yang sedang login (untuk row-scope).
 */
export async function getPembayaranOptions(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<{
  tahun_akademik: string[];
  semester: string[];
  jenjang: string[];
  provinsi: string[];
  kabkota: string[];
}> {
  // `siswa` adalah tabel yang di-query, bukan relasi — jadi predicate-nya
  // memakai kolom `siswa` sendiri (`buildSiswaScopePredicate`). Versi relasi
  // (`buildPembayaranScopePredicate`) menghasilkan `{ siswa: {...} }` yang
  // tidak dikenal Prisma di sini dan menggagalkan endpoint.
  const scope = buildSiswaScopePredicate<Prisma.SiswaWhereInput>(user);

  const [tahun, semester, jenjang, siswa] = await Promise.all([
    prisma.mTahunAkademik.findMany({
      select: { tahun_akademik: true },
      orderBy: { tahun_akademik: 'asc' },
    }),
    prisma.mSemester.findMany({
      select: { semester: true },
      orderBy: { semester: 'asc' },
    }),
    prisma.pembayaran.groupBy({
      by: ['jenjang'],
      where: { deleted_at: null, jenjang: { not: null } },
      orderBy: { jenjang: 'asc' },
    }),
    prisma.siswa.findMany({
      where: { deleted_at: null, AND: [scope] },
      select: { nama: true, provinsi: true, kabkota: true },
      orderBy: { nama: 'asc' },
    }),
  ]);

  // Nilai unik & terurut — `Set` membuang duplikat.
  //
  // PENTING: tabel `m_tahun_akademik` & `m_semester` TIDAK punya
  // constraint UNIQUE di database (lihat DDL legacy) — seed yang dijalankan
  // berkali-kali menyisipkan baris yang sama. Jadi opsi harus di-DEDUP
  // di sini, bukan mengandalkan unique constraint.
  const unik = (nilai: (string | null)[]): string[] =>
    [...new Set(nilai.filter((item): item is string => Boolean(item && item.trim())))].sort();

  return {
    tahun_akademik: unik(tahun.map((item) => item.tahun_akademik)),
    semester: unik(semester.map((item) => item.semester)),
    jenjang: unik(jenjang.map((item) => item.jenjang)),
    provinsi: unik(siswa.map((item) => item.provinsi)),
    kabkota: unik(siswa.map((item) => item.kabkota)),
  };
}
