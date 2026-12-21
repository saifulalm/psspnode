/**
 * Service Dashboard Demografi — R25.
 *
 * Menyediakan satu payload terpadu untuk halaman Dashboard Analisis &
 * Demografi: 5 KPI, 2 peta (negara + kab/kota), 3 panel demografi,
 * 2 panel akademik/keberlanjutan. Semua angka dihitung DALAM row-scope user
 * di service layer; filter dari UI hanya mempersempit.
 *
 * Sumber wilayah = relasi `siswa` (bukan kolom snapshot `beasiswa.provinsi`
 * yang bisa basi). Label dinormalisasi supaya satu wilayah tidak terpecah
 * jadi dua ejaan.
 *
 * ── CATATAN SATUAN (hasil verifikasi DB, R33) ──────────────────────────────
 *
 * Sejak R33 SELURUH panel demografi dihitung per **PESERTA UNIK** (`siswa_id`),
 * memakai record studi TERBARU (`pilihBarisTerbaru`). Sebelumnya panel
 * menghitung baris `beasiswa`, sehingga peserta dengan studi berjenjang
 * (S1 → S2) terhitung dua kali dan panel menyimpang dari KPI peserta.
 *
 * | Dimensi       | Basis                   | Jumlah terverifikasi |
 * |---------------|-------------------------|----------------------|
 * | KPI penerima  | peserta unik (`siswa`) | 1.622                |
 * | Baris beasiswa| baris `beasiswa`       | 1.702 (catatan KPI)  |
 * | Gender        | peserta unik           | 373 terisi / 1.622   |
 * | Jenjang       | peserta unik           | 1.622                |
 * | Negara        | peserta unik           | 1.622                |
 * | IPK           | peserta dengan IPK     | 314                  |
 * | Keberlanjutan | peserta unik           | 1.622                |
 *
 * 1.622 peserta punya 1.702 baris beasiswa (80 baris duplikat, 62 peserta
 * punya >1 baris). `barisBeasiswa` tetap dilaporkan di KPI sebagai catatan
 * satuan — fakta data yang tak boleh disembunyikan.
 *
 * Peta kab/kota memakai basis PESERTA: satu peserta berdomisili di satu
 * kab/kota, jadi peta & KPI kini konsisten satu sama lain.
 *
 * ── KELULUSAN TEPAT WAKTU ──────────────────────────────────────────────────
 *
 * Kolom enum `kelulusan_tepat_waktu` (Ya/Tidak) dipakai langsung, BUKAN
 * diturunkan dari selisih tahun. Verifikasi DB: 258 baris punya enum, dan
 * enum itu TIDAK sama dengan `tahun_akhir - tahun_dimulai` (mis. 141 baris
 * ber-enum "Ya" punya durasi 5 tahun). Menghitung ulang dari tahun akan
 * menghasilkan "Tidak" untuk hampir semua baris — angka yang tak
 * merepresentasikan keputusan admin, melainkan aturan buatan.
 */

import type { Prisma } from '@prisma/client';
import {
  type CurrentUser,
  normalisasiProvinsi,
  namaKabkotaTampil,
  varianProvinsi,
} from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { applyRowScope, buildRelationScopePredicate } from './scope.service';
import { predikatKabkotaDetail } from './analysis.provinsi.service';

// ─── Filter params ────────────────────────────────────────────────────────────

/** Parameter filter dashboard demografi (8 filter dari spec R25 §5.1). */
export interface DashboardDemografiParams {
  program_beasiswa?: string;
  tahun_angkatan?: number;
  jenjang_pendidikan?: string;
  negara?: string;
  provinsi?: string;
  kabkota?: string;
  status_siswa?: string;
  gender?: 'Pria' | 'Wanita';
}

// ─── Payload interfaces ───────────────────────────────────────────────────────

/** Pertumbuhan tahunan: satu baris per tahun untuk KPI pertumbuhan. */
export interface PertumbuhanTahun {
  tahun: number;
  /** Jumlah peserta unik pada tahun itu. */
  nilai: number;
  /** Jumlah peserta tahun sebelumnya. */
  sebelum: number;
  /** Selisih nilai - sebelum (bisa negatif). */
  delta: number;
}

/** KPI ringkasan dashboard. */
export interface DemografiKpi {
  /** Peserta unik (bukan baris beasiswa). */
  penerimaBeasiswa: number;
  /** Jumlah baris beasiswa pada cakupan ini. */
  barisBeasiswa: number;
  /** Distinct negara tujuan studi. */
  negaraTujuan: number;
  /** Distinct universitas pada cakupan ini. */
  universitas: number;
  /** Distinct provinsi asal (kanonik). */
  provinsiAsal: number;
  /** Distinct kabupaten/kota asal (kanonik). */
  asalDaerah: number;
  /** Pertumbuhan tahunan (angka absolut + delta, bukan persentase). */
  pertumbuhanTahun: PertumbuhanTahun | null;
}

/** Satu entri sebaran negara. */
export interface SebaranNegara {
  /** Nama negara apa adanya di database. */
  nama: string;
  /** Nama di GeoJSON, atau null bila nama itu tak punya pasangan. */
  namaGeo: string | null;
  total: number;
  porsi: number;
}

/** Satu entri sebaran kab/kota. */
export interface SebaranKabkota {
  /** Nama kanonik untuk ditampilkan (mis. "Kabupaten Jayapura"). */
  nama: string;
  /**
   * Nama polos untuk lookup asset peta (tanpa awalan jenis wilayah).
   *
   * Client memakai ini sebagai kunci resolver ke `kabupaten-titik.json`.
   */
  namaGeo: string | null;
  /** Provinsi pemilik (label kanonik). */
  provinsi: string;
  total: number;
  porsi: number;
}

/** Satu entri sebaran jenjang/gender/provinsi. */
export interface SebaranItem {
  label: string;
  total: number;
  porsi: number;
}

/** Satu bin histogram IPK. */
export interface HistogramBin {
  /** Label batas bawah bin, mis. "0,0" atau "3,5". */
  batas: string;
  /** Batas bawah bin sebagai angka. */
  min: number;
  /** Batas atas bin sebagai angka. */
  maks: number;
  total: number;
}

/** Agregat IPK. */
export interface DemografiIpk {
  /** Jumlah baris yang punya IPK. */
  total: number;
  /** Rerata IPK, atau null bila tak ada data. */
  rerata: number | null;
  /** Simpangan baku — dipakai kurva bell. */
  simpangan: number | null;
  /** Histogram 8 bin @ 0.5 (0.0–0.5 … 3.5–4.0). */
  histogram: HistogramBin[];
  /** 4 kategori IPK. */
  kategori: SebaranItem[];
  /**
   * Peserta TANPA data IPK pada cakupan ini.
   *
   * R33: setelah dedup per `siswa_id`, jumlah ini = peserta unik minus
   * peserta yang punya IPK. Panel akademik menampilkannya sebagai baris
   * "Kosong / -" supaya total tabel = jumlah peserta (bukan cuma yang punya
   * IPK).
   */
  tanpaIpk: number;
}

/** Status kelulusan tepat waktu. */
export interface TepatWaktu {
  ya: number;
  tidak: number;
  belum: number;
  /** Persen tepat waktu dari yang sudah punya status (ya/(ya+tidak)). */
  persen: number;
}

/** Agregat keberlanjutan. */
export interface DemografiKeberlanjutan {
  total: number;
  /** 5 kategori: Cuti/Penangguhan, Perpanjangan/Evaluasi, Wisuda/Lulus,
   *  Aktif Studi, Belum Terdata. */
  kategori: SebaranItem[];
  tepatWaktu: TepatWaktu;
}

/** Basis hitungan tiap panel — supaya UI bisa menyebut satuan dengan jujur. */
export interface BasisDemografi {
  penerima: 'siswa';
  /** R33: semua panel kini per peserta unik kecuali catatan baris di KPI. */
  jenjang: 'siswa';
  negara: 'siswa';
  gender: 'siswa';
  provinsi: 'siswa';
  ipk: 'siswa';
  keberlanjutan: 'siswa';
}

/** Payload lengkap dashboard demografi. */
export interface DashboardDemografi {
  kpi: DemografiKpi;
  petaNegara: { total: number; daftar: SebaranNegara[] };
  petaKabkota: { total: number; daftar: SebaranKabkota[] };
  perJenjang: SebaranItem[];
  perGender: SebaranItem[];
  perProvinsi: SebaranItem[];
  ipk: DemografiIpk;
  keberlanjutan: DemografiKeberlanjutan;
  basis: BasisDemografi;
  /** Opsi filter — dihitung dari data dalam row-scope tanpa filter itu sendiri. */
  opsi: {
    program: string[];
    tahunAngkatan: number[];
    jenjang: string[];
    negara: string[];
    provinsi: string[];
    kabkota: string[];
  };
}

// ─── Kategori keberlanjutan (5 kategori, prioritas berurut) ─────────────────

/** Label kategori keberlanjutan. */
export type KategoriKeberlanjutan =
  | 'Cuti/Penangguhan'
  | 'Perpanjangan/Evaluasi'
  | 'Wisuda/Lulus'
  | 'Aktif Studi'
  | 'Belum Terdata';

/**
 * Klasifikasikan satu baris beasiswa ke kategori keberlanjutan.
 *
 * Urutan prioritas (baris masuk tepat satu kategori):
 * 1. Cuti/Penangguhan — catatan memuat keyword cuti/tunda/suspend, ATAU
 *    status_siswa = 'Tidak Aktif', ATAU status_beasiswa memuat "Tidak aktif"
 * 2. Wisuda/Lulus — status_siswa = 'Wisuda', ATAU tanggal_lulus terisi,
 *    ATAU status_beasiswa memuat "Selesai"
 * 3. Perpanjangan/Evaluasi — hasil evaluasi memuat jejak evaluasi
 *    ("evaluasi"/"dievaluasi"/"academic plan")
 * 4. Aktif Studi — status_siswa = 'Aktif', ATAU status_beasiswa memuat "Aktif"
 * 5. Belum Terdata — tidak satu pun penanda di atas
 *
 * VERIFIKASI KE DATA NYATA (1.702 baris `pssp_v2`):
 * - Wordlist versi awal (cuti/tunda/suspend + evaluasi/perpanjang/periksa/
 *   review di `catatan_status_siswa`) menghasilkan 0 baris untuk 2 dari 5
 *   kategori — daftar keyword itu tidak sesuai isi kolom.
 * - Isi sebenarnya: `catatan_status_siswa` memuat narasi status ("DO",
 *   "pulang ke Indonesia", "tidak aktif karena tunggakan", "gagal
 *   menyelesaikan"), sedangkan jejak EVALUASI justru berada di kolom
 *   `hasil_evaluasi` / `keterangan` ("… (dievaluasi 30 Januari 2025)").
 * - Karena itu sumber kata kunci dipindahkan ke kolom yang memang memuatnya.
 *
 * Hasil terverifikasi: Wisuda/Lulus 344, Aktif Studi 568,
 * Cuti/Penangguhan 94, Perpanjangan/Evaluasi 49, Belum Terdata 647.
 */
export function kategoriKeberlanjutan(row: {
  status_siswa: string | null;
  status_beasiswa: string | null;
  catatan_status_siswa: string | null;
  catatan_evaluasi_transkrip_khs: string | null;
  hasil_evaluasi: string | null;
  keterangan: string | null;
  tanggal_lulus: Date | null;
}): KategoriKeberlanjutan {
  // Catatan status digabung dari dua kolom — "cuti" muncul di salah satunya
  // tergantung sumber data, jadi hanya satu kolom tak cukup.
  const catatan = [row.catatan_status_siswa, row.catatan_evaluasi_transkrip_khs]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const statusSiswa = (row.status_siswa ?? '').toLowerCase();
  const statusBeasiswa = (row.status_beasiswa ?? '').toLowerCase();
  // Jejak evaluasi berada di `hasil_evaluasi` / `keterangan`, bukan di catatan.
  const jejakEvaluasi = [row.hasil_evaluasi, row.keterangan]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Prioritas 1: Cuti/Penangguhan
  if (
    /\b(cuti|tunda|suspend)\w*/.test(catatan) ||
    statusSiswa === 'tidak aktif' ||
    /tidak aktif/.test(statusBeasiswa)
  ) {
    return 'Cuti/Penangguhan';
  }

  // Prioritas 2: Wisuda/Lulus
  if (
    statusSiswa === 'wisuda' ||
    row.tanggal_lulus !== null ||
    /\b(selesai|lulus|graduat)/.test(statusBeasiswa)
  ) {
    return 'Wisuda/Lulus';
  }

  // Prioritas 3: Perpanjangan/Evaluasi
  if (
    /\b(evaluasi|dievaluasi|perpanjang|perpanjangan)\b/.test(jejakEvaluasi) ||
    /\b(evaluasi|perpanjang|perpanjangan)\b/.test(catatan)
  ) {
    return 'Perpanjangan/Evaluasi';
  }

  // Prioritas 4: Aktif Studi
  if (
    statusSiswa === 'aktif' ||
    /\b(aktif|studi|registered|enrolled)/.test(statusBeasiswa)
  ) {
    return 'Aktif Studi';
  }

  // Prioritas 5: Belum Terdata
  return 'Belum Terdata';
}

/**
 * Pilih satu baris beasiswa per peserta: record studi TERBARU (R33).
 *
 * Satu peserta sah punya beberapa baris `beasiswa` (studi berjenjang
 * Associate Degree → S1 → S2, atau pindah kampus). Referensi dashboard
 * meminta demografi dihitung per `siswa_id` UNIK, memakai record terbaru
 * sebagai status/jenjang terkini — kalau tidak, satu orang terhitung dua kali
 * dan panel jenjang/negara menyimpang dari KPI peserta.
 *
 * Urutan "terbaru" (deterministik):
 * 1. `tahun_akhir_beasiswa` terbesar — studi yang paling baru berakhir.
 * 2. `tahun_dimulai_beasiswa` terbesar — pemecah seri saat tahun akhir sama
 *    (mis. dua baris tanpa tahun akhir: yang mulai belakangan lebih baru).
 * 3. `id` terbesar — pemecah seri terakhir supaya hasil tak bergantung urutan
 *    query.
 *
 * Baris tanpa tahun sama sekali tetap ikut (keduanya `null` → kalah dari
 * baris bertahun, menang atas tidak ada apa-apa).
 *
 * @param baris Daftar baris beasiswa apa adanya dari DB.
 * @returns Satu baris per `siswa_id`, urutan mengikuti kemunculan pertama.
 */
export function pilihBarisTerbaru<
  T extends {
    siswa_id: bigint | number;
    tahun_akhir_beasiswa: number | null;
    tahun_dimulai_beasiswa: number | null;
    id: bigint | number;
  },
>(baris: T[]): T[] {
  const terpilih = new Map<string, T>();

  /** Nilai pembanding baris — makin besar makin baru. */
  const kunciUrut = (row: T): [number, number, number] => [
    row.tahun_akhir_beasiswa ?? -1,
    row.tahun_dimulai_beasiswa ?? -1,
    keNumber(row.id),
  ];

  for (const row of baris) {
    const kunci = String(row.siswa_id);
    const lama = terpilih.get(kunci);
    if (!lama) {
      terpilih.set(kunci, row);
      continue;
    }
    const baru = kunciUrut(row);
    const sebelumnya = kunciUrut(lama);
    for (let i = 0; i < 3; i++) {
      if (baru[i] === sebelumnya[i]) continue;
      if (baru[i] > sebelumnya[i]) terpilih.set(kunci, row);
      break;
    }
  }

  return [...terpilih.values()];
}

/** Label kategori IPK. */
export type KategoriIpk = 'Sangat Memuaskan' | 'Memuaskan' | 'Cukup' | 'Perlu Perhatian';

/**
 * Klasifikasikan IPK ke kategori 4-tingkat.
 *
 * ≥ 3.5 → Sangat Memuaskan · ≥ 3.0 → Memsatisfying
 * ≥ 2.5 → Cukup · < 2.5 → Perlu Perhatian
 */
export function kategoriIpk(ipk: number): KategoriIpk {
  if (ipk >= 3.5) return 'Sangat Memuaskan';
  if (ipk >= 3.0) return 'Memuaskan';
  if (ipk >= 2.5) return 'Cukup';
  return 'Perlu Perhatian';
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Konversi nilai Desimal/string ke number, 0 bila null/undefined. */
function keNumber(nilai: unknown): number {
  if (nilai === null || nilai === undefined) return 0;
  const angka = typeof nilai === 'number' ? nilai : Number(nilai);
  return Number.isFinite(angka) ? angka : 0;
}

/** Bulatkan ke 1 desimal (untuk porsi/persen). */
function satuDesimal(nilai: number): number {
  return Math.round(nilai * 10) / 10;
}

/**
 * Hitung jumlah baris dari `_count` hasil `groupBy` Prisma.
 *
 * Tipe `_count` bisa `true` (kalau diminta plain) atau objek berisi
 * `_all` — maka ini aman dipakai tanpa cast di mana pun.
 */
export function jumlahBaris(count: unknown): number {
  if (count && typeof count === 'object' && '_all' in count) {
    return keNumber((count as { _all?: number })._all);
  }
  return 0;
}

/**
 * Predikat filter provinsi toleran awalan "Provinsi ".
 *
 * Kolom `siswa.provinsi` hasil migrasi menyimpan "Provinsi Papua" sementara
 * baris seed & user role memakai "Papua". Tanpa toleransi ini, filter provinsi
 * menghasilkan 0 baris.
 */
function filterProvinsi(nama: string): Prisma.SiswaWhereInput {
  const varian = varianProvinsi(nama);
  if (varian.length === 0) return { id: { in: [] } };
  return {
    OR: varian.map((v) => ({ provinsi: { equals: v, mode: 'insensitive' } })),
  } as Prisma.SiswaWhereInput;
}

/**
 * Kunci perbandingan kab/kota.
 *
 * PENTING — "Kabupaten" dan "Kota" TIDAK digabung:
 * - "Kabupaten Jayapura" (211 baris) dan "Jayapura" polos (4 baris) adalah
 *   SATU wilayah (regency) → kunci "jayapura".
 * - "Kota Jayapura" (398 baris) adalah wilayah LAIN → kunci
 *   "kota jayapura".
 *
 * Tanpa pemisahan ini, "Kabupaten Jayapura" resolve ke "Kota Jayapura" dan
 * bubble melompat ke koordinat yang salah (tebalan spec §5.2 aturan 3).
 */
export function kunciKabkota(nama: string | null | undefined): string {
  const mentah = (nama ?? '').trim();
  if (!mentah) return '';

  // Bentuk kota dipertahankan (tidak digabung dengan regency).
  const kota = /^kota\s+(.+)$/i.exec(mentah);
  if (kota) return `kota ${kota[1].trim().toLowerCase()}`;

  // Bentuk regency + nilai polos → satu kunci polos.
  const regency = /^kabupaten\s+(.+)$/i.exec(mentah);
  const polos = regency ? regency[1].trim() : mentah;
  return polos.toLowerCase();
}

// ─── Filter building ─────────────────────────────────────────────────────────

/**
 * Filter non-geografi untuk tabel `beasiswa`.
 *
 * Semua filter ini dibaca dari kolom `beasiswa` langsung. Filter geografi
 * (provinsi/kabkota/gender) TIDAK termasuk di sini — semuanya diterapkan
 * pada relasi `siswa` (lihat `buildBeasiswaFilter`).
 */
function filterKolomBeasiswa(
  params: DashboardDemografiParams,
): Prisma.BeasiswaWhereInput[] {
  return [
    ...(params.program_beasiswa
      ? [
          {
            program_beasiswa: {
              equals: params.program_beasiswa,
              mode: 'insensitive' as const,
            },
          },
        ]
      : []),
    ...(params.tahun_angkatan
      ? [{ tahun_dimulai_beasiswa: { equals: params.tahun_angkatan } }]
      : []),
    ...(params.jenjang_pendidikan
      ? [
          {
            jenjang_pendidikan: {
              equals: params.jenjang_pendidikan,
              mode: 'insensitive' as const,
            },
          },
        ]
      : []),
    ...(params.negara
      ? [{ negara: { equals: params.negara, mode: 'insensitive' as const } }]
      : []),
    ...(params.status_siswa
      ? [{ status_siswa: { equals: params.status_siswa } }]
      : []),
  ];
}

/**
 * Bangun filter `beasiswa` untuk dashboard demografi.
 *
 * Filter province/kabkota/gender diterapkan pada RELASI `siswa`, bukan kolom
 * snapshot `beasiswa.provinsi`/`beasiswa.jenis_kelamin` yang bisa stale/kosong.
 */
function buildBeasiswaFilter(
  params: DashboardDemografiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Prisma.BeasiswaWhereInput {
  const scope = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);

  return {
    AND: [
      { deleted_at: null },
      scope,
      ...filterKolomBeasiswa(params),
      ...(params.provinsi ? [{ siswa: filterProvinsi(params.provinsi) }] : []),
      ...(params.kabkota ? [{ siswa: predikatKabkotaDetail(params.kabkota) }] : []),
      ...(params.gender ? [{ siswa: { jkelamin: { equals: params.gender } } }] : []),
    ],
  } as Prisma.BeasiswaWhereInput;
}

/**
 * Bangun filter `siswa` — untuk menghitung peserta unik.
 *
 * Filter non-geografi diterapkan lewat relasi `beasiswaSiswa` supaya siswa
 * yang punya baris yang sesuai filter ikut terhitung.
 */
function buildSiswaFilter(
  params: DashboardDemografiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Prisma.SiswaWhereInput {
  const scope = applyRowScope({ deleted_at: null }, user) as Prisma.SiswaWhereInput;
  const kolom = filterKolomBeasiswa(params);

  return {
    AND: [
      scope,
      ...(params.provinsi ? [filterProvinsi(params.provinsi)] : []),
      ...(params.kabkota ? [predikatKabkotaDetail(params.kabkota)] : []),
      ...(params.gender ? [{ jkelamin: { equals: params.gender } }] : []),
      ...(kolom.length
        ? [
            {
              beasiswaSiswa: {
                some: {
                  AND: [{ deleted_at: null }, ...kolom],
                },
              },
            },
          ]
        : []),
    ],
  } as Prisma.SiswaWhereInput;
}

// ─── Alias nama negara DB → GeoJSON ───────────────────────────────────────────

/**
 * Pemetaan nama negara DB (Indonesia) ke nama di GeoJSON `world-50m.json`.
 *
 * 17 nilai DB; 12 di antaranya perlu alias. Nama tanpa alias tetap dihitung
 * di KPI tapi tak ter-highlight di peta (dinyatakan di legenda).
 *
 * Verifikasi terhadap aset (241 negara): seluruh 17 nama DB punya pasangan
 * yang ADA di `world-50m.json`.
 */
const ALIAS_NEGARA: Record<string, string> = {
  'United States': 'United States of America',
  'Amerika Serikat': 'United States of America',
  Rusia: 'Russia',
  'Selandia Baru': 'New Zealand',
  Kanada: 'Canada',
  Singapura: 'Singapore',
  Cina: 'China',
  Jepang: 'Japan',
  Inggris: 'United Kingdom',
  Jerman: 'Germany',
  Belanda: 'Netherlands',
  Filipina: 'Philippines',
  Perancis: 'France',
  'Korea Selatan': 'South Korea',
};

/**
 * Nama negara DB yang persis sama dengan nama di GeoJSON.
 *
 * Nilai di sini TIDAK perlu alias — nama itu dipakai apa adanya untuk
 * lookup di peta.
 */
const NEGARA_SAMA: readonly string[] = [
  'Indonesia',
  'Australia',
  'New Zealand',
  'Fiji',
  'China',
];

/**
 * Alias nama negara → nama GeoJSON.
 *
 * Mengembalikan null bila nama negara itu tak punya pasangan di GeoJSON
 * (mis. nama yang tak dikenal/tak terverifikasi). Client memakai null untuk
 * menandai entri "tidak ter-highlight di peta".
 */
export function aliasNegara(nama: string | null | undefined): string | null {
  if (!nama) return null;
  const dicari = nama.trim();
  if (!dicari) return null;
  if (ALIAS_NEGARA[dicari]) return ALIAS_NEGARA[dicari];
  if (NEGARA_SAMA.includes(dicari)) return dicari;
  return null;
}

// ─── Opsi filter ─────────────────────────────────────────────────────────────

/**
 * Hitung opsi filter dari data (dalam row-scope, tanpa filter dimensi itu
 * sendiri).
 *
 * Prinsipnya: opsi dropdown HARUS selalu punya isi. Kalau opsi diambil dari
 * payload yang sudah terfilter penuh, memilih satu provinsi akan mengosongkan
 * dropdown provinsi (user terkunci). Jadi:
 * - Filter **non-geografi** (program, tahun, jenjang, negara) independen.
 * - Filter **geografi** bersarang: opsi `kabkota` dihitung dengan filter
 *   `provinsi` aktif, tapi tanpa filter `kabkota` itu sendiri.
 *
 * Opsi `provinsi` & `kabkota` diambil dari relasi `siswa` (bukan kolom
 * snapshot `beasiswa.provinsi` yang bisa basi).
 */
async function hitungOpsiFilter(
  params: DashboardDemografiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardDemografi['opsi']> {
  const scopeBeasiswa = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);

  // Opsi non-geografi: seluruhnya dalam row-scope, tanpa filter lain.
  const scopeBeasiswaTanpaFilter = {
    AND: [{ deleted_at: null }, scopeBeasiswa],
  } as Prisma.BeasiswaWhereInput;

  // Opsi provinsi: dari relasi siswa, tanpa filter geografi lain.
  const scopeSiswa = applyRowScope({ deleted_at: null }, user) as Prisma.SiswaWhereInput;

  // Opsi kabkota: dari relasi siswa + filter provinsi aktif (bukan kabkota
  // itu sendiri, supaya dropdown tak mengunci diri sendiri).
  const scopeSiswaKabkota = applyRowScope(
    {
      deleted_at: null,
      ...(params.provinsi ? { AND: [filterProvinsi(params.provinsi)] } : {}),
    },
    user,
  ) as Prisma.SiswaWhereInput;

  const [program, tahunAngkatan, jenjang, negara, provinsi, kabkota] =
    await prisma.$transaction([
      prisma.beasiswa.groupBy({
        by: ['program_beasiswa'],
        where: scopeBeasiswaTanpaFilter,
        _count: { _all: true },
        orderBy: undefined,
      }),
      prisma.beasiswa.groupBy({
        by: ['tahun_dimulai_beasiswa'],
        where: scopeBeasiswaTanpaFilter,
        _count: { _all: true },
        orderBy: undefined,
      }),
      prisma.beasiswa.groupBy({
        by: ['jenjang_pendidikan'],
        where: scopeBeasiswaTanpaFilter,
        _count: { _all: true },
        orderBy: undefined,
      }),
      prisma.beasiswa.groupBy({
        by: ['negara'],
        where: scopeBeasiswaTanpaFilter,
        _count: { _all: true },
        orderBy: undefined,
      }),
      prisma.siswa.groupBy({
        by: ['provinsi'],
        where: scopeSiswa,
        _count: { _all: true },
        orderBy: undefined,
      }),
      prisma.siswa.groupBy({
        by: ['kabkota', 'provinsi'],
        where: scopeSiswaKabkota,
        _count: { _all: true },
        orderBy: undefined,
      }),
    ]);

  return {
    program: unik(
      program.filter((r) => r.program_beasiswa).map((r) => r.program_beasiswa as string),
    ).sort((a, b) => a.localeCompare(b)),
    tahunAngkatan: unik(
      tahunAngkatan
        .filter((r) => r.tahun_dimulai_beasiswa !== null)
        .map((r) => r.tahun_dimulai_beasiswa as number),
    ).sort((a, b) => a - b),
    jenjang: unik(
      jenjang.filter((r) => r.jenjang_pendidikan).map((r) => r.jenjang_pendidikan as string),
    ).sort((a, b) => a.localeCompare(b)),
    negara: unik(negara.filter((r) => r.negara).map((r) => r.negara as string)).sort(
      (a, b) => a.localeCompare(b),
    ),
    // "Provinsi Papua" dan "Papua" dinormalisasi ke satu label — WAJIB
    // dedup, kalau tidak dropdown menampilkan "Papua" dua kali.
    provinsi: unik(
      provinsi.filter((r) => r.provinsi).map((r) => normalisasiProvinsi(r.provinsi)),
    ).sort((a, b) => a.localeCompare(b)),
    // Sama seperti provinsi: "Kabupaten Jayapura" dan "Jayapura" polos adalah
    // satu wilayah, jadi hanya boleh muncul sekali.
    kabkota: unik(
      kabkota.filter((r) => r.kabkota).map((r) => namaKabkotaTampil(r.kabkota)),
    ).sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Buang duplikat tanpa mengubah urutan kemunculan pertama.
 *
 * Opsi dropdown tak boleh menampilkan nilai yang sama dua kali — itu membuat
 * user mengira ada dua pilihan berbeda.
 */
function unik<T>(nilai: T[]): T[] {
  return [...new Set(nilai)].filter((v) => v !== '' && v !== null && v !== undefined);
}

// ─── Pertumbuhan tahun ────────────────────────────────────────────────────────

/**
 * Hitung pertumbuhan tahunan: bandingkan tahun N vs N-1.
 *
 * Basis = peserta unik per tahun angkatan (`tahun_dimulai_beasiswa`).
 * Tahun dengan < 5 peserta dianggap belum lengkap dan tak dipakai, karena
 * persentase atas basis 1 peserta menyesatkan (keputusan spec §7).
 *
 * Mengembalikan null bila tidak ada dua tahun berurutan yang cukup data.
 */
async function hitungPertumbuhan(
  params: DashboardDemografiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<PertumbuhanTahun | null> {
  const baris = await prisma.siswa.findMany({
    where: buildSiswaFilter(params, user),
    select: {
      id: true,
      beasiswaSiswa: {
        where: { deleted_at: null },
        select: { tahun_dimulai_beasiswa: true },
      },
    },
  });

  // Hitung peserta unik per tahun (satu siswa = satu hitungan walau punya
  // beberapa baris beasiswa di tahun yang sama).
  const pesertaPerTahun = new Map<number, Set<string>>();
  for (const row of baris) {
    for (const b of row.beasiswaSiswa) {
      if (!b.tahun_dimulai_beasiswa) continue;
      const thn = b.tahun_dimulai_beasiswa;
      const kumpulan = pesertaPerTahun.get(thn) ?? new Set<string>();
      kumpulan.add(String(row.id));
      pesertaPerTahun.set(thn, kumpulan);
    }
  }

  if (pesertaPerTahun.size < 2) return null;

  // Urut descending, cari pasangan tahun berurutan.
  const tahunSorted = [...pesertaPerTahun.keys()].sort((a, b) => b - a);
  for (let i = 0; i < tahunSorted.length - 1; i++) {
    const tahunIni = tahunSorted[i];
    const tahunSebelum = tahunSorted[i + 1];

    // Abaikan jika selisih tahun > 1 (ada tahun kosong di antara).
    if (tahunIni - tahunSebelum !== 1) continue;

    const nilaiIni = pesertaPerTahun.get(tahunIni)!.size;
    const nilaiSebelum = pesertaPerTahun.get(tahunSebelum)!.size;

    // Data kurang dari 5 dianggap belum lengkap.
    if (nilaiIni < 5 || nilaiSebelum < 5) continue;

    return {
      tahun: tahunIni,
      nilai: nilaiIni,
      sebelum: nilaiSebelum,
      delta: nilaiIni - nilaiSebelum,
    };
  }

  return null;
}

// ─── Histogram IPK ────────────────────────────────────────────────────────────

/** 8 bin histogram IPK @ 0.5 (0.0–0.5 … 3.5–4.0). */
const HISTOGRAM_BINS: { batas: string; min: number; maks: number }[] = [
  { batas: '0,0', min: 0.0, maks: 0.5 },
  { batas: '0,5', min: 0.5, maks: 1.0 },
  { batas: '1,0', min: 1.0, maks: 1.5 },
  { batas: '1,5', min: 1.5, maks: 2.0 },
  { batas: '2,0', min: 2.0, maks: 2.5 },
  { batas: '2,5', min: 2.5, maks: 3.0 },
  { batas: '3,0', min: 3.0, maks: 3.5 },
  { batas: '3,5', min: 3.5, maks: 4.0 },
];

/**
 * Nama kanonik untuk label tampilan dari kunci kab/kota.
 *
 * Kunci menyimpan jenis wilayah ("kota jayapura" ≠ "jayapura"), jadi label
 * bisa dibangun dari kunci tanpa perlu menyimpan nilai mentah terpisah.
 * Alias singkatan ("Kep Yapen" → "Kepulauan Yapen") tetap perlu nilai
 * mentah, jadi-track bersama.
 */
function labelKabkotaDariKunci(kunci: string, mentah: string): string {
  if (mentah) return namaKabkotaTampil(mentah);
  // Tanpa contoh: bentuk kanonik dari kunci.
  if (kunci.startsWith('kota ')) {
    const nama = kunci.slice(5);
    return `Kota ${nama.charAt(0).toUpperCase()}${nama.slice(1)}`;
  }
  const nama = kunci.charAt(0).toUpperCase() + kunci.slice(1);
  return `Kabupaten ${nama}`;
}

// ─── Main function ────────────────────────────────────────────────────────────

/**
 * Hitung seluruh payload dashboard demografi.
 *
 * @param params  Filter dari query string (8 params).
 * @param user    User login (dasar row-scope).
 */
export async function getDashboardDemografi(
  params: DashboardDemografiParams,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardDemografi> {
  const filterBeasiswa = buildBeasiswaFilter(params, user);
  const filterSiswa = buildSiswaFilter(params, user);

  const [
    totalSiswa,
    totalBaris,
    barisNegara,
    barisKabkota,
    barisJenjang,
    barisGender,
    barisIpk,
    barisKeberlanjutan,
    barisTepatWaktu,
    barisUniversitas,
  ] = await prisma.$transaction([
    // 0: peserta unik (siswa)
    prisma.siswa.count({ where: filterSiswa }),

    // 1: jumlah baris beasiswa
    prisma.beasiswa.count({ where: filterBeasiswa }),

    // 2: negara (kolom `beasiswa.negara`) — R33: dedup per peserta.
    prisma.beasiswa.findMany({
      where: filterBeasiswa,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        negara: true,
      },
    }),

    // 3: kab/kota (dari relasi siswa) — R33: dedup per peserta.
    prisma.beasiswa.findMany({
      where: filterBeasiswa,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        siswa: { select: { kabkota: true, provinsi: true } },
      },
    }),

    // 4: jenjang — R33: findMany (bukan groupBy) supaya bisa dedup per peserta
    // dulu, baru dihitung di JS.
    prisma.beasiswa.findMany({
      where: filterBeasiswa,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        jenjang_pendidikan: true,
      },
    }),

    // 5: groupBy gender (dari relasi siswa — sumber utama)
    prisma.siswa.groupBy({
      by: ['jkelamin'],
      where: filterSiswa,
      _count: { _all: true },
      orderBy: undefined,
    }),

    // 6: baris dengan IPK (histogram & kategori) — R33: dedup per peserta.
    prisma.beasiswa.findMany({
      where: { AND: [{ ipk: { not: null } }, filterBeasiswa] } as Prisma.BeasiswaWhereInput,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        ipk: true,
      },
    }),

    // 7: baris untuk klasifikasi keberlanjutan — R33: dedup per peserta.
    // Kolom `hasil_evaluasi` & `keterangan` ikut diambil karena jejak
    // EVALUASI berada di sana (bukan di `catatan_status_siswa`) — lihat
    // `kategoriKeberlanjutan`.
    prisma.beasiswa.findMany({
      where: filterBeasiswa,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        status_siswa: true,
        status_beasiswa: true,
        catatan_status_siswa: true,
        catatan_evaluasi_transkrip_khs: true,
        hasil_evaluasi: true,
        keterangan: true,
        tanggal_lulus: true,
      },
    }),

    // 8: baris dengan status kelulusan tepat waktu — R33: dedup per peserta.
    prisma.beasiswa.findMany({
      where: {
        AND: [{ kelulusan_tepat_waktu: { not: null } }, filterBeasiswa],
      } as Prisma.BeasiswaWhereInput,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        kelulusan_tepat_waktu: true,
      },
    }),

    // 9: distinct universitas pada cakupan ini — R33: dedup per peserta.
    prisma.beasiswa.findMany({
      where: filterBeasiswa,
      select: {
        id: true,
        siswa_id: true,
        tahun_akhir_beasiswa: true,
        tahun_dimulai_beasiswa: true,
        universitas: true,
      },
    }),
  ]);

  // ── KPI ──────────────────────────────────────────────────────────────────
  //
  // R33: SELURUH panel demografi dihitung per PESERTA UNIK (`siswa_id`),
  // memakai record studi terbaru. `totalBaris` tetap dilaporkan di KPI
  // sebagai catatan satuan (jumlah baris beasiswa apa adanya).

  const dedupNegara = pilihBarisTerbaru(barisNegara);
  const dedupKabkota = pilihBarisTerbaru(barisKabkota);
  const dedupJenjang = pilihBarisTerbaru(barisJenjang);
  const dedupIpk = pilihBarisTerbaru(barisIpk);
  const dedupKeberlanjutan = pilihBarisTerbaru(barisKeberlanjutan);
  const dedupTepatWaktu = pilihBarisTerbaru(barisTepatWaktu);
  const dedupUniversitas = pilihBarisTerbaru(barisUniversitas);

  const setNegara = new Set<string>();
  const setProvinsi = new Set<string>();
  const setKabkota = new Set<string>();
  const setUniversitas = new Set<string>();

  for (const row of dedupNegara) {
    if (row.negara) setNegara.add(row.negara);
  }
  for (const row of dedupKabkota) {
    if (row.siswa.kabkota) setKabkota.add(kunciKabkota(row.siswa.kabkota));
    if (row.siswa.provinsi) setProvinsi.add(normalisasiProvinsi(row.siswa.provinsi));
  }
  for (const row of dedupUniversitas) {
    if (row.universitas) setUniversitas.add(row.universitas);
  }

  const pertumbuhan = await hitungPertumbuhan(params, user);

  const kpi: DemografiKpi = {
    penerimaBeasiswa: totalSiswa,
    barisBeasiswa: totalBaris,
    negaraTujuan: setNegara.size,
    universitas: setUniversitas.size,
    provinsiAsal: setProvinsi.size,
    asalDaerah: setKabkota.size,
    pertumbuhanTahun: pertumbuhan,
  };

  // ── Peta Negara ───────────────────────────────────────────────────────────

  const petaNegaraMap = new Map<string, number>();
  for (const row of dedupNegara) {
    if (!row.negara) continue;
    petaNegaraMap.set(row.negara, (petaNegaraMap.get(row.negara) ?? 0) + 1);
  }
  const totalNegara = [...petaNegaraMap.values()].reduce((a, b) => a + b, 0);
  const petaNegaraDaftar: SebaranNegara[] = [...petaNegaraMap.entries()]
    .map(([nama, total]) => ({
      nama,
      namaGeo: aliasNegara(nama),
      total,
      porsi: totalNegara > 0 ? satuDesimal((total / totalNegara) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // ── Peta Kabkota ──────────────────────────────────────────────────────────

  // Gabungkan "Kabupaten Jayapura" + "Jayapura" (keduanya regency) jadi satu
  // wilayah; "Kota Jayapura" tetap terpisah (kota ≠ regency).
  const petaKabkotaMap = new Map<
    string,
    { provinsi: string; total: number; contohMentah: string }
  >();
  for (const row of dedupKabkota) {
    if (!row.siswa.kabkota) continue;
    const kunci = kunciKabkota(row.siswa.kabkota);
    if (!kunci) continue;
    const provinsi = normalisasiProvinsi(row.siswa.provinsi) || '(Tidak Diisi)';
    const entri = petaKabkotaMap.get(kunci);
    if (entri) {
      entri.total += 1;
    } else {
      petaKabkotaMap.set(kunci, {
        provinsi,
        total: 1,
        contohMentah: row.siswa.kabkota,
      });
    }
  }
  const totalKabkota = [...petaKabkotaMap.values()].reduce((a, b) => a + b.total, 0);
  const petaKabkotaDaftar: SebaranKabkota[] = [...petaKabkotaMap.entries()]
    .map(([kunci, { provinsi, total, contohMentah }]) => ({
      nama: labelKabkotaDariKunci(kunci, contohMentah),
      namaGeo: kunci,
      provinsi,
      total,
      porsi: totalKabkota > 0 ? satuDesimal((total / totalKabkota) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // ── Per Jenjang ───────────────────────────────────────────────────────────

  // R33: dihitung dari baris yang sudah didedup per peserta — satu peserta
  // dihitung sekali pada jenjang studi terbarunya.
  const petaJenjangMap = new Map<string, number>();
  for (const row of dedupJenjang) {
    const label = row.jenjang_pendidikan ?? '(Tidak Diisi)';
    petaJenjangMap.set(label, (petaJenjangMap.get(label) ?? 0) + 1);
  }
  const totalJenjang = [...petaJenjangMap.values()].reduce((a, b) => a + b, 0);
  const perJenjang: SebaranItem[] = [...petaJenjangMap.entries()]
    .map(([label, total]) => ({
      label,
      total,
      porsi: totalJenjang > 0 ? satuDesimal((total / totalJenjang) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // ── Per Gender ────────────────────────────────────────────────────────────
  //
  // R33: basis peserta unik (groupBy pada `siswa`, bukan baris). Peserta
  // tanpa `jkelamin` tetap ditampilkan sebagai "Belum Terdata" — kalau
  // disembunyikan, porsi Pria/Wanita dihitung atas basis yang salah dan
  // pembaca mengira gender sudah lengkap.

  const perGender: SebaranItem[] = barisGender
    .filter((r) => r.jkelamin)
    .map((row) => ({
      label: row.jkelamin ?? '(Tidak Diisi)',
      total: jumlahBaris(row._count),
      porsi:
        totalSiswa > 0
          ? satuDesimal((jumlahBaris(row._count) / totalSiswa) * 100)
          : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // Peserta tanpa gender tercatat — dilaporkan jujur, bukan disembunyikan.
  const totalGenderTerisi = perGender.reduce((a, r) => a + r.total, 0);
  const genderBelumTerdata = Math.max(0, totalSiswa - totalGenderTerisi);
  if (genderBelumTerdata > 0) {
    perGender.push({
      label: 'Belum Terdata',
      total: genderBelumTerdata,
      porsi: totalSiswa > 0 ? satuDesimal((genderBelumTerdata / totalSiswa) * 100) : 0,
    });
  }

  // ── Per Provinsi ─────────────────────────────────────────────────────────

  const petaProvinsiMap = new Map<string, number>();
  for (const row of dedupKabkota) {
    const nama = normalisasiProvinsi(row.siswa.provinsi) || '(Tidak Diisi)';
    petaProvinsiMap.set(nama, (petaProvinsiMap.get(nama) ?? 0) + 1);
  }
  const totalProvinsi = [...petaProvinsiMap.values()].reduce((a, b) => a + b, 0);
  const perProvinsi: SebaranItem[] = [...petaProvinsiMap.entries()]
    .map(([label, total]) => ({
      label,
      total,
      porsi:
        totalProvinsi > 0 ? satuDesimal((total / totalProvinsi) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // ── IPK ──────────────────────────────────────────────────────────────────
  //
  // R33: satu peserta dihitung sekali (IPK studi terbaru). Peserta yang tak
  // punya IPK = total peserta unik dikurangi peserta ber-IPK.

  const ipkTotal = dedupIpk.length;
  const nilaiIpk = dedupIpk.map((row) => keNumber(row.ipk));
  const ipkRata = ipkTotal > 0 ? nilaiIpk.reduce((a, b) => a + b, 0) / ipkTotal : 0;

  // Simpangan baku (populasi) — dipakai kurva bell di client.
  const ipkSimpangan =
    ipkTotal > 0
      ? Math.sqrt(
          nilaiIpk.reduce((acc, v) => acc + (v - ipkRata) ** 2, 0) / ipkTotal,
        )
      : 0;

  // Histogram
  const histogramHitung = new Array<number>(HISTOGRAM_BINS.length).fill(0);
  for (const ipk of nilaiIpk) {
    let masuk = false;
    for (let i = 0; i < HISTOGRAM_BINS.length; i++) {
      const { min, maks } = HISTOGRAM_BINS[i];
      if (ipk >= min && ipk < maks) {
        histogramHitung[i] += 1;
        masuk = true;
        break;
      }
    }
    // Nilai tepat 4.0 → masuk bin terakhir (bin terakhir punya batas atas
    // eksklusif 4.0, jadi 4.0 tak tertangkap loop di atas).
    if (!masuk && ipk >= 3.5) histogramHitung[HISTOGRAM_BINS.length - 1] += 1;
  }
  const histogram: HistogramBin[] = HISTOGRAM_BINS.map((bin, i) => ({
    batas: bin.batas,
    min: bin.min,
    maks: bin.maks,
    total: histogramHitung[i],
  }));

  // Kategori IPK
  const kategoriIpkHitung = new Map<KategoriIpk, number>();
  for (const ipk of nilaiIpk) {
    const kat = kategoriIpk(ipk);
    kategoriIpkHitung.set(kat, (kategoriIpkHitung.get(kat) ?? 0) + 1);
  }
  const kategoriIpkItems: SebaranItem[] = (
    ['Sangat Memuaskan', 'Memuaskan', 'Cukup', 'Perlu Perhatian'] as KategoriIpk[]
  ).map((label) => {
    const total = kategoriIpkHitung.get(label) ?? 0;
    return {
      label,
      total,
      porsi: ipkTotal > 0 ? satuDesimal((total / ipkTotal) * 100) : 0,
    };
  });

  const ipk: DemografiIpk = {
    total: ipkTotal,
    rerata: ipkTotal > 0 ? Math.round(ipkRata * 100) / 100 : null,
    simpangan: ipkTotal > 0 ? Math.round(ipkSimpangan * 1000) / 1000 : null,
    histogram,
    kategori: kategoriIpkItems,
    // Peserta tanpa IPK pada cakupan ini — baris "Kosong / -" di panel.
    tanpaIpk: Math.max(0, totalSiswa - ipkTotal),
  };

  // ── Keberlanjutan ─────────────────────────────────────────────────────────

  const keberlanjutanMap = new Map<KategoriKeberlanjutan, number>();
  for (const row of dedupKeberlanjutan) {
    const kat = kategoriKeberlanjutan(row);
    keberlanjutanMap.set(kat, (keberlanjutanMap.get(kat) ?? 0) + 1);
  }

  const totalKeberlanjutan = [...keberlanjutanMap.values()].reduce((a, b) => a + b, 0);
  const keberlanjutanKategori: SebaranItem[] = (
    [
      'Cuti/Penangguhan',
      'Perpanjangan/Evaluasi',
      'Wisuda/Lulus',
      'Aktif Studi',
      'Belum Terdata',
    ] as KategoriKeberlanjutan[]
  ).map((label) => {
    const total = keberlanjutanMap.get(label) ?? 0;
    return {
      label,
      total,
      porsi:
        totalKeberlanjutan > 0
          ? satuDesimal((total / totalKeberlanjutan) * 100)
          : 0,
    };
  });

  // Kelulusan tepat waktu — kolom enum dipakai langsung (lihat catatan di
  // header file: enum ≠ durasi tahun, jadi tak boleh dihitung ulang).
  let tepatWaktuYa = 0;
  let tepatWaktuTidak = 0;
  for (const row of dedupTepatWaktu) {
    if (row.kelulusan_tepat_waktu === 'Ya') tepatWaktuYa += 1;
    else if (row.kelulusan_tepat_waktu === 'Tidak') tepatWaktuTidak += 1;
  }
  const totalTepatWaktu = tepatWaktuYa + tepatWaktuTidak;
  const tepatWaktu: TepatWaktu = {
    ya: tepatWaktuYa,
    tidak: tepatWaktuTidak,
    // R33: basis = peserta unik, bukan baris.
    belum: totalSiswa - totalTepatWaktu,
    persen:
      totalTepatWaktu > 0
        ? Math.round((tepatWaktuYa / totalTepatWaktu) * 100)
        : 0,
  };

  const keberlanjutan: DemografiKeberlanjutan = {
    total: totalKeberlanjutan,
    kategori: keberlanjutanKategori,
    tepatWaktu,
  };

  // ── Opsi filter ──────────────────────────────────────────────────────────

  const opsi = await hitungOpsiFilter(params, user);

  return {
    kpi,
    petaNegara: { total: totalNegara, daftar: petaNegaraDaftar },
    petaKabkota: { total: totalKabkota, daftar: petaKabkotaDaftar },
    perJenjang,
    perGender,
    perProvinsi,
    ipk,
    keberlanjutan,
    basis: {
      penerima: 'siswa',
      jenjang: 'siswa',
      negara: 'siswa',
      gender: 'siswa',
      provinsi: 'siswa',
      ipk: 'siswa',
      keberlanjutan: 'siswa',
    },
    opsi,
  };
}
