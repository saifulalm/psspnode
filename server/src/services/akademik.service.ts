import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildListQuery } from '../repositories/query';
import { buildRelationScopePredicate } from './scope.service';

/**
 * Layanan baca (read-only) Profil Universitas & Jurusan.
 *
 * Kedua tabel warisan legacy (`universitas`, `jurusan`) tidak punya kolom
 * wilayah, jadi row-scope provinsi/kabkota tidak berlaku di sini. Gating
 * akses tetap dilakukan lewat RBAC (`page: universitas|jurusan`, action
 * `list|view`) di lapisan route.
 *
 * Semua query menyaring `deleted_at: null` — legacy memakai soft delete.
 */

/** Parameter list Universitas. */
export interface UniversitasListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  negara?: string;
  status_universitas?: string;
}

/** Parameter list Jurusan. */
export interface JurusanListParams {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  universitas_id?: string;
}

/** Kolom teks yang boleh dicari pada Universitas (paritas legacy). */
const UNIVERSITAS_SEARCH_COLUMNS = [
  'nama_universitas',
  'status_universitas',
  'website_universitas',
  'negara',
  'negara_bagian',
  'alamat_pos_universitas',
  'nomor_telepon',
  'pic_internasional_nama',
  'pic_internasional_email',
] as const;

/** Kolom sorting yang diizinkan pada Universitas. */
const UNIVERSITAS_ORDER_COLUMNS = [
  'id',
  'nama_universitas',
  'status_universitas',
  'negara',
  'created_at',
  'updated_at',
] as const;

/** Kolom sorting yang diizinkan pada Jurusan. */
const JURUSAN_ORDER_COLUMNS = ['id', 'jurusan', 'created_at', 'updated_at'] as const;

/** Satu kampus menurut catatan mahasiswa aktif (tabel `beasiswa`). */
export interface MahasiswaKampus {
  universitas: string;
  total: number;
  jurusan: { nama: string; total: number }[];
}

/** Ringkasan akademik untuk halaman Profil Universitas. */
export interface AkademikRingkasan {
  totalUniversitas: number;
  totalJurusan: number;
  totalMahasiswaAktif: number;
  totalKampusMahasiswa: number;
  kampusTanpaKatalog: number;
  perNegara: { negara: string; total: number }[];
  perKampus: { universitas: string; total: number; jurusan: number; terdaftar: boolean }[];
}

/** Kunci pembanding nama kampus/jurusan: abaikan kapitalisasi & spasi ganda. */
function kunciNama(nilai: string | null | undefined): string {
  return (nilai ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Normalisasi nama untuk ditampilkan (spasi dirapatkan). */
function rapikanNama(nilai: string | null | undefined): string {
  return (nilai ?? '').trim().replace(/\s+/g, ' ');
}

/**
 * Agregasi mahasiswa aktif per kampus dan per (kampus, jurusan).
 *
 * Sumbernya tabel `beasiswa` — di sanalah tercatat universitas dan jurusan
 * yang sedang ditempuh siswa. Yang dihitung hanya baris `status_siswa =
 * 'Aktif'` dan belum di-soft-delete, dengan `COUNT(DISTINCT siswa_id)`
 * supaya satu mahasiswa tidak terhitung dua kali saat punya beberapa
 * catatan beasiswa.
 */
async function agregasiMahasiswaAktif() {
  const perKampusRows = await prisma.$queryRaw<
    { universitas: string | null; total: bigint | number }[]
  >`
    SELECT universitas, COUNT(DISTINCT siswa_id) AS total
    FROM beasiswa
    WHERE deleted_at IS NULL
      AND status_siswa = 'Aktif'
      AND universitas IS NOT NULL
      AND TRIM(universitas) <> ''
    GROUP BY universitas
  `;

  const perJurusanRows = await prisma.$queryRaw<
    { universitas: string | null; jurusan: string | null; total: bigint | number }[]
  >`
    SELECT universitas, jurusan, COUNT(DISTINCT siswa_id) AS total
    FROM beasiswa
    WHERE deleted_at IS NULL
      AND status_siswa = 'Aktif'
      AND universitas IS NOT NULL
      AND TRIM(universitas) <> ''
    GROUP BY universitas, jurusan
  `;

  const perKampus = new Map<string, MahasiswaKampus>();

  for (const row of perKampusRows) {
    const nama = rapikanNama(row.universitas);
    perKampus.set(kunciNama(nama), { universitas: nama, total: Number(row.total), jurusan: [] });
  }

  for (const row of perJurusanRows) {
    const kampus = perKampus.get(kunciNama(row.universitas));
    const namaJurusan = rapikanNama(row.jurusan);
    if (!kampus || !namaJurusan) continue;
    kampus.jurusan.push({ nama: namaJurusan, total: Number(row.total) });
  }

  for (const kampus of perKampus.values()) {
    kampus.jurusan.sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'));
  }

  return perKampus;
}

/** Jumlah mahasiswa aktif pada satu jurusan di satu kampus. */
function jumlahMahasiswaJurusan(
  mahasiswa: Map<string, MahasiswaKampus>,
  universitas: string,
  jurusan: string,
): number {
  const kampus = mahasiswa.get(kunciNama(universitas));
  if (!kampus) return 0;
  const target = kunciNama(jurusan);
  return kampus.jurusan.find((item) => kunciNama(item.nama) === target)?.total ?? 0;
}

/**
 * Daftar universitas dengan jurusan aktifnya.
 *
 * @param params Parameter list tervalidasi.
 */
export async function listUniversitas(params: UniversitasListParams) {
  const query = buildListQuery({
    search: params.search,
    page: params.page,
    limit: params.limit,
    orderby: params.orderby,
    ordertype: params.ordertype,
    searchableColumns: UNIVERSITAS_SEARCH_COLUMNS,
    allowedOrderColumns: UNIVERSITAS_ORDER_COLUMNS,
    defaultOrder: { nama_universitas: 'asc' },
    filters: {
      negara: params.negara,
      status_universitas: params.status_universitas,
    },
  });

  const where: Prisma.UniversitasWhereInput = {
    AND: [query.where as Prisma.UniversitasWhereInput, { deleted_at: null }],
  };

  const mahasiswa = await agregasiMahasiswaAktif();
  const [rows, total] = await prisma.$transaction([
    prisma.universitas.findMany({
      where,
      orderBy: query.orderBy as Prisma.UniversitasOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
      include: {
        jurusanUniversitas: {
          where: { deleted_at: null },
          select: { id: true, jurusan: true },
          orderBy: { jurusan: 'asc' },
        },
      },
    }),
    prisma.universitas.count({ where }),
  ]);

  return {
    data: rows.map((row) => ({
      id: row.id,
      nama_universitas: row.nama_universitas,
      status_universitas: row.status_universitas,
      website_universitas: row.website_universitas,
      negara: row.negara,
      negara_bagian: row.negara_bagian,
      alamat_pos_universitas: row.alamat_pos_universitas,
      nomor_telepon: row.nomor_telepon,
      pic_internasional_nama: row.pic_internasional_nama,
      jumlahJurusan: row.jurusanUniversitas.length,
      mahasiswaAktif: mahasiswa.get(kunciNama(row.nama_universitas))?.total ?? 0,
      jurusan: row.jurusanUniversitas.map((item) => ({
        id: item.id,
        jurusan: item.jurusan,
        mahasiswaAktif: jumlahMahasiswaJurusan(mahasiswa, row.nama_universitas, item.jurusan),
      })),
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Detail satu universitas beserta seluruh jurusannya.
 *
 * @param id ID universitas (BigInt tervalidasi).
 */
export async function getUniversitasDetail(id: bigint) {
  const row = await prisma.universitas.findFirst({
    where: { id, deleted_at: null },
    include: {
      jurusanUniversitas: {
        where: { deleted_at: null },
        select: { id: true, jurusan: true, panduan_kurikulum: true },
        orderBy: { jurusan: 'asc' },
      },
    },
  });

  if (!row) return null;

  const mahasiswa = await agregasiMahasiswaAktif();
  const kampus = mahasiswa.get(kunciNama(row.nama_universitas));

  return {
    id: row.id,
    nama_universitas: row.nama_universitas,
    status_universitas: row.status_universitas,
    website_universitas: row.website_universitas,
    negara: row.negara,
    negara_bagian: row.negara_bagian,
    alamat_pos_universitas: row.alamat_pos_universitas,
    nomor_telepon: row.nomor_telepon,
    pic_internasional_nama: row.pic_internasional_nama,
    pic_internasional_jabatan: row.pic_internasional_jabatan,
    pic_internasional_email: row.pic_internasional_email,
    jumlahJurusan: row.jurusanUniversitas.length,
    mahasiswaAktif: kampus?.total ?? 0,
    jurusan: row.jurusanUniversitas.map((item) => ({
      ...item,
      mahasiswaAktif: jumlahMahasiswaJurusan(mahasiswa, row.nama_universitas, item.jurusan),
    })),
  };
}

/**
 * Daftar jurusan yang bergabung dengan nama universitasnya.
 *
 * @param params Parameter list tervalidasi.
 */
export async function listJurusan(params: JurusanListParams) {
  const query = buildListQuery({
    search: params.search,
    page: params.page,
    limit: params.limit,
    orderby: params.orderby,
    ordertype: params.ordertype,
    searchableColumns: ['jurusan'],
    relationSearchColumns: { universitas: ['nama_universitas', 'negara'] },
    allowedOrderColumns: JURUSAN_ORDER_COLUMNS,
    defaultOrder: { jurusan: 'asc' },
  });

  const filters: Prisma.JurusanWhereInput[] = [
    query.where as Prisma.JurusanWhereInput,
    { deleted_at: null },
    { universitas: { deleted_at: null } },
  ];

  // `universitas_id` berupa kolom BigInt — `equals` dengan string/number
  // ditolak Prisma, jadi nilainya dikonversi eksplisit setelah lolos
  // validasi regex angka di skema query.
  if (params.universitas_id) {
    filters.push({ universitas_id: BigInt(params.universitas_id) });
  }

  const where: Prisma.JurusanWhereInput = { AND: filters };

  const mahasiswa = await agregasiMahasiswaAktif();
  const [rows, total] = await prisma.$transaction([
    prisma.jurusan.findMany({
      where,
      orderBy: query.orderBy as Prisma.JurusanOrderByWithRelationInput,
      skip: query.skip,
      take: query.take,
      include: {
        universitas: {
          select: {
            id: true,
            nama_universitas: true,
            negara: true,
            status_universitas: true,
          },
        },
      },
    }),
    prisma.jurusan.count({ where }),
  ]);

  return {
    data: rows.map((row) => ({
      id: row.id,
      jurusan: row.jurusan,
      panduan_kurikulum: row.panduan_kurikulum,
      universitas_id: row.universitas_id,
      universitas: row.universitas.nama_universitas,
      negara: row.universitas.negara,
      status_universitas: row.universitas.status_universitas,
      mahasiswaAktif: jumlahMahasiswaJurusan(
        mahasiswa,
        row.universitas.nama_universitas,
        row.jurusan,
      ),
    })),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/** Ringkasan jumlah universitas, jurusan, sebaran negara, dan mahasiswa aktif. */
export async function getAkademikRingkasan(): Promise<AkademikRingkasan> {
  const mahasiswa = await agregasiMahasiswaAktif();
  const [totalUniversitas, totalJurusan, katalog] = await prisma.$transaction([
    prisma.universitas.count({ where: { deleted_at: null } }),
    prisma.jurusan.count({ where: { deleted_at: null, universitas: { deleted_at: null } } }),
    prisma.universitas.findMany({
      where: { deleted_at: null },
      select: { nama_universitas: true },
    }),
  ]);

  const perNegara = await prisma.universitas.groupBy({
    by: ['negara'],
    where: { deleted_at: null, negara: { not: null } },
    orderBy: { negara: 'asc' },
    _count: { negara: true },
  });

  const namaKatalog = new Set(katalog.map((item) => kunciNama(item.nama_universitas)));
  const kampus = [...mahasiswa.values()].sort((a, b) => b.total - a.total);

  return {
    totalUniversitas,
    totalJurusan,
    totalMahasiswaAktif: kampus.reduce((jumlah, item) => jumlah + item.total, 0),
    totalKampusMahasiswa: kampus.length,
    kampusTanpaKatalog: kampus.filter((item) => !namaKatalog.has(kunciNama(item.universitas)))
      .length,
    perNegara: perNegara
      .map((item) => ({ negara: item.negara ?? 'Tidak diketahui', total: item._count.negara }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8),
    perKampus: kampus.slice(0, 8).map((item) => ({
      universitas: item.universitas,
      total: item.total,
      jurusan: item.jurusan.length,
      terdaftar: namaKatalog.has(kunciNama(item.universitas)),
    })),
  };
}

/** Satu kampus di dalam panel sebaran sebuah provinsi. */
export interface SebaranKampus {
  universitas: string;
  total: number;
  jurusan: { nama: string; total: number }[];
  terdaftar: boolean;
}

/** Sebaran mahasiswa aktif pada satu provinsi. */
export interface SebaranProvinsi {
  provinsi: string;
  total: number;
  totalKampus: number;
  totalJurusan: number;
  kampusTanpaKatalog: number;
  kampus: SebaranKampus[];
}

/** Hasil halaman Sebaran Siswa per Provinsi. */
export interface SebaranHasil {
  perProvinsi: SebaranProvinsi[];
  ringkas: {
    totalMahasiswaAktif: number;
    totalProvinsi: number;
    totalKampus: number;
    totalJurusan: number;
    totalKampusTanpaKatalog: number;
    provinsiTanpaKatalog: number;
  };
}

/** Label provinsi untuk baris yang kolom `siswa.provinsi` kosong. */
const PROVINSI_KOSONG = 'Belum diisi';

interface AkumulasiJurusan {
  nama: string;
  siswa: Set<string>;
}

interface AkumulasiKampus {
  nama: string;
  siswa: Set<string>;
  jurusan: Map<string, AkumulasiJurusan>;
}

interface AkumulasiProvinsi {
  nama: string;
  siswa: Set<string>;
  kampus: Map<string, AkumulasiKampus>;
}

/**
 * Sebaran mahasiswa aktif per provinsi beserta kampus & jurusan tujuannya.
 *
 * Sumbernya sama dengan `getAkademikRingkasan` (tabel `beasiswa`), tetapi
 * dikelompokkan menurut `siswa.provinsi`. Predikat row-scope dipakai supaya
 * user provinsi/kabkota hanya melihat wilayahnya sendiri — fail-closed bila
 * wilayah user kosong.
 *
 * Mahasiswa dihitung sekali per provinsi/kampus/jurusan lewat
 * `COUNT(DISTINCT siswa_id)` versi JavaScript (`Set`), jadi satu siswa dengan
 * dua catatan beasiswa tidak menggandakan angka.
 *
 * @param user User sesi yang sedang login (untuk row-scope).
 */
export async function getSebaranProvinsi(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<SebaranHasil> {
  const scope = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);
  const [rows, katalog] = await Promise.all([
    prisma.beasiswa.findMany({
      where: { AND: [{ deleted_at: null, status_siswa: 'Aktif' }, scope] },
      select: {
        siswa_id: true,
        universitas: true,
        jurusan: true,
        siswa: { select: { provinsi: true } },
      },
    }),
    prisma.universitas.findMany({
      where: { deleted_at: null },
      select: { nama_universitas: true },
    }),
  ]);

  const namaKatalog = new Set(katalog.map((item) => kunciNama(item.nama_universitas)));
  const provinsiMap = new Map<string, AkumulasiProvinsi>();
  const semuaSiswa = new Set<string>();
  const semuaKampus = new Set<string>();
  const semuaJurusan = new Set<string>();

  for (const row of rows) {
    const siswaId = String(row.siswa_id);
    semuaSiswa.add(siswaId);

    const namaProvinsi = rapikanNama(row.siswa?.provinsi) || PROVINSI_KOSONG;
    const provinsiKey = kunciNama(namaProvinsi);
    let provinsi = provinsiMap.get(provinsiKey);
    if (!provinsi) {
      provinsi = { nama: namaProvinsi, siswa: new Set(), kampus: new Map() };
      provinsiMap.set(provinsiKey, provinsi);
    }
    provinsi.siswa.add(siswaId);

    const namaKampus = rapikanNama(row.universitas);
    if (!namaKampus) continue;

    const kampusKey = kunciNama(namaKampus);
    semuaKampus.add(kampusKey);

    let kampus = provinsi.kampus.get(kampusKey);
    if (!kampus) {
      kampus = { nama: namaKampus, siswa: new Set(), jurusan: new Map() };
      provinsi.kampus.set(kampusKey, kampus);
    }
    kampus.siswa.add(siswaId);

    const namaJurusan = rapikanNama(row.jurusan);
    if (!namaJurusan) continue;

    const jurusanKey = kunciNama(namaJurusan);
    semuaJurusan.add(`${kampusKey}::${jurusanKey}`);

    let jurusan = kampus.jurusan.get(jurusanKey);
    if (!jurusan) {
      jurusan = { nama: namaJurusan, siswa: new Set() };
      kampus.jurusan.set(jurusanKey, jurusan);
    }
    jurusan.siswa.add(siswaId);
  }

  const perProvinsi: SebaranProvinsi[] = [...provinsiMap.values()]
    .map((provinsi) => {
      const kampus: SebaranKampus[] = [...provinsi.kampus.values()]
        .map((item) => ({
          universitas: item.nama,
          total: item.siswa.size,
          jurusan: [...item.jurusan.values()]
            .map((jurusan) => ({ nama: jurusan.nama, total: jurusan.siswa.size }))
            .sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id')),
          terdaftar: namaKatalog.has(kunciNama(item.nama)),
        }))
        .sort((a, b) => b.total - a.total || a.universitas.localeCompare(b.universitas, 'id'));

      return {
        provinsi: provinsi.nama,
        total: provinsi.siswa.size,
        totalKampus: kampus.length,
        totalJurusan: kampus.reduce((jumlah, item) => jumlah + item.jurusan.length, 0),
        kampusTanpaKatalog: kampus.filter((item) => !item.terdaftar).length,
        kampus,
      };
    })
    .sort((a, b) => b.total - a.total || a.provinsi.localeCompare(b.provinsi, 'id'));

  return {
    perProvinsi,
    ringkas: {
      totalMahasiswaAktif: semuaSiswa.size,
      totalProvinsi: perProvinsi.length,
      totalKampus: semuaKampus.size,
      totalJurusan: semuaJurusan.size,
      totalKampusTanpaKatalog: perProvinsi.reduce(
        (jumlah, item) => jumlah + item.kampusTanpaKatalog,
        0,
      ),
      provinsiTanpaKatalog: perProvinsi.filter((item) => item.kampusTanpaKatalog > 0).length,
    },
  };
}

/** Parameter pencocokan nama kampus/jurusan dari form katalog. */
export interface CocokAkademikParams {
  nama?: string;
  universitas_id?: string;
  jurusan?: string;
  kecualikan_universitas_id?: string;
  kecualikan_jurusan_id?: string;
}

/** Hasil pencocokan: kampus + (opsional) jurusan di kampus itu. */
export interface CocokAkademikHasil {
  kampus: {
    dicari: string;
    ditemukan: boolean;
    jumlahMahasiswa: number;
    jurusan: { nama: string; total: number }[];
    mirip: { universitas: string; total: number }[];
    katalog: {
      id: number;
      nama_universitas: string;
      negara: string | null;
      jumlahJurusan: number;
    }[];
  };
  jurusan: {
    dicari: string;
    kampus: string;
    ditemukan: boolean;
    jumlahMahasiswa: number;
    mirip: { nama: string; total: number }[];
    katalog: { id: number; jurusan: string }[];
  } | null;
}

/** Dua nama dianggap mirip bila salah satu memuat yang lain. */
function miripKunci(a: string, b: string): boolean {
  if (!a || !b || a === b) return false;
  return a.includes(b) || b.includes(a);
}

/**
 * Cocokkan nama kampus/jurusan yang akan disimpan dengan data mahasiswa aktif
 * dan dengan katalog yang sudah ada.
 *
 * Dipakai form Tambah/Edit universitas & jurusan supaya staf bisa melihat
 * dampak penamaan sebelum menyimpan: berapa mahasiswa aktif yang akan
 * terhubung, ejaan lain yang sudah tercatat, dan kampus/jurusan katalog yang
 * mirip (pencegah duplikat karena typo).
 */
export async function cocokAkademik(params: CocokAkademikParams): Promise<CocokAkademikHasil> {
  const mahasiswa = await agregasiMahasiswaAktif();
  const dicari = rapikanNama(params.nama);
  const kunci = kunciNama(dicari);
  const kampus = kunci ? mahasiswa.get(kunci) : undefined;

  const mirip = kunci
    ? [...mahasiswa.values()]
        .filter((item) => miripKunci(kunciNama(item.universitas), kunci))
        .sort((a, b) => b.total - a.total || a.universitas.localeCompare(b.universitas, 'id'))
        .slice(0, 5)
        .map((item) => ({ universitas: item.universitas, total: item.total }))
    : [];

  const katalogRows = await prisma.universitas.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      nama_universitas: true,
      negara: true,
      jurusanUniversitas: { where: { deleted_at: null }, select: { id: true } },
    },
    orderBy: { nama_universitas: 'asc' },
    take: 1000,
  });

  const katalog = kunci
    ? katalogRows
        .filter((row) => {
          if (String(row.id) === params.kecualikan_universitas_id) return false;
          const kunciBaris = kunciNama(row.nama_universitas);
          return kunciBaris === kunci || miripKunci(kunciBaris, kunci);
        })
        .slice(0, 5)
        .map((row) => ({
          id: Number(row.id),
          nama_universitas: row.nama_universitas,
          negara: row.negara,
          jumlahJurusan: row.jurusanUniversitas.length,
        }))
    : [];

  const dicariJurusan = rapikanNama(params.jurusan);
  let bagianJurusan: CocokAkademikHasil['jurusan'] = null;

  if (dicariJurusan) {
    const terpilih = params.universitas_id
      ? katalogRows.find((row) => String(row.id) === String(params.universitas_id))
      : undefined;
    const namaKampus = terpilih?.nama_universitas ?? dicari;
    const kampusJurusan = namaKampus ? mahasiswa.get(kunciNama(namaKampus)) : undefined;
    const kunciJurusan = kunciNama(dicariJurusan);
    const jumlah =
      kampusJurusan?.jurusan.find((item) => kunciNama(item.nama) === kunciJurusan)?.total ?? 0;

    const katalogJurusanRows = params.universitas_id
      ? await prisma.jurusan.findMany({
          where: { universitas_id: BigInt(params.universitas_id), deleted_at: null },
          select: { id: true, jurusan: true },
          orderBy: { jurusan: 'asc' },
        })
      : [];

    bagianJurusan = {
      dicari: dicariJurusan,
      kampus: kampusJurusan?.universitas ?? namaKampus,
      ditemukan: jumlah > 0,
      jumlahMahasiswa: jumlah,
      mirip: (kampusJurusan?.jurusan ?? [])
        .filter((item) => miripKunci(kunciNama(item.nama), kunciJurusan))
        .slice(0, 5),
      katalog: katalogJurusanRows
        .filter(
          (row) =>
            String(row.id) !== params.kecualikan_jurusan_id &&
            miripKunci(kunciNama(row.jurusan), kunciJurusan),
        )
        .slice(0, 5)
        .map((row) => ({ id: Number(row.id), jurusan: row.jurusan })),
    };
  }

  return {
    kampus: {
      dicari,
      ditemukan: (kampus?.total ?? 0) > 0,
      jumlahMahasiswa: kampus?.total ?? 0,
      jurusan: (kampus?.jurusan ?? []).slice(0, 8),
      mirip,
      katalog,
    },
    jurusan: bagianJurusan,
  };
}
