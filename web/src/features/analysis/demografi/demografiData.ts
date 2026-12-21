/**
 * Bentuk payload "dashboard demografi" (R25).
 *
 * HARUS sama dengan `DashboardDemografi` di
 * `server/src/services/dashboard.demografi.service.ts` — satu sumber
 * kebenaran di dua sisi: server yang menulis, web yang membaca.
 */

/** Satu baris sebaran (label + jumlah + porsi). */
export interface SebaranItem {
  label: string;
  total: number;
  /** Porsi terhadap total baris pada dimensi tersebut (persen, 1 desimal). */
  porsi: number;
}

/**
 * Satu entri sebaran negara (peta global).
 *
 * PENTING: entri ini TIDAK punya `label` — server mengirim `nama` untuk
 * negara & kabupaten/kota (bukan `label` seperti dimensi biasa). Kalau
 * `label` dideklarasikan di sini, tipe tak cocok dengan server dan
 * `item.label` jadi `undefined` saat runtime (mis. saat menyusun grafik
 * PDF ⇒ crash "Cannot read properties of undefined (reading 'split')").
 */
export interface SebaranNegara {
  /** Nama negara apa adanya di database. */
  nama: string;
  /** Nama di GeoJSON, atau null bila tak punya pasangan. */
  namaGeo: string | null;
  total: number;
  porsi: number;
}

/** Satu entri sebaran kabupaten/kota (peta asal). */
export interface SebaranKabkota {
  /** Nama kanonik untuk tampilan, mis. "Kabupaten Jayapura". */
  nama: string;
  /** Nama polos untuk lookup asset peta. */
  namaGeo: string | null;
  /** Provinsi pemilik (label kanonik). */
  provinsi: string;
  total: number;
  porsi: number;
}

/** Pertumbuhan tahunan — angka absolut + delta (bukan persentase). */
export interface PertumbuhanTahun {
  tahun: number;
  nilai: number;
  sebelum: number;
  delta: number;
}

/** KPI ringkasan dashboard. */
export interface DemografiKpi {
  /** Peserta unik (bukan baris beasiswa). */
  penerimaBeasiswa: number;
  /** Jumlah baris beasiswa pada cakupan ini. */
  barisBeasiswa: number;
  negaraTujuan: number;
  universitas: number;
  provinsiAsal: number;
  asalDaerah: number;
  pertumbuhanTahun: PertumbuhanTahun | null;
}

/** Satu bin histogram IPK. */
export interface HistogramBin {
  /** Label batas bawah bin, mis. "3,5". */
  batas: string;
  min: number;
  maks: number;
  total: number;
}

/** Agregat IPK. */
export interface DemografiIpk {
  /** Jumlah peserta yang punya IPK (sudah dedup per `siswa_id`). */
  total: number;
  rerata: number | null;
  /** Simpangan baku — dipakai kurva bell. */
  simpangan: number | null;
  histogram: HistogramBin[];
  kategori: SebaranItem[];
  /**
   * Peserta tanpa data IPK (R33) — baris "Kosong / -" pada tabel rentang
   * GPA, supaya total tabel = jumlah peserta.
   */
  tanpaIpk: number;
}

/** Status kelulusan tepat waktu. */
export interface TepatWaktu {
  ya: number;
  tidak: number;
  belum: number;
  /** Persen tepat waktu dari yang sudah punya status. */
  persen: number;
}

/** Agregat keberlanjutan. */
export interface DemografiKeberlanjutan {
  total: number;
  kategori: SebaranItem[];
  tepatWaktu: TepatWaktu;
}

/** Basis hitungan tiap panel — supaya UI bisa menyebut satuan dengan jujur. */
export interface BasisDemografi {
  penerima: 'siswa';
  /** R33: semua panel kini per peserta unik (`siswa_id`). */
  jenjang: 'siswa';
  negara: 'siswa';
  gender: 'siswa';
  provinsi: 'siswa';
  ipk: 'siswa';
  keberlanjutan: 'siswa';
}

/** Label kategori IPK (4 tingkat). */
export type KategoriIpk =
  | 'Sangat Memuaskan'
  | 'Memuaskan'
  | 'Cukup'
  | 'Perlu Perhatian';

/** Opsi filter — dihitung server dalam row-scope, tanpa filter itu sendiri. */
export interface OpsiFilter {
  program: string[];
  tahunAngkatan: number[];
  jenjang: string[];
  negara: string[];
  provinsi: string[];
  kabkota: string[];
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
  opsi: OpsiFilter;
}

// ─── Filter ──────────────────────────────────────────────────────────────────

/** Filter aktif halaman dashboard demografi. */
export interface FilterDemografi {
  program_beasiswa?: string;
  tahun_angkatan?: number;
  jenjang_pendidikan?: string;
  negara?: string;
  provinsi?: string;
  kabkota?: string;
  status_siswa?: string;
  gender?: 'Pria' | 'Wanita';
}

/** Filter kosong — semua dimensi tak dibatasi. */
export const FILTER_AWAL: FilterDemografi = {};

/**
 * Bangun query string dari filter aktif.
 *
 * Hanya dimensi yang terisi yang ikut — supaya URL tetap pendek dan
 * `useQuery` tak melakukan fetch ulang saat filter tak berubah.
 */
export function kunciFilterDemografi(filter: FilterDemografi): string {
  const params = new URLSearchParams();
  for (const [kunci, nilai] of Object.entries(filter)) {
    if (nilai === undefined || nilai === null || nilai === '') continue;
    params.set(kunci, String(nilai));
  }
  return params.toString();
}
