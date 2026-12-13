/**
 * Bentuk payload "lembar provinsi" — satu request berisi seluruh angka satu
 * provinsi (KPI, sebaran, tren, kelengkapan).
 *
 * Bentuk ini HARUS sama dengan `LembarProvinsi` di
 * `server/src/services/analysis.provinsi.service.ts` — satu sumber kebenaran
 * di dua sisi: server yang menulis, web yang membaca.
 */

/** Satu baris sebaran (label + jumlah + porsi). */
export interface Sebaran {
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
  terisi: number;
  total: number;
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
 * Sebaran per jenjang.
 *
 * Bentuknya berbeda dari `Sebaran` karena server memakai kunci `jenjang`
 * (bukan `label`) untuk dimensi ini — sama dengan `SebaranProvinsiJenjang` di server.
 */
export interface SebaranJenjang {
  jenjang: string;
  total: number;
  porsi: number;
}

/** Analisis kelanjutan studi antar jenjang. */
export interface Kelanjutan {
  totalMahasiswa: number;
  totalLanjut: number;
  persenLanjut: number;
  transisi: { dari: string; ke: string; total: number }[];
  perJenjang: { jenjang: string; total: number; lanjut: number }[];
}

/**
 * Mode lembar.
 *
 * - `semua` = ringkasan lintas provinsi (D7).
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
  perKabkota: Sebaran[];
  perKampus: Sebaran[];
  perJurusan: Sebaran[];
  perGender: Sebaran[];
  perStatusSiswa: Sebaran[];
  perStatusBeasiswa: Sebaran[];
  perNegara: Sebaran[];
  perJenjang: SebaranJenjang[];
  perProgram: Sebaran[];
  trenBulanan: { bulan: string; total: number }[];
  kelanjutan: Kelanjutan;
  kelengkapan: KelengkapanProvinsi;
}

/**
 * Filter yang bisa mempersempit lembar provinsi.
 *
 * Semua filter bersifat AND dan hanya mempersempit — tak pernah memperluas
 * akses. Row-scope ditegakkan di server (service layer), bukan di UI.
 */
export interface FilterLembar {
  provinsi: string;
  mode: ModeLembar;
  status_siswa: string;
  status_beasiswa: string;
  jenjang_pendidikan: string;
  negara: string;
  kabkota: string;
  kampus: string;
  jurusan: string;
  gender: string;
  program: string;
}

/** Filter kosong — dipakai sebagai keadaan awal & tombol reset. */
export const FILTER_AWAL: FilterLembar = {
  provinsi: '',
  mode: 'provinsi',
  status_siswa: '',
  status_beasiswa: '',
  jenjang_pendidikan: '',
  negara: '',
  kabkota: '',
  kampus: '',
  jurusan: '',
  gender: '',
  program: '',
};

/** Dimensi drill-down yang bisa dibuka rinciannya. */
export type DimensiLembar =
  | 'kabkota'
  | 'kampus'
  | 'jurusan'
  | 'gender'
  | 'program'
  | 'status_siswa'
  | 'status_beasiswa'
  | 'jenjang'
  | 'negara'
  | 'provinsi';

/**
 * Bangun query string dari filter.
 *
 * Filter kosong dibuang supaya URL tetap bersih dan query key react-query
 * stabil (filter kosong ≠ filter tak ada).
 *
 * @param filter Filter aktif.
 */
export function kunciFilterLembar(filter: FilterLembar): string {
  const bagian = Object.entries(filter).filter(([, nilai]) => nilai !== '');
  return bagian.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}
