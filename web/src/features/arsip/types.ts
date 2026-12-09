/** Bentuk data arsip dari API — cermin `server/src/services/berkas-arsip.service.ts`. */

/** Keadaan satu baris berkas arsip. */
export type StatusBerkas = 'tersedia' | 'eksternal' | 'hilang' | 'kosong' | 'sebagian';

/** Satu berkas di dalam sebuah tautan arsip. */
export interface BerkasTautan {
  /** Nilai mentah untuk membentuk URL: nama berkas, path, atau URL. */
  nilai: string;
  /** Nama pendek untuk ditampilkan. */
  nama: string;
  /** Keadaan berkas di server. */
  status: 'tersedia' | 'eksternal' | 'hilang';
}

/** Satu kolom arsip yang tampil sebagai baris "Tautan Berkas". */
export interface TautanArsip {
  field: string;
  label: string;
  kelompok: 'identitas' | 'akademik' | 'keuangan';
  nilai: string | null;
  status: StatusBerkas;
  berkas: BerkasTautan[];
}

/** Kelengkapan berkas wajib satu baris arsip. */
export interface KelengkapanArsip {
  siap: number;
  sebagian: number;
  hilang: number;
  belum: number;
  total: number;
  persen: number;
}

/** Ringkasan arsip dari `GET /api/dokumen/ringkasan`. */
export interface RingkasanArsip {
  total: number;
  siswa: number;
  transkripSiap: number;
  invoiceSiap: number;
  tahun: { nilai: string; total: number }[];
  jenjang: { nilai: string; total: number }[];
  provinsi: { nilai: string; total: number }[];
  statusTranskrip: { nilai: string; total: number }[];
  statusInvoice: { nilai: string; total: number }[];
}

/** Ringkasan unggahan dari `GET /api/dokumen-upload/ringkasan`. */
export interface RingkasanUnggahan {
  total: number;
  siswa: number;
  ukuran: number;
  hilang: number;
  terbaru: string | null;
  tipe: { id: number; nama: string; total: number }[];
  status: { nilai: string; total: number }[];
}

/** Baris arsip dari `GET /api/dokumen` (dengan status berkas hasil pemeriksaan disk). */
export interface ArsipBaris {  id: number | string;
  siswa_id: number | string;
  nama_siswa: string | null;
  nik: string | null;
  provinsi: string | null;
  tahun_akademik: string | null;
  /** Jenjang studi arsip ini: S1, S2, S3, D3, D4, Profesi, dan sebagainya. */
  jenjang: string | null;
  ktp: string | null;
  ferpa: string | null;
  i20: string | null;
  passport: string | null;
  visa: string | null;
  surat_sponsor: string | null;
  panduan_kurikulum: string | null;
  transkrip: string | null;
  link_transkrip: string | null;
  tanggal_transkrip: string | null;
  status_transkrip: string | null;
  invoice: string | null;
  link_invoice: string | null;
  tanggal_invoice: string | null;
  status_invoice: string | null;
  keterangan: string | null;
  dientry_oleh: string | null;
  created_at: string | null;
  berkas: TautanArsip[];
  kelengkapan: KelengkapanArsip;
  siswa?: {
    id: number | string;
    nama: string | null;
    nik: string | null;
    email: string | null;
    notelp: string | null;
    provinsi: string | null;
    kabkota: string | null;
    alamat?: string | null;
  } | null;
}
/** Baris unggahan dari `GET /api/dokumen-upload`. */
export interface UnggahanBaris {
  id: number | string;
  siswa_id: number | string | null;
  document_type_id: number | string | null;
  filename: string | null;
  original_filename?: string | null;
  file_path: string | null;
  file_type: string | null;
  file_size: number | string | null;
  tahun_akademik: string | number | null;
  semester: string | null;
  /** Jenjang studi berkas ini: S1, S2, S3, D3, D4, Profesi, dan sebagainya. */
  jenjang?: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  status: string | null;
  notes: string | null;
  dientry_oleh: string | null;
  created_at: string | null;
  updated_at?: string | null;
  nama_siswa?: string | null;
  /** Hasil pemeriksaan disk di server. */
  berkas_ada: boolean;
  siswa?: {
    id: number | string;
    nama: string | null;
    nik: string | null;
    email: string | null;
    notelp: string | null;
    provinsi: string | null;
    kabkota: string | null;
  } | null;
  dokumenTipe?: {
    id: number | string;
    nama_tipe: string | null;
    kode_tipe: string | null;
  } | null;
}

/** Pilihan filter dari `GET /api/dokumen-upload/options`. */
export interface OpsiUnggahan {
  tipe: { id: number; nama_tipe: string; kode_tipe: string }[];
  tahun_akademik: number[];
  semester: string[];
  jenjang: string[];
  status: string[];
}
