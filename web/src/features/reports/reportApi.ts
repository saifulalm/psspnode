import { apiDelete, apiGet, apiPatch, apiPost } from '../../api/client';
import type {
  FilterReport,
  HasilPivot,
  KonfigurasiReport,
  MetrikReport,
  ReportTersimpan,
  SkemaDataset,
  SortReport,
} from './reportData';

/**
 * Klien API Report Center (R26).
 *
 * Semua endpoint memakai nama field Prisma — bukan nama kolom fisik.
 * Contoh: `realisasi_biayahidup` (bukan `Realisasi_Biaya_Hidup`).
 */

/** Body query pivot. */
export interface BodyQuery {
  dataset: string;
  dimensi: string[];
  kolom: string[];
  metrik: MetrikReport[];
  filter: FilterReport[];
  sort?: SortReport;
  limit?: number;
}

/** Hasil endpoint nilai unik. */
export interface HasilNilai {
  field: string;
  nilai: string[];
  terpotong: boolean;
}

/**
 * Ambil skema 6 dataset untuk builder.
 */
export async function ambilSkemaDataset(): Promise<SkemaDataset[]> {
  const hasil = await apiGet<SkemaDataset[]>('/api/reports/datasets');
  return hasil.data;
}

/**
 * Ambil nilai unik satu field (dalam row-scope user).
 *
 * @param dataset Kunci dataset.
 * @param field   Nama field Prisma.
 */
export async function ambilNilaiField(
  dataset: string,
  field: string,
): Promise<HasilNilai> {
  const hasil = await apiGet<HasilNilai>(
    `/api/reports/nilai?dataset=${encodeURIComponent(dataset)}&field=${encodeURIComponent(field)}`,
  );
  return hasil.data;
}

/**
 * Jalankan pivot.
 *
 * @param body Body query.
 */
export async function jalankanQuery(body: BodyQuery): Promise<HasilPivot> {
  const hasil = await apiPost<HasilPivot>('/api/reports/query', body);
  return hasil.data;
}

/**
 * Daftar report tersimpan milik user.
 */
export async function ambilDaftarReport(): Promise<ReportTersimpan[]> {
  const hasil = await apiGet<ReportTersimpan[]>('/api/reports');
  return hasil.data;
}

/**
 * Simpan report baru.
 *
 * @param nama       Nama report.
 * @param dataset    Kunci dataset.
 * @param konfigurasi Konfigurasi pivot.
 */
export async function simpanReport(
  nama: string,
  dataset: string,
  konfigurasi: KonfigurasiReport,
): Promise<ReportTersimpan> {
  const hasil = await apiPost<ReportTersimpan>('/api/reports', {
    nama,
    dataset,
    konfigurasi,
  });
  return hasil.data;
}

/**
 * Ubah report tersimpan.
 *
 * @param id          Id report.
 * @param perubahan   Field yang diubah (nama / dataset / konfigurasi).
 */
export async function ubahReport(
  id: string,
  perubahan: {
    nama?: string;
    dataset?: string;
    konfigurasi?: KonfigurasiReport;
  },
): Promise<ReportTersimpan> {
  const hasil = await apiPatch<ReportTersimpan>(`/api/reports/${id}`, perubahan);
  return hasil.data;
}

/**
 * Hapus report tersimpan (soft delete).
 *
 * @param id Id report.
 */
export async function hapusReport(id: string): Promise<void> {
  await apiDelete(`/api/reports/${id}`);
}

/**
 * Duplikasi report tersimpan.
 *
 * @param id     Id report sumber.
 * @param nama   Nama baru (opsional — default "nama (salinan)").
 */
export async function duplikasiReport(
  id: string,
  nama?: string,
): Promise<ReportTersimpan> {
  const hasil = await apiPost<ReportTersimpan>(
    `/api/reports/${id}/duplikat`,
    nama ? { nama } : {},
  );
  return hasil.data;
}
