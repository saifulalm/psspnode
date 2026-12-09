import { statSync } from 'node:fs';
import { resolveUploadRelativePath } from './upload.service';

/**
 * Pemeriksa keberadaan berkas arsip di disk.
 *
 * Kolom arsip menyimpan beberapa bentuk nilai:
 * - nama berkas / path legacy (`uploads/files/…`) — dicek ke disk,
 * - URL absolut (panduan kurikulum sering berupa tautan katalog kampus),
 * - beberapa berkas sekaligus yang dipisah koma (surat sponsor).
 *
 * Halaman arsip membutuhkan tiga keadaan itu supaya staf tahu mana yang bisa
 * dibuka, mana tautan eksternal, dan mana yang datanya ada tetapi berkasnya
 * tidak ikut termigrasi dari server lama.
 *
 * Hasil `statSync` di-cache singkat (30 detik) karena satu halaman daftar
 * memeriksa ratusan berkas sekaligus.
 */

/** Keadaan satu tautan berkas arsip. */
export type StatusBerkas = 'tersedia' | 'eksternal' | 'hilang' | 'kosong' | 'sebagian';

/**
 * Folder unggahan yang benar-benar dilayani `GET /api/uploads/:filename`.
 *
 * Arsip legacy juga menyimpan berkas di `filename/` dan `dokumen/`, tetapi
 * kedua folder itu tidak disajikan endpoint unduh — berkas di sana dihitung
 * "hilang" agar staf tidak menekan tautan yang berakhir 404.
 */
const FOLDER_BERKAS = ['files', 'photos'] as const;

/** Lama cache hasil pemeriksaan disk. */
const TTL_CACHE_MS = 30_000;

interface InfoBerkas {
  ada: boolean;
  ukuran: number;
  sampai: number;
}

const cacheBerkas = new Map<string, InfoBerkas>();

/** Nama berkas polos dari sebuah nilai path/URL. */
export function namaBerkasSaja(nilai: string | null | undefined): string {
  if (!nilai) return '';
  const tanpaQuery = nilai.split(/[?#]/)[0] ?? '';
  const bagian = tanpaQuery.split(/[\\/]/).filter(Boolean);
  return bagian.length ? (bagian[bagian.length - 1] as string) : '';
}

function cariDiDisk(nama: string): { ada: boolean; ukuran: number } {
  for (const folder of FOLDER_BERKAS) {
    const target = resolveUploadRelativePath(`uploads/${folder}/${nama}`);
    if (!target) continue;
    try {
      const info = statSync(target);
      if (info.isFile()) return { ada: true, ukuran: info.size };
    } catch {
      // Berkas tidak ada di folder ini — periksa folder berikutnya.
    }
  }
  return { ada: false, ukuran: 0 };
}

/**
 * Keberadaan + ukuran satu berkas di folder unggahan.
 *
 * Hanya folder yang dilayani endpoint unduh (`files/`, `photos/`) yang
 * diperiksa. Hasilnya di-cache 30 detik.
 */
export function infoBerkas(nama: string): { ada: boolean; ukuran: number } {
  if (!nama) return { ada: false, ukuran: 0 };

  const sekarang = Date.now();
  const tersimpan = cacheBerkas.get(nama);
  if (tersimpan && tersimpan.sampai > sekarang) {
    return { ada: tersimpan.ada, ukuran: tersimpan.ukuran };
  }

  const hasil = cariDiDisk(nama);
  cacheBerkas.set(nama, { ...hasil, sampai: sekarang + TTL_CACHE_MS });
  return hasil;
}

/** Apakah nama berkas ada di salah satu folder unggahan. */
export function berkasTersimpanDiDisk(nama: string): boolean {
  return infoBerkas(nama).ada;
}

/** Satu berkas di dalam sebuah tautan arsip. */
export interface BerkasArsip {
  /** Nilai mentah untuk membentuk URL: nama berkas, path, atau URL. */
  nilai: string;
  /** Nama pendek untuk ditampilkan. */
  nama: string;
  /** Keadaan berkas: ada di disk, tautan eksternal, atau hilang. */
  status: 'tersedia' | 'eksternal' | 'hilang';
}

/** Satu kolom arsip yang ditampilkan sebagai baris "Tautan Berkas". */
export interface TautanArsip {
  /** Nama kolom di tabel `dokumen`. */
  field: string;
  /** Label manusiawi untuk baris berkas. */
  label: string;
  /** Kelompok tampilan: identitas, akademik, atau keuangan. */
  kelompok: 'identitas' | 'akademik' | 'keuangan';
  /** Nilai mentah dari database (bisa berisi beberapa berkas). */
  nilai: string | null;
  /** Status gabungan seluruh berkas di kolom ini. */
  status: StatusBerkas;
  /** Berkas yang tersimpan di kolom ini. */
  berkas: BerkasArsip[];
}

/** Pecah nilai kolom menjadi daftar berkas (koma / baris baru). */
export function pecahNilaiBerkas(nilai: string | null): BerkasArsip[] {
  if (!nilai) return [];

  return nilai
    .split(/[\n,;]+/)
    .map((bagian) => bagian.trim())
    .filter(Boolean)
    .map((bagian) => {
      if (/^https?:\/\//i.test(bagian)) {
        return { nilai: bagian, nama: namaBerkasSaja(bagian) || bagian, status: 'eksternal' as const };
      }
      return {
        nilai: bagian,
        nama: namaBerkasSaja(bagian) || bagian,
        status: berkasTersimpanDiDisk(namaBerkasSaja(bagian))
          ? ('tersedia' as const)
          : ('hilang' as const),
      };
    });
}

/** Status gabungan beberapa berkas dalam satu kolom. */
export function statusGabungan(berkas: BerkasArsip[]): StatusBerkas {
  if (berkas.length === 0) return 'kosong';
  const semua = berkas.map((item) => item.status);
  if (semua.every((status) => status === 'tersedia')) return 'tersedia';
  if (semua.every((status) => status === 'eksternal')) return 'eksternal';
  if (semua.every((status) => status === 'hilang')) return 'hilang';
  return 'sebagian';
}

/** Kolom arsip beserta label dan kelompoknya. */
export const BERKAS_ARSIP: {
  field: string;
  label: string;
  kelompok: TautanArsip['kelompok'];
  /** Ikut dihitung dalam kelengkapan berkas wajib. */
  wajib: boolean;
}[] = [
  { field: 'ktp', label: 'KTP', kelompok: 'identitas', wajib: true },
  { field: 'ferpa', label: 'FERPA', kelompok: 'identitas', wajib: true },
  { field: 'i20', label: 'I-20', kelompok: 'identitas', wajib: true },
  { field: 'passport', label: 'Passport', kelompok: 'identitas', wajib: true },
  { field: 'visa', label: 'Visa', kelompok: 'identitas', wajib: true },
  { field: 'surat_sponsor', label: 'Surat Sponsor', kelompok: 'identitas', wajib: true },
  { field: 'panduan_kurikulum', label: 'Panduan Kurikulum', kelompok: 'akademik', wajib: true },
  { field: 'link_transkrip', label: 'Transkrip', kelompok: 'akademik', wajib: true },
  { field: 'link_invoice', label: 'Invoice', kelompok: 'keuangan', wajib: true },
];

/** Keadaan kelengkapan satu baris arsip. */
export interface KelengkapanArsip {
  siap: number;
  sebagian: number;
  hilang: number;
  belum: number;
  total: number;
  /** Persentase 0–100 dari berkas wajib yang siap dibuka. */
  persen: number;
}

/** Susun daftar tautan arsip (dengan status disk) dari satu baris. */
export function tautanArsipBaris(row: Record<string, unknown>): TautanArsip[] {
  return BERKAS_ARSIP.map((item) => {
    const nilaiMentah = row[item.field];
    const nilai =
      nilaiMentah === null || nilaiMentah === undefined
        ? null
        : String(nilaiMentah).trim() || null;
    const berkas = pecahNilaiBerkas(nilai);
    return {
      field: item.field,
      label: item.label,
      kelompok: item.kelompok,
      nilai,
      status: statusGabungan(berkas),
      berkas,
    };
  });
}

/** Hitung kelengkapan dari daftar tautan yang sudah diperiksa. */
export function ringkasKelengkapan(tautan: TautanArsip[]): KelengkapanArsip {
  const wajib = tautan.filter(
    (item) => BERKAS_ARSIP.find((k) => k.field === item.field)?.wajib,
  );
  const total = wajib.length;
  const siap = wajib.filter(
    (item) => item.status === 'tersedia' || item.status === 'eksternal',
  ).length;
  const sebagian = wajib.filter((item) => item.status === 'sebagian').length;
  const hilang = wajib.filter((item) => item.status === 'hilang').length;
  const belum = total - siap - sebagian - hilang;

  return {
    siap,
    sebagian,
    hilang,
    belum,
    total,
    persen: total === 0 ? 0 : Math.round((siap / total) * 100),
  };
}

/** Tambahkan `berkas` + `kelengkapan` ke satu baris arsip. */
export function lengkapiBarisArsip<T extends Record<string, unknown>>(
  row: T,
): T & { berkas: TautanArsip[]; kelengkapan: KelengkapanArsip } {
  const berkas = tautanArsipBaris(row);
  return { ...row, berkas, kelengkapan: ringkasKelengkapan(berkas) };
}

/** Nama berkas satu baris unggahan (`dokumen_upload`). */
export function namaUnggahan(row: {
  filename: string | null;
  file_path: string | null;
}): string {
  return row.filename?.trim() || namaBerkasSaja(row.file_path);
}

/** Apakah berkas satu unggahan (`dokumen_upload`) ada di disk. */
export function unggahanAdaDiDisk(row: {
  filename: string | null;
  file_path: string | null;
}): boolean {
  return berkasTersimpanDiDisk(namaUnggahan(row));
}
