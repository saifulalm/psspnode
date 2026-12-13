import type { Prisma } from '@prisma/client';
import {
  type CurrentUser,
  normalisasiProvinsi,
  namaKabkotaTampil,
  varianKabkota,
  varianProvinsi,
} from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { applyRowScope, buildRelationScopePredicate } from './scope.service';

/**
 * Service "lembar provinsi" — satu payload berisi seluruh angka satu provinsi.
 *
 * Dipakai halaman `/analysis` (R21): halaman ini berubah dari dashboard
 * agregat global menjadi lembar analisis per provinsi. Semua angka dihitung
 * DALAM row-scope user yang sedang login — filter provinsi hanya mempersempit,
 * tak pernah memperluas akses.
 *
 * Prinsip yang dijaga di sini:
 * - Sumber wilayah = RELASI `siswa` (bukan kolom snapshot `beasiswa.provinsi`
 *   yang bisa basi).
 * - Label wilayah dinormalisasi (`normalisasiProvinsi`, `namaKabkotaTampil`)
 *   supaya satu wilayah tak terpecah jadi dua ejaan pada agregat.
 * - Provinsi di luar wilayah user → `dalamScope: false` + angka nol
 *   (fail-closed), BUKAN error dan BUKAN data orang lain.
 */

/** Filter tambahan untuk lembar provinsi. */
export interface AnalisisProvinsiParams {
  /**
   * Mode lembar.
   *
   * `semua` = ringkasan lintas provinsi (D7): seluruh wilayah yang terlihat
   * user, dengan perbandingan antar provinsi. `provinsi` = satu provinsi.
   */
  mode?: ModeLembar;
  /** Nama provinsi yang dipilih (boleh polos atau berprefiks "Provinsi "). */
  provinsi?: string;
  /** Filter status siswa. */
  statusSiswa?: string;
  /** Filter status beasiswa. */
  statusBeasiswa?: string;
  /** Filter jenjang pendidikan. */
  jenjang?: string;
  /** Filter negara studi. */
  negara?: string;
  /** Filter kabupaten/kota (label kanonik dari UI, mis. "Kabupaten Kepulauan Yapen"). */
  kabkota?: string;
  /** Filter kampus (nama universitas). */
  kampus?: string;
  /** Filter jurusan. */
  jurusan?: string;
  /** Filter gender ("Pria"/"Wanita") — dibaca dari relasi `siswa`. */
  gender?: string;
  /** Filter program beasiswa. */
  program?: string;
}

/** Satu baris sebaran (label + jumlah). */
export interface SebaranProvin {
  label: string;
  total: number;
  /** Porsi terhadap total baris pada dimensi tersebut (persen, 1 desimal). */
  porsi: number;
}

/** Angka kunci satu provinsi. */
export interface KpiProvinsi {
  /** Jumlah peserta unik (siswa) pada provinsi terpilih. */
  peserta: number;
  /** Jumlah baris beasiswa pada provinsi terpilih. */
  barisBeasiswa: number;
  /** Jumlah kampus unik. */
  kampus: number;
  /** Jumlah jurusan unik. */
  jurusan: number;
  /** Rata-rata IPK baris yang punya IPK (null bila tak ada). */
  ipk: number | null;
  /** Total biaya pendidikan tercatat. */
  biaya: number;
  /** Total realisasi biaya pendidikan. */
  realisasi: number;
  /** Total tunggakan tercatat. */
  tunggakan: number;
}

/** Kelengkapan data satu dimensi (persen baris yang terisi). */
export interface KelengkapanDimensi {
  /** Jumlah baris yang punya nilai. */
  terisi: number;
  /** Jumlah seluruh baris. */
  total: number;
  /** Persen baris terisi (1 desimal). */
  persen: number;
}

/** Ringkasan kelengkapan data provinsi. */
export interface KelengkapanProvinsi {
  kelulusanTepatWaktu: KelengkapanDimensi;
  ipk: KelengkapanDimensi;
  tahunMulai: KelengkapanDimensi;
  gender: KelengkapanDimensi;
  kabkota: KelengkapanDimensi;
}

/**
 * Mode lembar.
 *
 * - `semua` = ringkasan lintas provinsi (D7) — seluruh wilayah yang terlihat
 *   user dalam satu gambaran, bukan satu provinsi saja.
 * - `provinsi` = satu provinsi terpilih.
 */
export type ModeLembar = 'semua' | 'provinsi';

/** Perbandingan satu provinsi pada mode `semua`. */
export interface PerProvinsi {
  /** Nama kanonik provinsi. */
  provinsi: string;
  /** Jumlah peserta unik di provinsi itu. */
  peserta: number;
  /** Jumlah baris beasiswa di provinsi itu. */
  barisBeasiswa: number;
  /** Porsi baris terhadap total lintas provinsi (persen, 1 desimal). */
  porsi: number;
}

/** Payload penuh satu lembar provinsi. */
export interface LembarProvinsi {
  /** Nama kanonik provinsi terpilih (tanpa prefiks). */
  provinsi: string;
  /** False bila provinsi di luar wilayah user (angka semua nol). */
  dalamScope: boolean;
  /** Mode lembar: `semua` (lintas provinsi) atau `provinsi`. */
  mode: ModeLembar;
  /** Daftar seluruh provinsi yang terlihat user (untuk strip navigasi). */
  daftarProvinsi: { provinsi: string; total: number }[];
  /**
   * Perbandingan lintas provinsi (mode `semua`).
   *
   * Kosong pada mode `provinsi` — isinya sudah ada di `daftarProvinsi`.
   */
  perProvinsi: PerProvinsi[];
  kpi: KpiProvinsi;
  perKabkota: SebaranProvin[];
  perKampus: SebaranProvin[];
  perJurusan: SebaranProvin[];
  perGender: SebaranProvin[];
  perStatusSiswa: SebaranProvin[];
  perStatusBeasiswa: SebaranProvin[];
  perNegara: SebaranProvin[];
  perJenjang: SebaranProvinsiJenjang[];
  perProgram: SebaranProvin[];
  /** Tren bulanan (12 bulan terakhir). */
  trenBulanan: { bulan: string; total: number }[];
  /** Analisis kelanjutan studi antar jenjang. */
  kelanjutan: {
    totalMahasiswa: number;
    totalLanjut: number;
    persenLanjut: number;
    transisi: { dari: string; ke: string; total: number }[];
    perJenjang: { jenjang: string; total: number; lanjut: number }[];
  };
  kelengkapan: KelengkapanProvinsi;
}

/** Sebaran per jenjang (label jenjang + jumlah). */
export interface SebaranProvinsiJenjang {
  jenjang: string;
  total: number;
  porsi: number;
}

/** Label untuk nilai kosong. */
const KOSONG = '(Tidak Diisi)';

/** Nilai numerik Prisma (Decimal/bigint) → number; null → 0. */
function keNumber(nilai: unknown): number {
  if (nilai === null || nilai === undefined) return 0;
  const angka = typeof nilai === 'number' ? nilai : Number(nilai);
  return Number.isFinite(angka) ? angka : 0;
}

/** Hitung jumlah baris dari `_count` hasil groupBy Prisma. */
function jumlahBaris(count: unknown): number {
  if (count && typeof count === 'object' && '_all' in count) {
    return keNumber((count as { _all?: number })._all);
  }
  return 0;
}

/**
 * Susun sebaran berlabel + porsi.
 *
 * Label kosong (`null`/'') diubah menjadi "(Tidak Diisi)" supaya baris
 * tanpa nilai tetap terlihat — bukan hilang diam-diam.
 *
 * @param baris Pasangan label → jumlah.
 * @param maks Jumlah maksimum label yang ditampilkan.
 */
export function susunSebaran(
  baris: { label: string; total: number }[],
  maks = 12,
): SebaranProvin[] {
  // GABUNGKAN dulu per label, baru potong. Tanpa penggabungan, label yang
  // sama muncul berkali-kali (mis. 12 baris "(Tidak Diisi)" masing-masing
  // total 1) dan daftar jadi tidak berguna.
  const peta = new Map<string, number>();
  for (const item of baris) {
    peta.set(item.label, (peta.get(item.label) ?? 0) + item.total);
  }

  const gabungan = [...peta.entries()]
    .map(([label, total]) => ({ label, total }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));

  const total = gabungan.reduce((n, b) => n + b.total, 0);

  return gabungan.slice(0, maks).map((b) => ({
    label: b.label,
    total: b.total,
    porsi: total > 0 ? Math.round((b.total / total) * 1000) / 10 : 0,
  }));
}

/**
 * Gabungkan label wilayah yang sama dengan beberapa ejaan mentah.
 *
 * Contoh: "Kabupaten Kep Yapen" (16 baris) + "Kabupaten Kepulauan Yapen"
 * (40 baris) → satu label "Kabupaten Kepulauan Yapen" berisi 56 baris.
 *
 * @param nilai Nilai mentah per baris.
 */
function gabungKabkota(nilai: (string | null)[]): { label: string; total: number }[] {
  const peta = new Map<string, number>();
  for (const mentah of nilai) {
    const label = namaKabkotaTampil(mentah) || KOSONG;
    peta.set(label, (peta.get(label) ?? 0) + 1);
  }
  return [...peta.entries()].map(([label, total]) => ({ label, total }));
}

/** Filter `beasiswa` yang dipakai lembar provinsi. */
function filterBeasiswa(
  params: AnalisisProvinsiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  varianProvinsi: string[],
): Prisma.BeasiswaWhereInput {
  return {
    AND: [
      { deleted_at: null },
      buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user),
      ...(varianProvinsi.length > 0
        ? [
            {
              siswa: {
                OR: varianProvinsi.map((v) => ({
                  provinsi: { equals: v, mode: 'insensitive' as const },
                })),
              },
            },
          ]
        : []),
      ...(params.statusSiswa ? [{ status_siswa: { equals: params.statusSiswa } }] : []),
      ...(params.statusBeasiswa
        ? [{ status_beasiswa: { equals: params.statusBeasiswa } }]
        : []),
      ...(params.jenjang
        ? [{ jenjang_pendidikan: { equals: params.jenjang, mode: 'insensitive' } }]
        : []),
      ...(params.negara ? [{ negara: { equals: params.negara, mode: 'insensitive' } }] : []),
      ...(params.kabkota ? [{ siswa: predikatKabkotaDetail(params.kabkota) }] : []),
      ...(params.kampus
        ? [{ universitas: { equals: params.kampus, mode: 'insensitive' } }]
        : []),
      ...(params.jurusan ? [{ jurusan: { equals: params.jurusan, mode: 'insensitive' } }] : []),
      ...(params.gender
        ? [{ siswa: { jkelamin: { equals: params.gender as never } } }]
        : []),
      ...(params.program
        ? [{ program_beasiswa: { equals: params.program, mode: 'insensitive' } }]
        : []),
    ],
  } as Prisma.BeasiswaWhereInput;
}

/** Filter `siswa` yang dipakai lembar provinsi. */
function filterSiswa(
  params: AnalisisProvinsiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  varianProvinsi: string[],
): Prisma.SiswaWhereInput {
  return {
    AND: [
      applyRowScope({ deleted_at: null }, user),
      ...(varianProvinsi.length > 0
        ? [
            {
              OR: varianProvinsi.map((v) => ({
                provinsi: { equals: v, mode: 'insensitive' as const },
              })),
            },
          ]
        : []),
      // Filter yang bersumber dari relasi `siswa` ikut berlaku pada hitungan
      // peserta — supaya KPI "peserta" konsisten dengan panel sebaran.
      ...(params.kabkota ? [predikatKabkotaDetail(params.kabkota)] : []),
      ...(params.gender
        ? [{ jkelamin: { equals: params.gender as never } }]
        : []),
      ...(params.negara
        ? [
            {
              beasiswaSiswa: {
                some: {
                  deleted_at: null,
                  negara: { equals: params.negara, mode: 'insensitive' as const },
                },
              },
            },
          ]
        : []),
    ],
  } as Prisma.SiswaWhereInput;
}

/** Payload kosong — dipakai saat provinsi di luar scope (fail-closed). */
function lembarKosong(
  provinsi: string,
  daftarProvinsi: { provinsi: string; total: number }[],
  mode: ModeLembar = 'provinsi',
): LembarProvinsi {
  const kpiKosong: KpiProvinsi = {
    peserta: 0,
    barisBeasiswa: 0,
    kampus: 0,
    jurusan: 0,
    ipk: null,
    biaya: 0,
    realisasi: 0,
    tunggakan: 0,
  };
  const dimensiKosong: KelengkapanDimensi = { terisi: 0, total: 0, persen: 0 };
  return {
    provinsi,
    dalamScope: false,
    mode,
    daftarProvinsi,
    perProvinsi: [],
    kpi: kpiKosong,
    perKabkota: [],
    perKampus: [],
    perJurusan: [],
    perGender: [],
    perStatusSiswa: [],
    perStatusBeasiswa: [],
    perNegara: [],
    perJenjang: [],
    perProgram: [],
    trenBulanan: [],
    kelanjutan: {
      totalMahasiswa: 0,
      totalLanjut: 0,
      persenLanjut: 0,
      transisi: [],
      perJenjang: [],
    },
    kelengkapan: {
      kelulusanTepatWaktu: dimensiKosong,
      ipk: dimensiKosong,
      tahunMulai: dimensiKosong,
      gender: dimensiKosong,
      kabkota: dimensiKosong,
    },
  };
}

/**
 * Susun lembar analisis satu provinsi.
 *
 * @param params Filter dari UI (provinsi + status/jenjang/negara).
 * @param user User yang sedang login (dasar row-scope).
 */
export async function getLembarProvinsi(
  params: AnalisisProvinsiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<LembarProvinsi> {
  const kanonik = normalisasiProvinsi(params.provinsi);
  const mode: ModeLembar = params.mode === 'semua' ? 'semua' : 'provinsi';

  // Daftar provinsi yang terlihat user (strip navigasi di UI).
  const barisProvinsi = await prisma.beasiswa.findMany({
    where: {
      AND: [
        { deleted_at: null },
        buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user),
      ],
    },
    select: { siswa: { select: { provinsi: true } } },
  });

  const petaProvinsi = new Map<string, number>();
  for (const baris of barisProvinsi) {
    const label = normalisasiProvinsi(baris.siswa.provinsi) || KOSONG;
    petaProvinsi.set(label, (petaProvinsi.get(label) ?? 0) + 1);
  }
  const daftarProvinsi = [...petaProvinsi.entries()]
    .map(([provinsi, total]) => ({ provinsi, total }))
    .sort((a, b) => b.total - a.total || a.provinsi.localeCompare(b.provinsi));

  // Mode `semua` (D7): seluruh wilayah yang terlihat user, tanpa filter
  // provinsi. Angka & sebaran dihitung pada SELURUH scope — bukan agregat
  // per-provinsi yang digabung (itu tetap dalam row-scope yang sama).
  if (mode === 'semua') {
    if (daftarProvinsi.length === 0) return lembarKosong('', daftarProvinsi, 'semua');
    return hitungLembar(params, user, [], daftarProvinsi, 'semua');
  }

  // Tanpa provinsi terpilih → pakai provinsi paling besar (agar halaman tak
  // pernah kosong tanpa sebab).
  const terpilih = kanonik || daftarProvinsi[0]?.provinsi || '';
  if (!terpilih) return lembarKosong(terpilih, daftarProvinsi);

  // Semua ejaan mentah yang mungkin dipakai data untuk wilayah terpilih
  // ("Papua" dan "Provinsi Papua").
  const varianTerpilih = varianProvinsi(terpilih);

  // Provinsi di luar wilayah user → fail-closed: angka nol, bukan error.
  const terlihat = daftarProvinsi.some((item) => item.provinsi === terpilih);
  if (!terlihat) return lembarKosong(terpilih, daftarProvinsi);

  return hitungLembar(params, user, varianTerpilih, daftarProvinsi, 'provinsi', terpilih);
}

/**
 * Hitung perbandingan lintas provinsi (mode `semua`, D7).
 *
 * Satu query per provinsi dalam daftar — tiap query memakai row-scope yang
 * sama, jadi angkanya tak pernah lebih luas daripada wilayah user.
 * Porsi dihitung terhadap total baris seluruh provinsi yang terlihat.
 *
 * @param params Filter aktif (status/jenjang/negara/dimensi).
 * @param user User yang sedang login.
 * @param daftarProvinsi Daftar provinsi yang terlihat user.
 */
async function hitungPerProvinsi(
  params: AnalisisProvinsiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  daftarProvinsi: { provinsi: string; total: number }[],
): Promise<PerProvinsi[]> {
  const hasil: PerProvinsi[] = [];

  for (const item of daftarProvinsi) {
    const varian = varianProvinsi(item.provinsi);
    if (varian.length === 0) continue;

    const whereBeasiswa = filterBeasiswa(params, user, varian);
    const whereSiswa = filterSiswa(params, user, varian);

    const [peserta, barisBeasiswa] = await Promise.all([
      prisma.siswa.count({ where: whereSiswa }),
      prisma.beasiswa.count({ where: whereBeasiswa }),
    ]);

    hasil.push({
      provinsi: item.provinsi,
      peserta,
      barisBeasiswa,
      porsi: 0,
    });
  }

  const total = hasil.reduce((n, item) => n + item.barisBeasiswa, 0);
  return hasil
    .map((item) => ({
      ...item,
      porsi: total > 0 ? Math.round((item.barisBeasiswa / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.barisBeasiswa - a.barisBeasiswa || a.provinsi.localeCompare(b.provinsi));
}

/**
 * Hitung seluruh angka lembar — satu provinsi ATAU seluruh wilayah (mode
 * `semua`).
 *
 * Fungsi ini dipisah dari `getLembarProvinsi` supaya kedua mode memakai
 * SATU jalur perhitungan: selisihnya cuma cakupan filter provinsi. Tanpa
 * pemisahan, mode `semua` gampang menghitung ulang angkanya sendiri dan
 * menyimpang dari angka panel.
 *
 * @param varianProvinsi Semua ejaan mentah wilayah terpilih (kosong pada mode `semua`).
 * @param daftarProvinsi Daftar provinsi yang terlihat user.
 * @param mode Mode lembar.
 * @param terpilih Nama kanonik provinsi terpilih (mode `provinsi`).
 */
async function hitungLembar(
  params: AnalisisProvinsiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  varianProvinsi: string[],
  daftarProvinsi: { provinsi: string; total: number }[],
  mode: ModeLembar,
  terpilih = '',
): Promise<LembarProvinsi> {
  const whereBeasiswa = filterBeasiswa(params, user, varianProvinsi);
  const whereSiswa = filterSiswa(params, user, varianProvinsi);

  const [
    totalSiswa,
    totalBeasiswa,
    agregat,
    barisKabkota,
    barisKampus,
    barisJurusan,
    barisGender,
    barisStatusSiswa,
    barisStatusBeasiswa,
    barisNegara,
    barisJenjang,
    barisProgram,
    barisTren,
    barisKelanjutan,
    barisKelengkapan,
  ] = await prisma.$transaction([
    prisma.siswa.count({ where: whereSiswa }),
    prisma.beasiswa.count({ where: whereBeasiswa }),
    prisma.beasiswa.aggregate({
      where: whereBeasiswa,
      _avg: { ipk: true },
      _sum: {
        biaya_pendidikan: true,
        realisasi_biayapendidikan: true,
        tunggakan: true,
      },
    }),
    prisma.beasiswa.findMany({
      where: whereBeasiswa,
      select: { siswa: { select: { kabkota: true } } },
    }),
    prisma.beasiswa.findMany({ where: whereBeasiswa, select: { universitas: true } }),
    prisma.beasiswa.findMany({ where: whereBeasiswa, select: { jurusan: true } }),
    // Gender diambil dari relasi `siswa` (kolom `siswa.jkelamin`) — kolom
    // `beasiswa.jenis_kelamin` kosong pada 1.314 dari 1.702 baris impor.
    prisma.beasiswa.findMany({
      where: whereBeasiswa,
      select: { siswa: { select: { jkelamin: true } } },
    }),
    prisma.beasiswa.groupBy({
      by: ['status_siswa'],
      where: whereBeasiswa,
      _count: { _all: true },
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: ['status_beasiswa'],
      where: whereBeasiswa,
      _count: { _all: true },
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: ['negara'],
      where: whereBeasiswa,
      _count: { _all: true },
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: ['jenjang_pendidikan'],
      where: whereBeasiswa,
      _count: { _all: true },
      orderBy: undefined,
    }),
    prisma.beasiswa.groupBy({
      by: ['program_beasiswa'],
      where: whereBeasiswa,
      _count: { _all: true },
      orderBy: undefined,
    }),
    prisma.beasiswa.findMany({ where: whereBeasiswa, select: { created_at: true } }),
    prisma.beasiswa.findMany({
      where: whereBeasiswa,
      select: { siswa_id: true, jenjang_pendidikan: true },
    }),
    prisma.beasiswa.findMany({
      where: whereBeasiswa,
      select: {
        ipk: true,
        tahun_dimulai_beasiswa: true,
        kelulusan_tepat_waktu: true,
        siswa: { select: { jkelamin: true, kabkota: true } },
      },
    }),
  ]);

  // Tren bulanan: 12 bulan terakhir.
  const petaBulan = new Map<string, number>();
  for (const baris of barisTren) {
    if (!baris.created_at) continue;
    const kunci = baris.created_at.toISOString().slice(0, 7);
    petaBulan.set(kunci, (petaBulan.get(kunci) ?? 0) + 1);
  }
  const trenBulanan = [...petaBulan.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([bulan, total]) => ({ bulan, total }));

  // Kelengkapan data.
  const totalBaris = barisKelengkapan.length;
  const hitungKelengkapan = (terisi: number): KelengkapanDimensi => ({
    terisi,
    total: totalBaris,
    persen: totalBaris > 0 ? Math.round((terisi / totalBaris) * 1000) / 10 : 0,
  });

  const kampusUnik = new Set(
    barisKampus.map((b) => b.universitas).filter((n): n is string => Boolean(n)),
  );
  const jurusanUnik = new Set(
    barisJurusan.map((b) => b.jurusan).filter((n): n is string => Boolean(n)),
  );

  // Perbandingan lintas provinsi (mode `semua`).
  //
  // Dihitung dari baris yang sudah di-scope: satu query per provinsi di
  // dalam daftar. Cara ini menjaga angka tetap di row-scope yang sama —
  // tak ada agregat global yang bocor ke luar wilayah user.
  const perProvinsi: PerProvinsi[] =
    mode === 'semua'
      ? await hitungPerProvinsi(params, user, daftarProvinsi)
      : [];

  return {
    provinsi: terpilih,
    dalamScope: true,
    mode,
    daftarProvinsi,
    perProvinsi,
    kpi: {
      peserta: totalSiswa,
      barisBeasiswa: totalBeasiswa,
      kampus: kampusUnik.size,
      jurusan: jurusanUnik.size,
      ipk: agregat._avg.ipk === null ? null : keNumber(agregat._avg.ipk),
      biaya: keNumber(agregat._sum?.biaya_pendidikan),
      realisasi: keNumber(agregat._sum?.realisasi_biayapendidikan),
      tunggakan: keNumber(agregat._sum?.tunggakan),
    },
    perKabkota: susunSebaran(gabungKabkota(barisKabkota.map((b) => b.siswa.kabkota))),
    perKampus: susunSebaran(
      barisKampus.map((b) => ({ label: b.universitas ?? KOSONG, total: 1 })),
    ),
    perJurusan: susunSebaran(
      barisJurusan.map((b) => ({ label: b.jurusan ?? KOSONG, total: 1 })),
    ),
    perGender: susunSebaran(
      barisGender.map((b) => ({ label: b.siswa.jkelamin ?? KOSONG, total: 1 })),
    ),
    perStatusSiswa: susunSebaran(
      barisStatusSiswa.map((b) => ({
        label: b.status_siswa ?? KOSONG,
        total: jumlahBaris(b._count),
      })),
    ),
    perStatusBeasiswa: susunSebaran(
      barisStatusBeasiswa.map((b) => ({
        label: b.status_beasiswa ?? KOSONG,
        total: jumlahBaris(b._count),
      })),
    ),
    perNegara: susunSebaran(
      barisNegara.map((b) => ({ label: b.negara ?? KOSONG, total: jumlahBaris(b._count) })),
    ),
    perJenjang: susunSebaran(
      barisJenjang.map((b) => ({
        label: b.jenjang_pendidikan ?? KOSONG,
        total: jumlahBaris(b._count),
      })),
    ).map((item) => ({ jenjang: item.label, total: item.total, porsi: item.porsi })),
    perProgram: susunSebaran(
      barisProgram.map((b) => ({
        label: b.program_beasiswa ?? KOSONG,
        total: jumlahBaris(b._count),
      })),
    ),
    trenBulanan,
    kelanjutan: susunKelanjutan(barisKelanjutan),
    kelengkapan: {
      kelulusanTepatWaktu: hitungKelengkapan(
        barisKelengkapan.filter((b) => b.kelulusan_tepat_waktu !== null).length,
      ),
      ipk: hitungKelengkapan(barisKelengkapan.filter((b) => b.ipk !== null).length),
      tahunMulai: hitungKelengkapan(
        barisKelengkapan.filter((b) => b.tahun_dimulai_beasiswa !== null).length,
      ),
      gender: hitungKelengkapan(
        barisKelengkapan.filter((b) => b.siswa.jkelamin !== null).length,
      ),
      kabkota: hitungKelengkapan(
        barisKelengkapan.filter((b) => Boolean(b.siswa.kabkota)).length,
      ),
    },
  };
}

/**
 * Susun analisis kelanjutan jenjang dari baris beasiswa.
 *
 * Satu mahasiswa dihitung sekali per pasangan jenjang; "lanjut" berarti
 * menempuh jenjang lebih tinggi — bukan sekadar punya dua baris beasiswa.
 *
 * @param baris Baris beasiswa (siswa_id + jenjang) pada irisan.
 */
export function susunKelanjutan(
  baris: { siswa_id: bigint | number; jenjang_pendidikan: string | null }[],
): LembarProvinsi['kelanjutan'] {
  const TINGKAT: { kode: number; label: string; cocok: string[] }[] = [
    { kode: 1, label: 'D3', cocok: ['d3', 'associate degree'] },
    { kode: 2, label: 'D4', cocok: ['d4', 'd4 profesi ners'] },
    { kode: 3, label: 'S1', cocok: ['s1', 's1 + profesi apoteker'] },
    { kode: 4, label: 'Profesi', cocok: ['profesi', 'lisensi'] },
    { kode: 5, label: 'S2', cocok: ['s2', 's2/ppds'] },
    { kode: 6, label: 'S3', cocok: ['s3'] },
  ];

  const tingkat = (nilai: string | null): number | null => {
    const teks = (nilai ?? '').trim().toLowerCase();
    if (!teks) return null;
    return TINGKAT.find((item) => item.cocok.includes(teks))?.kode ?? null;
  };
  const labelTingkat = (kode: number): string =>
    TINGKAT.find((item) => item.kode === kode)?.label ?? String(kode);

  const perSiswa = new Map<string, Set<number>>();
  for (const row of baris) {
    const kode = tingkat(row.jenjang_pendidikan);
    if (kode === null) continue;
    const kunci = String(row.siswa_id);
    const kumpulan = perSiswa.get(kunci) ?? new Set<number>();
    kumpulan.add(kode);
    perSiswa.set(kunci, kumpulan);
  }

  const transisi = new Map<string, number>();
  const perJenjang = new Map<number, { jenjang: string; total: number; lanjut: number }>();
  let totalLanjut = 0;

  for (const kumpulan of perSiswa.values()) {
    const kode = [...kumpulan].sort((a, b) => a - b);
    const tertinggi = kode[kode.length - 1];
    for (const tingkat of kode) {
      const entri = perJenjang.get(tingkat) ?? { jenjang: labelTingkat(tingkat), total: 0, lanjut: 0 };
      entri.total += 1;
      if (tingkat < tertinggi) entri.lanjut += 1;
      perJenjang.set(tingkat, entri);
    }
    if (kode.length <= 1) continue;
    totalLanjut += 1;
    for (let i = 0; i < kode.length; i += 1) {
      for (let j = i + 1; j < kode.length; j += 1) {
        const kunci = `${labelTingkat(kode[i])}→${labelTingkat(kode[j])}`;
        transisi.set(kunci, (transisi.get(kunci) ?? 0) + 1);
      }
    }
  }

  return {
    totalMahasiswa: perSiswa.size,
    totalLanjut,
    persenLanjut:
      perSiswa.size > 0 ? Math.round((totalLanjut / perSiswa.size) * 1000) / 10 : 0,
    transisi: [...transisi.entries()]
      .map(([kunci, total]) => {
        const [dari, ke] = kunci.split('→');
        return { dari, ke, total };
      })
      .sort((a, b) => b.total - a.total || a.dari.localeCompare(b.dari) || a.ke.localeCompare(b.ke)),
    perJenjang: [...perJenjang.entries()].sort((a, b) => a[0] - b[0]).map(([, entri]) => entri),
  };
}

/**
 * Predikat `kabkota` untuk drill-down — menerima ejaan kanonik hasil UI.
 *
 * UI menampilkan label kanonik ("Kabupaten Kepulauan Yapen"); drill-down
 * harus memakai ULANG semua ejaan mentah yang mungkin dipakai di data.
 *
 * @param nilai Label kanonik dari UI.
 */
export function predikatKabkotaDetail(nilai: string): Prisma.SiswaWhereInput {
  const varian = varianKabkota(nilai);
  if (varian.length === 0) return { id: { in: [] } };
  return {
    OR: varian.map((v) => ({ kabkota: { equals: v, mode: 'insensitive' } })),
  } as Prisma.SiswaWhereInput;
}
