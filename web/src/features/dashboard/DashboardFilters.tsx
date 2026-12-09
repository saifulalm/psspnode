/**
 * Tipe & konstanta filter dashboard.
 *
 * Komponen kontrolnya pindah ke `FilterBar` modern
 * (`components/modern/FilterBar.tsx`) pada ronde R11 — file ini hanya
 * mempertahankan kontrak tipe yang dipakai `DashboardPage` dan
 * `DrilldownTable`.
 */

/**
 * State filter dashboard.
 *
 * Mewarisi `Record<string, string>` agar bisa langsung dipakai sebagai
 * `value` pada `FilterBar` (yang bekerja dengan kunci bebas) — kunci
 * di bawah tetap menjadi kontrak nominal yang dibaca `DrilldownTable`.
 */
export interface DashboardFilterState extends Record<string, string> {
  /** Filter provinsi (string kosong = semua). */
  provinsi: string;
  /** Filter status siswa. */
  statusSiswa: string;
  /** Filter status beasiswa. */
  statusBeasiswa: string;
  /** Filter jenjang pendidikan. */
  jenjang: string;
}

/** Nilai default filter — semua kosong (tanpa filter). */
export const FILTER_KOSONG: DashboardFilterState = {
  provinsi: '',
  statusSiswa: '',
  statusBeasiswa: '',
  jenjang: '',
};
