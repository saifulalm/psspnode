import type { Prisma } from '@prisma/client';
import { JENIS_KELAMIN, type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery, type BuiltListQuery } from '../repositories/query';
import { buildAlumniScopePredicate } from './scope.service';

/**
 * Service modul Alumni (R20) — READ-ONLY.
 *
 * Tabel `alumni` menyimpan profil_graduates program beasiswa: identitas,
 * riwayat beasiswa & akademik, serta data pekerjaan dan media sosial.
 *
 * Berbeda dengan modul lain, tabel ini TIDAK punya relasi ke `siswa` —
 * berdiri sendiri, dan `email` adalah satu-satunya kunci yang
 * menghubungkan ke identitas orang. Karena itu:
 *
 * - row-scope memakai kolom sendiri (`asal_provinsi`, `kab_kota`) lewat
 *   `buildAlumniScopePredicate()`, bukan lewat relasi `siswa`;
 * - pencarian mengikuti 28 kolom legacy `AlumniController::index`;
 * - facet (sidebar) mengikuti 3 grup legacy `SharedController`:
 *   `Status_Pekerjaan`, `AsalProvinsi`, `NamaProgramBeasiswa`.
 */

/** Parameter query list alumni. */
export interface AlumniListParams {
  /** Term pencarian multi-kolom (28 kolom legacy). */
  search?: string;
  /** Halaman diminta (dimulai dari 1). */
  page?: number;
  /** Jumlah baris per halaman. */
  limit?: number;
  /** Kolom dasar sorting. */
  orderby?: string;
  /** Arah sorting. */
  ordertype?: 'asc' | 'desc';
  /** Filter status pekerjaan. */
  status_pekerjaan?: string;
  /** Filter provinsi asal. */
  asal_provinsi?: string;
  /** Filter program beasiswa. */
  nama_program_beasiswa?: string;
  /** Filter tahun wisuda. */
  tahun_wisuda?: number;
}

/**
 * Kolom yang boleh dipakai sebagai dasar sorting.
 *
 * Allowlist — nilai di luar daftar ini diabaikan oleh query builder, bukan
 * diteruskan ke Prisma (yang akan melempar error internal → HTTP 500).
 */
const ALUMNI_ORDER_COLUMNS = [
  'id',
  'nama',
  'jenis_kelamin',
  'tanggal_lahir',
  'email',
  'no_telp',
  'asal_provinsi',
  'kab_kota',
  'nama_program_beasiswa',
  'tahun_mulai_beasiswa',
  'tahun_akhir_beasiswa',
  'nama_universitas',
  'jurusan',
  'jenjang_kuliah',
  'tahun_wisuda',
  'status_pekerjaan',
  'nama_perusahaan',
  'negara',
  'negara_bagian',
  'timestamp',
  'created_at',
  'updated_at',
] as const;

/**
 * Kolom yang boleh dicari — mengikuti legacy `AlumniController::index`
 * (28 kolom, `AlumniID` & `Timestamp` digantikan oleh `id` & `timestamp`).
 */
const ALUMNI_SEARCH_COLUMNS = [
  'nama',
  'no_telp',
  'alamat_domisili',
  'asal_provinsi',
  'kab_kota',
  'nama_program_beasiswa',
  'nama_universitas',
  'jurusan',
  'jenjang_kuliah',
  'status_pekerjaan',
  'nama_perusahaan',
  'jabatan',
  'job_desc',
  'alamat_perusahaan',
  'negara',
  'negara_bagian',
  'linked_in_profile',
  'facebok_profile',
  'instagram',
  'twitter',
  'suku',
  'visi_target',
  'photo_upload',
  'email',
] as const;

/**
 * Bangun WHERE list alumni dari parameter query.
 *
 * Filter yang diberikan pengguna dan row-scope digabung dengan AND —
 * keduanya tak boleh saling menimpa.
 */
export function buildAlumniQuery(
  params: AlumniListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): BuiltListQuery {
  const query = buildListQuery({
    searchableColumns: ALUMNI_SEARCH_COLUMNS,
    // Kolom BIGINT — hanya dicocokkan bila term-nya angka.
    numericSearchColumns: ['id'],
    // Kolom enum `Jenis_Kelamin` — `contains` tak didukung Prisma untuk enum.
    enumSearchColumns: { jenis_kelamin: JENIS_KELAMIN },
    // Kolom DATE — `contains` tak didukung Prisma untuk DateTime.
    dateSearchColumns: ['tanggal_lahir'],
    // Kolom INTEGER — `contains` tak didukung Prisma untuk tipe numerik.
    intSearchColumns: [
      'tahun_mulai_beasiswa',
      'tahun_akhir_beasiswa',
      'tahun_wisuda',
    ],
    allowedOrderColumns: ALUMNI_ORDER_COLUMNS,
    defaultOrder: { id: 'desc' },
    orderby: params.orderby,
    ordertype: params.ordertype,
    filters: {
      status_pekerjaan: params.status_pekerjaan,
      asal_provinsi: params.asal_provinsi,
      nama_program_beasiswa: params.nama_program_beasiswa,
    },
    exactFilters: {
      tahun_wisuda: params.tahun_wisuda,
    },
    search: params.search,
    page: params.page,
    limit: params.limit,
  });

  const where = {
    AND: [
      query.where,
      buildAlumniScopePredicate<Prisma.AlumniWhereInput>(user),
      { deleted_at: null },
    ],
  } as unknown as Prisma.AlumniWhereInput;

  return { ...query, where: where as unknown as Prisma.SiswaWhereInput };
}

/** Bentuk baris alumni yang dikirim ke klien (snake_case). */
export interface AlumniBaris {
  /** Id baris alumni. */
  id: number;
  /** Nama lengkap alumni. */
  nama: string;
  /** Jenis kelamin (Pria/Wanita). */
  jenis_kelamin: string | null;
  /** Tanggal lahir (ISO). */
  tanggal_lahir: string | null;
  /** Email — kunci unik tabel. */
  email: string;
  /** Nomor telepon. */
  no_telp: string | null;
  /** Alamat domisili. */
  alamat_domisili: string | null;
  /** Provinsi asal. */
  asal_provinsi: string | null;
  /** Kabupaten/kota. */
  kab_kota: string | null;
  /** Nama program beasiswa. */
  nama_program_beasiswa: string | null;
  /** Tahun mulai beasiswa. */
  tahun_mulai_beasiswa: number | null;
  /** Tahun akhir beasiswa. */
  tahun_akhir_beasiswa: number | null;
  /** Nama universitas. */
  nama_universitas: string | null;
  /** Jurusan. */
  jurusan: string | null;
  /** Jenjang kuliah. */
  jenjang_kuliah: string | null;
  /** Tahun wisuda. */
  tahun_wisuda: number | null;
  /** Status pekerjaan. */
  status_pekerjaan: string | null;
  /** Nama perusahaan. */
  nama_perusahaan: string | null;
  /** Jabatan di perusahaan. */
  jabatan: string | null;
  /** Deskripsi pekerjaan. */
  job_desc: string | null;
  /** Alamat perusahaan. */
  alamat_perusahaan: string | null;
  /** Negara. */
  negara: string | null;
  /** Bagian negara (state/province). */
  negara_bagian: string | null;
  /** Tautan LinkedIn. */
  linked_in_profile: string | null;
  /** Tautan Facebook. */
  facebok_profile: string | null;
  /** Akun Instagram. */
  instagram: string | null;
  /** Akun Twitter. */
  twitter: string | null;
  /** Suku/etnis. */
  suku: string | null;
  /** Visi & target karier. */
  visi_target: string | null;
  /** Nama berkas foto. */
  photo_upload: string | null;
  /** Waktu rekaman (ISO). */
  timestamp: string;
}

/** Ubah nilai tanggal Prisma menjadi string ISO (atau null). */
function isoTanggal(nilai: Date | null): string | null {
  return nilai ? nilai.toISOString() : null;
}

/** Petakan baris Prisma menjadi bentuk respons API. */
function keBentukApi(baris: {
  id: bigint;
  nama: string;
  jenis_kelamin: string | null;
  tanggal_lahir: Date | null;
  email: string;
  no_telp: string | null;
  alamat_domisili: string | null;
  asal_provinsi: string | null;
  kab_kota: string | null;
  nama_program_beasiswa: string | null;
  tahun_mulai_beasiswa: number | null;
  tahun_akhir_beasiswa: number | null;
  nama_universitas: string | null;
  jurusan: string | null;
  jenjang_kuliah: string | null;
  tahun_wisuda: number | null;
  status_pekerjaan: string | null;
  nama_perusahaan: string | null;
  jabatan: string | null;
  job_desc: string | null;
  alamat_perusahaan: string | null;
  negara: string | null;
  negara_bagian: string | null;
  linked_in_profile: string | null;
  facebok_profile: string | null;
  instagram: string | null;
  twitter: string | null;
  suku: string | null;
  visi_target: string | null;
  photo_upload: string | null;
  timestamp: Date;
}): AlumniBaris {
  return {
    id: Number(baris.id),
    nama: baris.nama,
    jenis_kelamin: baris.jenis_kelamin,
    tanggal_lahir: isoTanggal(baris.tanggal_lahir),
    email: baris.email,
    no_telp: baris.no_telp,
    alamat_domisili: baris.alamat_domisili,
    asal_provinsi: baris.asal_provinsi,
    kab_kota: baris.kab_kota,
    nama_program_beasiswa: baris.nama_program_beasiswa,
    tahun_mulai_beasiswa: baris.tahun_mulai_beasiswa,
    tahun_akhir_beasiswa: baris.tahun_akhir_beasiswa,
    nama_universitas: baris.nama_universitas,
    jurusan: baris.jurusan,
    jenjang_kuliah: baris.jenjang_kuliah,
    tahun_wisuda: baris.tahun_wisuda,
    status_pekerjaan: baris.status_pekerjaan,
    nama_perusahaan: baris.nama_perusahaan,
    jabatan: baris.jabatan,
    job_desc: baris.job_desc,
    alamat_perusahaan: baris.alamat_perusahaan,
    negara: baris.negara,
    negara_bagian: baris.negara_bagian,
    linked_in_profile: baris.linked_in_profile,
    facebok_profile: baris.facebok_profile,
    instagram: baris.instagram,
    twitter: baris.twitter,
    suku: baris.suku,
    visi_target: baris.visi_target,
    photo_upload: baris.photo_upload,
    timestamp: baris.timestamp.toISOString(),
  };
}

/** Hasil list alumni. */
export interface AlumniListResult {
  /** Baris alumni pada halaman ini. */
  data: AlumniBaris[];
  /** Metadata pagination. */
  meta: { total: number; page: number; limit: number; pages: number };
}

/**
 * Daftar alumni dengan pencarian, filter facet, pagination, dan row-scope.
 */
export async function listAlumni(
  params: AlumniListParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<AlumniListResult> {
  const query = buildAlumniQuery(params, user);
  const where = query.where as unknown as Prisma.AlumniWhereInput;

  const [rows, total] = await prisma.$transaction([
    prisma.alumni.findMany({
      where,
      orderBy: query.orderBy as Prisma.AlumniOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
    }),
    prisma.alumni.count({ where }),
  ]);

  return {
    data: rows.map(keBentukApi),
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Rincian satu baris alumni — `null` bila tak ada atau di luar row-scope.
 */
export async function getAlumniDetail(
  id: bigint,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<AlumniBaris | null> {
  const row = await prisma.alumni.findFirst({
    where: {
      AND: [
        { id },
        buildAlumniScopePredicate<Prisma.AlumniWhereInput>(user),
        { deleted_at: null },
      ],
    },
  });

  return row === null ? null : keBentukApi(row);
}

/** Satu pasangan nilai + penghitung untuk facet. */
export interface AlumniFacet {
  /** Nilai facet. */
  nilai: string;
  /** Jumlah baris pada nilai itu. */
  total: number;
}

/** Angka ringkasan & facet untuk halaman alumni. */
export interface AlumniRingkasan {
  /** Total baris alumni dalam row-scope. */
  total: number;
  /** Jumlah alumni yang sudah bekerja. */
  bekerja: number;
  /** Jumlah alumni yang belum bekerja. */
  belumBekerja: number;
  /** Facet status pekerjaan. */
  statusPekerjaan: AlumniFacet[];
  /** Facet provinsi asal. */
  asalProvinsi: AlumniFacet[];
  /** Facet program beasiswa. */
  programBeasiswa: AlumniFacet[];
  /** Facet tahun wisuda. */
  tahunWisuda: AlumniFacet[];
}

/**
 * Ringkasan & facet dalam row-scope user.
 *
 * PENTING: facet dihitung dari baris yang sudah di-scope, bukan global —
 * kalau tidak, role provinsi bisa melihat daftar provinsi lain lewat
 * penghitung facet.
 */
export async function getAlumniRingkasan(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<AlumniRingkasan> {
  const where: Prisma.AlumniWhereInput = {
    AND: [
      buildAlumniScopePredicate<Prisma.AlumniWhereInput>(user),
      { deleted_at: null },
    ],
  };

  const [total, rows] = await prisma.$transaction([
    prisma.alumni.count({ where }),
    prisma.alumni.findMany({
      where,
      select: {
        status_pekerjaan: true,
        asal_provinsi: true,
        nama_program_beasiswa: true,
        tahun_wisuda: true,
      },
    }),
  ]);

  const hitung = (pilih: (row: (typeof rows)[number]) => string | null): AlumniFacet[] => {
    const peta = new Map<string, number>();
    for (const row of rows) {
      const kunci = pilih(row);
      if (kunci === null) continue;
      peta.set(kunci, (peta.get(kunci) ?? 0) + 1);
    }
    return [...peta.entries()]
      .map(([nilai, jumlah]) => ({ nilai, total: jumlah }))
      .sort((a, b) => b.total - a.total || a.nilai.localeCompare(b.nilai));
  };

  const statusPekerjaan = hitung((row) => row.status_pekerjaan?.trim() || null);
  const programBeasiswa = hitung((row) => row.nama_program_beasiswa?.trim() || null);
  const tahunWisuda = hitung((row) =>
    row.tahun_wisuda === null ? null : String(row.tahun_wisuda),
  );

  // Provinsi diurutkan naik (huruf) — sama seperti legacy
  // `alumniAsalProvinsi_list()` yang mengurutkan `ORDER BY AsalProvinsi`.
  const asalProvinsi = hitung((row) => row.asal_provinsi?.trim() || null).sort((a, b) =>
    a.nilai.localeCompare(b.nilai),
  );

  const totalBekerja = statusPekerjaan
    .filter((item) => item.nilai === 'Bekerja')
    .reduce((jumlah, item) => jumlah + item.total, 0);
  const totalBelum = statusPekerjaan
    .filter((item) => item.nilai === 'Belum Bekerja')
    .reduce((jumlah, item) => jumlah + item.total, 0);

  return {
    total,
    bekerja: totalBekerja,
    belumBekerja: totalBelum,
    statusPekerjaan,
    asalProvinsi,
    programBeasiswa,
    tahunWisuda: tahunWisuda.sort((a, b) => b.nilai.localeCompare(a.nilai)),
  };
}
