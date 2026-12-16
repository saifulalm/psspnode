import type { Prisma } from '@prisma/client';
import {
  JENIS_KELAMIN,
  KELULUSAN_TEPAT_WAKTU,
  type CurrentUser,
} from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery, type BuiltListQuery } from '../repositories/query';
import { buildRelationScopePredicate } from './scope.service';

/**
 * Service list Beasiswa.
 *
 * Paritas legacy:
 * - kolom pencarian: 37 kolom `beasiswa.*` (spec §4.3),
 * - default order `nama_siswa ASC` (legacy memakai `siswa_nama ASC`),
 * - default limit 100,
 * - row-scope mengikuti `siswa.provinsi` / `siswa.kabkota`.
 */

/**
 * Kolom `beasiswa.*` yang bisa dicari — daftar persis seperti legacy
 * `BeasiswaController.php` (37 kolom). Kolom ENUM (`jenis_kelamin`,
 * `kelulusan_tepat_waktu`) TIDAK boleh ada di sini — Prisma menolak
 * `contains` pada kolom enum, dan itu membuat endpoint balas 500.
 */
export const BEASISWA_SEARCHABLE_COLUMNS = [
  'nama_siswa',
  'nik',
  'provinsi',
  'asal_daerah',
  'negara',
  'negara_bagian',
  'universitas',
  'jurusan',
  'jenjang_pendidikan',
  'status_siswa',
  'status_beasiswa',
  'status_universitas',
  'informasi_periode_ipk',
  'rekomendasi',
  'website_universitas',
  'mata_uang',
  'catatan_evaluasi_transkrip_khs',
  'keterangan',
  'notes',
  'email_akademik',
  'dientry_oleh',
  'norek_siswa',
  'norek_universitas',
] as const;

/**
 * Kolom DECIMAL yang ikut dicari — dicocokkan dengan kesamaan numerik bila
 * term-nya berupa angka (Prisma tidak mendukung `contains` pada Decimal).
 */
export const BEASISWA_DECIMAL_SEARCH_COLUMNS = [
  'ipk',
  'ip_semester_terakhir',
  'biaya_hidup',
  'realisasi_biayahidup',
  'biaya_pendidikan',
  'realisasi_biayapendidikan',
  'tunggakan',
] as const;

/**
 * Kolom INTEGER yang ikut dicari — dicocokkan dengan kesamaan numerik.
 */
export const BEASISWA_INT_SEARCH_COLUMNS = [
  'tahun_dimulai_beasiswa',
  'tahun_akhir_beasiswa',
  'estimasi_kelulusan',
] as const;

/**
 * Kolom `siswa.*` yang ikut dicari — 11 kolom teks legacy.
 *
 * Dicocokkan lewat RELASI (`siswa: { OR: [...] }`), bukan kolom datar.
 * `email_pribadi` & `invoice_terbaru` yang ada di legacy TIDAK ada di DDL
 * tabel `beasiswa` R1 (keduanya berada di tabel `dokumen`) — tidak bisa
 * searched di modul ini.
 */
export const BEASISWA_RELATION_SEARCH_COLUMNS = [
  'nama',
  'provinsi',
  'kabkota',
  'nik',
  'email',
  'notelp',
  'alamat',
  'profilephoto',
  'dientry_oleh',
] as const;

/** Kolom enum pada relasi `siswa` (`siswa.jkelamin`). */
export const BEASISWA_RELATION_ENUM_SEARCH_COLUMNS = {
  siswa: { jkelamin: JENIS_KELAMIN },
} as const;

/** Kolom tanggal pada relasi `siswa` (`siswa.tanggallahir`). */
export const BEASISWA_RELATION_DATE_SEARCH_COLUMNS = {
  siswa: ['tanggallahir'],
} as const;

/** Kolom numerik bulat pada relasi `siswa` (`siswa.id`). */
export const BEASISWA_RELATION_NUMERIC_SEARCH_COLUMNS = {
  siswa: ['id'],
} as const;

/** Kolom enum yang ikut dicari. */
export const BEASISWA_ENUM_SEARCH_COLUMNS = {
  jenis_kelamin: JENIS_KELAMIN,
  kelulusan_tepat_waktu: KELULUSAN_TEPAT_WAKTU,
} as const;

/** Kolom tanggal yang ikut dicari. */
export const BEASISWA_DATE_SEARCH_COLUMNS = ['tanggal_release_transkrip'] as const;

/** Kolom numerik yang ikut dicari. */
export const BEASISWA_NUMERIC_SEARCH_COLUMNS = ['id', 'siswa_id'] as const;

/** Kolom yang boleh jadi dasar sorting. */
export const BEASISWA_ORDER_COLUMNS = [
  'id',
  'nama_siswa',
  'provinsi',
  'status_siswa',
  'status_beasiswa',
  'universitas',
  'jurusan',
  'tanggal_release_transkrip',
  'created_at',
  'updated_at',
] as const;

/** Field yang boleh dipakai sebagai filter per-field. */
export const BEASISWA_FILTERABLE_FIELDS = [
  'status_siswa',
  'status_beasiswa',
  'status_universitas',
  'provinsi',
  'negara',
  'universitas',
  'jurusan',
  'jenjang_pendidikan',
  'kelulusan_tepat_waktu',
] as const;

/**
 * Filter yang bertipe enum — nilainya harus salah satu dari daftar.
 * Nilai di luar daftar diabaikan (bukan error 500 dari Prisma).
 */
export const BEASISWA_ENUM_FILTER_FIELDS = {
  kelulusan_tepat_waktu: KELULUSAN_TEPAT_WAKTU,
} as const;

/** Parameter query list Beasiswa. */
export interface BeasiswaListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  /** Filter per-field gaya legacy (`?field=status_siswa&value=Aktif`). */
  field?: string;
  value?: string;
  status_siswa?: string;
  status_beasiswa?: string;
  status_universitas?: string;
  provinsi?: string;
  negara?: string;
  universitas?: string;
  jurusan?: string;
  jenjang_pendidikan?: string;
  kelulusan_tepat_waktu?: string;
}

/** Hasil list beserta metadata paginasi. */
export interface BeasiswaListResult {
  data: unknown[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/**
 * Susun filter per-field.
 *
 * Legacy memakai gaya `?field=nama&value=x`. Sistem baru mendukung gaya itu
 * **dan** penulisan langsung (`?status_siswa=Aktif`) dengan hasil identik.
 */
export function buildBeasiswaFilters(params: BeasiswaListParams): Record<string, string | undefined> {
  const filters: Record<string, string | undefined> = {
    status_siswa: params.status_siswa,
    status_beasiswa: params.status_beasiswa,
    status_universitas: params.status_universitas,
    provinsi: params.provinsi,
    negara: params.negara,
    universitas: params.universitas,
    jurusan: params.jurusan,
    jenjang_pendidikan: params.jenjang_pendidikan,
    kelulusan_tepat_waktu: params.kelulusan_tepat_waktu,
  };

  // Gaya legacy `?field=...&value=...` — hanya jika field memang boleh difilter.
  const legacyField = params.field?.trim().toLowerCase();
  const legacyValue = params.value?.trim();
  if (
    legacyField &&
    legacyValue &&
    (BEASISWA_FILTERABLE_FIELDS as readonly string[]).includes(legacyField)
  ) {
    filters[legacyField] = legacyValue;
  }

  return filters;
}

/** Bangun query list Beasiswa (tanpa row-scope). */
export function buildBeasiswaQuery(params: BeasiswaListParams): BuiltListQuery {
  return buildListQuery({
    searchableColumns: BEASISWA_SEARCHABLE_COLUMNS,
    numericSearchColumns: BEASISWA_NUMERIC_SEARCH_COLUMNS,
    decimalSearchColumns: BEASISWA_DECIMAL_SEARCH_COLUMNS,
    intSearchColumns: BEASISWA_INT_SEARCH_COLUMNS,
    enumSearchColumns: BEASISWA_ENUM_SEARCH_COLUMNS,
    dateSearchColumns: BEASISWA_DATE_SEARCH_COLUMNS,
    relationSearchColumns: { siswa: BEASISWA_RELATION_SEARCH_COLUMNS },
    relationEnumSearchColumns: BEASISWA_RELATION_ENUM_SEARCH_COLUMNS,
    relationDateSearchColumns: BEASISWA_RELATION_DATE_SEARCH_COLUMNS,
    relationNumericSearchColumns: BEASISWA_RELATION_NUMERIC_SEARCH_COLUMNS,
    allowedOrderColumns: BEASISWA_ORDER_COLUMNS,
    enumFilterFields: BEASISWA_ENUM_FILTER_FIELDS,
    // `provinsi` & `kabkota` di tabel `beasiswa` adalah kolom SNAPSHOT
    // (diisi dari input klien) — bisa stale/kosong. Row-scope legacy dan
    // agregasi dashboard memakai RELASI `siswa`, jadi filter pun harus lewat
    // relasi yang sama supaya globe/KPI/drill-down konsisten.
    relationFilters: {
      provinsi: { relation: 'siswa', column: 'provinsi' },
    },
    // Legacy: list Beasiswa urut `siswa_nama ASC`.
    defaultOrder: { nama_siswa: 'asc' },
    filterableFields: BEASISWA_FILTERABLE_FIELDS,
    search: params.search,
    page: params.page,
    limit: params.limit,
    orderby: params.orderby,
    ordertype: params.ordertype,
    filters: buildBeasiswaFilters(params),
  });
}

/**
 * Ambil detail satu beasiswa dengan row-scope.
 *
 * Row-scope Beasiswa mengikuti wilayah SISWA (paritas legacy). Baris di luar
 * wilayah user diperlakukan sebagai TIDAK ADA (null), bukan 403 — supaya
 * perbedaan status tidak membocorkan keberadaan baris milik wilayah lain.
 *
 * @param id Id beasiswa.
 * @param user User yang sedang login.
 */
export async function getBeasiswaDetail(
  id: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<unknown | null> {
  const row = await prisma.beasiswa.findFirst({
    where: {
      id: BigInt(id),
      deleted_at: null,
      AND: [buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user)],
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
          tanggallahir: true,
          profilephoto: true,
        },
      },
    },
  });

  return row ?? null;
}

/**
 * Ambil SEMUA baris `beasiswa` milik seorang siswa (multi-jenjang).
 *
 * INI endpoint kunci untuk kasus "mahasiswa sudah punya jenjang S2, maka S1
 * juga harus terbaca detail". Tabel `beasiswa` punya FK `siswa_id` **tanpa**
 * constraint UNIQUE — jadi satu siswa boleh punya banyak baris (S1, S2, S3),
 * dan DB sudah mendukungnya sejak awal. Yang belum ada adalah cara
 * membacanya sekaligus: `GET /api/beasiswa/:id` hanya mengambil satu baris,
 * sehingga baris S1 milik peserta yang sama tak pernah terlihat.
 *
 * Urutan: jenjang naik (S1 → S2 → S3) lalu tahun mulai DESC. Jenjang "S10"
 * tidak ada di domain, jadi perbandingan teks aman untuk daftar pendek.
 *
 * @param siswaId Id siswa.
 * @param user User yang sedang login (untuk row-scope).
 */
export async function listBeasiswaBySiswa(
  siswaId: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<unknown[]> {
  // Row-scope: peserta harus berada di wilayah user. Bila di luar wilayah,
  // hasilnya kosong (bukan 403) — konsisten dengan `getBeasiswaDetail`.
  const scope = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);

  const rows = await prisma.beasiswa.findMany({
    where: {
      siswa_id: BigInt(siswaId),
      deleted_at: null,
      AND: [scope],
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
          tanggallahir: true,
          profilephoto: true,
        },
      },
    },
    orderBy: [{ jenjang_pendidikan: 'asc' }, { tahun_dimulai_beasiswa: 'desc' }],
  });

  // Profil kampus (alamat, website, status) diambil satu query untuk
  // seluruh nama universitas yang muncul, lalu ditempel ke tiap baris.
  return lampirkanProfilUniversitas(normalisasiStatusAkademik(rows));
}

/**
 * Profil tambahan universitas untuk satu baris `beasiswa`.
 *
 * Tabel `beasiswa` hanya menyimpan NAMA universitas (snapshot), sedangkan
 * alamat, website, dan status berada di tabel `universitas`. Halaman detail
 * peserta butuh keduanya (kartu "Informasi Universitas"), jadi service
 * menempelkan profil kampus pada tiap baris.
 *
 * Snapshot baris selalu menang bila terisi — ia yang dipakai saat data
 * peserta diinput; tabel `universitas` dipakai sebagai cadangan.
 */
export interface ProfilUniversitas {
  nama: string | null;
  negara: string | null;
  negara_bagian: string | null;
  website: string | null;
  alamat: string | null;
  status: string | null;
}

/**
 * Tempelkan profil universitas ke baris `beasiswa`.
 *
 * Query dilakukan SATU KALI untuk seluruh nama kampus yang muncul, lalu
 * dipetakan di memori — bukan satu query per baris (N+1).
 *
 * @param rows Baris `beasiswa` milik satu peserta.
 */
async function lampirkanProfilUniversitas<T extends { universitas: string | null }>(
  rows: T[],
): Promise<(T & { univ: ProfilUniversitas | null })[]> {
  const nama = [...new Set(rows.map((row) => row.universitas).filter((item): item is string => Boolean(item)))];
  if (nama.length === 0) {
    return rows.map((row) => ({ ...row, univ: null }));
  }

  const daftar = await prisma.universitas.findMany({
    where: { nama_universitas: { in: nama } },
    select: {
      nama_universitas: true,
      negara: true,
      negara_bagian: true,
      website_universitas: true,
      alamat_pos_universitas: true,
      alamat_universitas: true,
      status_universitas: true,
    },
  });

  const peta = new Map(daftar.map((item) => [item.nama_universitas, item]));

  return rows.map((row) => {
    const profil = row.universitas ? peta.get(row.universitas) : undefined;

    return {
      ...row,
      univ: profil
        ? {
            nama: row.universitas,
            negara: profil.negara,
            negara_bagian: profil.negara_bagian,
            website: profil.website_universitas,
            alamat: profil.alamat_pos_universitas ?? profil.alamat_universitas,
            status: profil.status_universitas,
          }
        : null,
    };
  });
}

/**
 * Kategori resmi status akademik peserta — dipakai untuk memvalidasi nilai
 * yang dibaca dari kolom `notes` (lihat `normalisasiStatusAkademik`).
 */
export const KATEGORI_STATUS_AKADEMIK: readonly string[] = [
  'Sangat Baik',
  'Baik',
  'Cukup',
  'Kurang',
];

/**
 * Normalisasi status akademik pada baris `beasiswa`.
 *
 * Kolom `status_akademik` di database kosong, sedangkan nilainya ada di
 * `notes` — importer staging memetakan kolom "Status Akademik" dari
 * spreadsheet ke `notes`. Jadi status dibaca dari `status_akademik` dulu,
 * lalu `notes` (hanya bila nilainya salah satu kategori resmi).
 *
 * @param rows Baris `beasiswa` milik satu peserta.
 */
export function normalisasiStatusAkademik<
  T extends { status_akademik: string | null; notes: string | null },
>(rows: T[]): T[] {
  return rows.map((row) => {
    if (row.status_akademik) return row;

    const dariNotes = row.notes?.trim();
    if (!dariNotes || !KATEGORI_STATUS_AKADEMIK.includes(dariNotes)) return row;

    return { ...row, status_akademik: dariNotes };
  });
}

/**
 * Ambil daftar peserta_beasiswa yang dikelompokkan per PESERTA.
 *
 * INI inti redesign R13: kasus "mahasiswa sudah ada jenjang S2, maka S1
 * juga harus terbaca detail".
 *
 * Tabel `beasiswa` punya FK `siswa_id` **tanpa** constraint UNIQUE — satu
 * siswa boleh punya banyak baris (S1, S2, S3). Tapi list biasa
 * (`listBeasiswa`) mengembalikan satu baris per record beasiswa, sehingga
 * peserta dengan 2 jenjang muncul 2 kali di tabel dan baris S1-nya
 * terpisah dari S2-nya.
 *
 * Endpoint ini mengembalikan SATU baris per peserta, dengan:
 * - `jenjang_list` — semua jenjang yang dimiliki peserta,
 * - `jumlah_jenjang` — jumlahnya,
 * - `id` — id baris beasiswa yang dipakai untuk aksi (baris terbaru).
 *
 * Query dua tahap:
 * 1. `groupBy` → daftar `siswa_id` unik + jumlah baris (untuk paginasi),
 * 2. ambil SEMUA baris untuk `siswa_id` di halaman itu (bukan cuma
 *    baris perPage) — supaya daftar jenjangnya lengkap.
 *
 * @param params Parameter query list.
 * @param user User yang sedang login (untuk row-scope).
 */
export async function listPesertaBeasiswa(
  params: BeasiswaListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<BeasiswaListResult> {
  const query = buildBeasiswaQuery(params);

  const scopeWhere = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);

  const where = {
    AND: [query.where, scopeWhere, { deleted_at: null }],
  } as Prisma.BeasiswaWhereInput;

  // Tahap 1 — daftar peserta unik. `groupBy` menghitung jumlah baris
  // scholarship per peserta, yang dipakai sebagai "jumlah jenjang".
  const grouped = await prisma.beasiswa.groupBy({
    by: ['siswa_id'],
    where,
    _count: { _all: true },
  });

  const total = grouped.length;

  // Paginasi diterapkan pada DAFTAR PESERTA (bukan baris beasiswa) —
  // supaya "halaman 2" berarti 100 peserta berikutnya, bukan 100 baris
  // scholarship yang bisa memotong satu peserta jadi dua halaman.
  const urut = grouped.sort((a, b) => {
    const idA = Number(a.siswa_id);
    const idB = Number(b.siswa_id);
    return query.orderBy.nama_siswa === 'desc' ? idB - idA : idA - idB;
  });

  const halaman = urut.slice(query.skip, query.skip + query.limit);
  const siswaIds = halaman.map((item) => item.siswa_id);

  if (siswaIds.length === 0) {
    return {
      data: [],
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        pages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  // Tahap 2 — SEMUA baris beasiswa untuk peserta di halaman ini.
  const semuaBaris = await prisma.beasiswa.findMany({
    where: {
      siswa_id: { in: siswaIds },
      deleted_at: null,
      AND: [scopeWhere],
    },
    include: {
      siswa: {
        select: {
          id: true,
          nama: true,
          provinsi: true,
          kabkota: true,
          nik: true,
          email: true,
          jkelamin: true,
        },
      },
    },
    orderBy: [{ jenjang_pendidikan: 'asc' }, { tahun_dimulai_beasiswa: 'desc' }],
  });

  // Kelompokkan per peserta.
  const perPeserta = new Map<string, typeof semuaBaris>();
  for (const baris of semuaBaris) {
    const kunci = baris.siswa_id.toString();
    const daftar = perPeserta.get(kunci) ?? [];
    daftar.push(baris);
    perPeserta.set(kunci, daftar);
  }

  const data = halaman.map((item) => {
    const baris = perPeserta.get(item.siswa_id.toString()) ?? [];

    // Jenjang unik, urut naik (S1 → S2 → S3).
    const jenjangList = [
      ...new Set(baris.map((b) => b.jenjang_pendidikan).filter((v): v is string => Boolean(v))),
    ].sort();

    // Baris utama = jenjang tertinggi (terakhir dalam urutan), atau baris
    // pertama bila tak ada jenjang.
    const utama = baris[baris.length - 1] ?? baris[0];

    return {
      ...(utama ?? {}),
      id: utama ? Number(utama.id) : Number(item.siswa_id),
      siswa_id: Number(item.siswa_id),
      jenjang_list: jenjangList,
      jenjang_pendidikan: jenjangList.join(' · '),
      jumlah_jenjang: jenjangList.length,
      // Data peserta diambil dari relasi (bukan snapshot) — snapshot bisa
      // stale, dan display harus selalu konsisten dengan filter.
      nama_siswa: utama?.siswa?.nama ?? utama?.nama_siswa ?? null,
      provinsi: utama?.siswa?.provinsi ?? utama?.provinsi ?? null,
      kabkota: utama?.siswa?.kabkota ?? null,
      siswa: utama?.siswa ?? null,
      // Seluruh baris scholarship peserta ini — dipakai drawer detail.
      semua_beasiswa: baris,
    };
  });

  return {
    data,
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * List Beasiswa dengan row-scope user.
 * `meta.total` dihitung setelah scoping.
 */
export async function listBeasiswa(
  params: BeasiswaListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<BeasiswaListResult> {
  const query = buildBeasiswaQuery(params);

  // Row-scope memakai kolom `siswa` (provinsi/kabkota) sesuai legacy:
  // Legacy memfilter `siswa.provinsi` / `siswa.kabkota`, bukan kolom
  // `beasiswa.provinsi` yang bisa kosong.
  const scopeWhere = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);

  // Baris yang sudah soft-deleted tidak pernah muncul di list.
  const where = {
    AND: [query.where, scopeWhere, { deleted_at: null }],
  } as Prisma.BeasiswaWhereInput;

  const [rows, total] = await prisma.$transaction([
    prisma.beasiswa.findMany({
      where,
      orderBy: query.orderBy as Prisma.BeasiswaOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
      include: {
        siswa: {
          select: {
            nama: true,
            provinsi: true,
            kabkota: true,
            nik: true,
            email: true,
            jkelamin: true,
          },
        },
      },
    }),
    prisma.beasiswa.count({ where }),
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
