/**
 * Tipe payload Report Center (R26) — cermin server.
 *
 * Kontrak penting:
 * - `baris[].nilai` = label tiap dimensi baris (1–2 label).
 * - `baris[].sel[0][j]` = nilai metrik utama pada kolom ke-j; `null`
 *   berarti "tak ada baris" (BUKAN 0).
 * - `baris[].metrik[i]` = agregat metrik ke-i pada baris itu, tanpa
 *   pemecahan kolom.
 *
 * Client HANYA memformat angka — tak pernah menghitung ulang metrik.
 */

/** Klasifikasi field pada report. */
export type KlasifikasiField = 'dimensi' | 'metrik' | 'filter';

/** Tipe logis field. */
export type TipeLogisField =
  | 'teks'
  | 'angka'
  | 'tahun'
  | 'tanggal'
  | 'boolean'
  | 'enum';

/** Agregasi yang diizinkan. */
export type Agregat = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct';

/** Operator filter. */
export type OpFilter =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'in'
  | 'gte'
  | 'lte'
  | 'between'
  | 'isNull'
  | 'notNull';

/** Metadata satu field report. */
export interface FieldReport {
  /** Nama field Prisma (target). */
  field: string;
  /**
   * Alamat lengkap field — identitas API.
   *
   * Native: `ipk`. Naik: `siswa.provinsi`.
   * Anak: `siswa.pembayaran.total_invoice`. Katalog: `katalog.negara`.
   */
  alamat: string;
  /** Kunci tabel sumber (dataset / model katalog). */
  sumber: string;
  /** Label sumber Bahasa Indonesia. */
  sumberLabel: string;
  /** Label sumber Bahasa Inggris. */
  sumberLabelEn: string;
  /** Sisi relasi terhadap tabel sumber. */
  sisi: 'native' | 'naik' | 'anak' | 'katalog';
  kolom: string;
  klasifikasi: KlasifikasiField;
  tipe: TipeLogisField;
  label: string;
  labelEn: string;
  kunci?: string;
  agregat: Agregat[];
  viaRelasi?: boolean;
}

/** Skema satu dataset untuk builder. */
export interface SkemaDataset {
  kunci: string;
  label: string;
  labelEn: string;
  scope: string;
  basis: 'baris' | 'peserta';
  dimensi: FieldReport[];
  metrik: FieldReport[];
  filter: FieldReport[];
  geografi: string[];
}

/** Satu metrik pada query. */
export interface MetrikReport {
  field: string;
  agregat: Agregat;
}

/** Satu filter pada query. */
export interface FilterReport {
  field: string;
  op: OpFilter;
  value?: string | number | boolean | (string | number)[] | null;
}

/** Pengurutan pivot. */
export interface SortReport {
  field: string;
  arah: 'asc' | 'desc';
}

/** Meta kolom pivot. */
export interface KolomPivot {
  field: string;
  label: string;
  labelEn: string;
  kunci?: string;
  /** Nama tabel sumber (untuk field relasi). */
  sumber?: string;
  /** Label tabel sumber. */
  sumberLabel?: string;
  /** Label tabel sumber (EN). */
  sumberLabelEn?: string;
  /** Sisi relasi terhadap tabel sumber. */
  sisi?: 'native' | 'naik' | 'anak' | 'katalog';
  /**
   * Tipe logis field kolom.
   *
   * Kolom bertipe `tahun`/`tanggal` dipakai visual 4D waktu (R28) sebagai
   * sumbu waktu (animasi), bukan kategori biasa.
   */
  tipe?: TipeLogisField;
  nilai: string[];
}

/** Satu baris pivot. */
export interface BarisPivot {
  nilai: string[];
  sel: (number | null)[][];
  metrik: (number | null)[];
}

/** Meta metrik pivot. */
export interface MetrikPivot {
  field: string;
  label: string;
  labelEn: string;
  kunci?: string;
  sumber?: string;
  sumberLabel?: string;
  sumberLabelEn?: string;
  sisi?: 'native' | 'naik' | 'anak' | 'katalog';
  agregat: Agregat;
  satuan: string;
}

/** Hasil pivot dari server. */
export interface HasilPivot {
  dataset: string;
  kolom: KolomPivot[];
  baris: BarisPivot[];
  metrik: MetrikPivot[];
  total: number;
  basis: 'baris' | 'peserta';
  meta: {
    barisTersaring: number;
    barisDatar: number;
    terpotong: boolean;
    took: number;
  };
}

/** Konfigurasi report tersimpan. */
export interface KonfigurasiReport {
  dimensi: string[];
  kolom: string[];
  metrik: MetrikReport[];
  filter: FilterReport[];
  sort?: SortReport;
  chart?: JenisChart;
  limit?: number;
}

/** Report tersimpan. */
export interface ReportTersimpan {
  id: string;
  nama: string;
  dataset: string;
  konfigurasi: KonfigurasiReport;
  dibuat_at: string;
  diperbarui_at: string;
}

/** Jenis chart yang bisa dipilih. */
export type JenisChart =
  | 'bar3d'
  | 'waktu4d'
  | 'bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'treemap'
  | 'funnel'
  | 'heatmap'
  | 'peta';

/** Daftar jenis chart (urutan tampilan di builder). */
export const JENIS_CHART: JenisChart[] = [
  'bar3d',
  'waktu4d',
  'bar',
  'line',
  'area',
  'donut',
  'treemap',
  'funnel',
  'heatmap',
  'peta',
];

/**
 * Kunci unik filter (field + op + nilai).
 *
 * Dipakai `useMemo`/`useEffect` sebagai dependensi supaya daftar filter
 * tak memicu render berulang saat object baru dibuat tiap ketikan.
 *
 * @param filter Satu filter.
 */
export function kunciFilter(filter: FilterReport): string {
  const nilai = Array.isArray(filter.value)
    ? filter.value.join('|')
    : String(filter.value ?? '');
  return `${filter.field}:${filter.op}:${nilai}`;
}

/**
 * Kunci stabil untuk daftar filter.
 *
 * @param filter Daftar filter.
 */
export function kunciSemuaFilter(filter: FilterReport[]): string {
  return filter.map(kunciFilter).join('§');
}

/**
 * Formatter angka sesuai bahasa aktif.
 *
 * Client HANYA memformat — tak menghitung ulang metrik.
 *
 * @param nilai Angka (boleh null).
 * @param bahasa Bahasa aktif.
 * @param desimal Jumlah desimal (default 0).
 */
export function formatAngka(
  nilai: number | null | undefined,
  bahasa: 'id' | 'en',
  desimal = 0,
): string {
  if (nilai === null || nilai === undefined || !Number.isFinite(nilai)) return '—';
  return new Intl.NumberFormat(bahasa === 'en' ? 'en-GB' : 'id-ID', {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  }).format(nilai);
}

/**
 * Label field sesuai bahasa aktif.
 *
 * Kalau field punya `kunci` i18n terdaftar, pakai `t(kunci)`. Kalau
 * tak, jatuh ke `label` (ID) / `labelEn` (EN).
 *
 * @param field Metadata field.
 * @param bahasa Bahasa aktif.
 * @param terjemah Fungsi `t()` (boleh tak ada ⇒ kunci diabaikan).
 */
export function labelField(
  field: Pick<FieldReport, 'label' | 'labelEn' | 'kunci'>,
  bahasa: 'id' | 'en',
  terjemah?: (kunci: string) => string,
): string {
  if (field.kunci && terjemah) {
    const hasil = terjemah(field.kunci);
    if (hasil && hasil !== field.kunci) return hasil;
  }
  return bahasa === 'en' ? field.labelEn : field.label;
}

/**
 * Label field sesuai bahasa + anotasi sumber tabel relasi.
 *
 * Field native ditampilkan polos. Field relasi (naik/anak/katalog)
 * diberi awalan nama tabel sumber supaya pengguna tahu asalnya.
 *
 * @param field Metadata field.
 * @param bahasa Bahasa aktif.
 * @param terjemah Fungsi `t()` (boleh tak ada ⇒ kunci diabaikan).
 */
export function labelFieldRelasi(
  field: FieldReport,
  bahasa: 'id' | 'en',
  terjemah?: (kunci: string) => string,
): string {
  const dasar = labelField(field, bahasa, terjemah);
  if (field.sisi === 'native') return dasar;
  const sumber = bahasa === 'en' ? field.sumberLabelEn : field.sumberLabel;
  return `${dasar} · ${sumber}`;
}

/**
 * Label metrik pivot (label field + agregat).
 *
 * @param metrik Meta metrik.
 * @param bahasa Bahasa aktif.
 * @param terjemah Fungsi `t()`.
 */
export function labelMetrik(
  metrik: MetrikPivot,
  bahasa: 'id' | 'en',
  terjemah?: (kunci: string) => string,
): string {
  const dasar = labelField(metrik, bahasa, terjemah);
  const sumber =
    metrik.sisi && metrik.sisi !== 'native'
      ? ` · ${bahasa === 'en' ? (metrik.sumberLabelEn ?? '') : (metrik.sumberLabel ?? '')}`
      : '';
  const agregat = bahasa === 'en' ? AGREGAT_EN[metrik.agregat] : AGREGAT_ID[metrik.agregat];
  return `${dasar}${sumber} · ${agregat}`;
}

/** Label agregasi Bahasa Indonesia. */
export const AGREGAT_ID: Record<Agregat, string> = {
  sum: 'total',
  avg: 'rata-rata',
  min: 'minimum',
  max: 'maksimum',
  count: 'jumlah',
  distinct: 'nilai unik',
};

/** Label agregasi Bahasa Inggris. */
export const AGREGAT_EN: Record<Agregat, string> = {
  sum: 'sum',
  avg: 'average',
  min: 'minimum',
  max: 'maximum',
  count: 'count',
  distinct: 'distinct count',
};

/** Label operator filter Bahasa Indonesia. */
export const OP_ID: Record<OpFilter, string> = {
  eq: 'sama dengan',
  neq: 'tidak sama dengan',
  contains: 'mengandung',
  in: 'salah satu dari',
  gte: 'lebih besar sama dengan',
  lte: 'lebih kecil sama dengan',
  between: 'antara',
  isNull: 'kosong',
  notNull: 'terisi',
};

/** Label operator filter Bahasa Inggris. */
export const OP_EN: Record<OpFilter, string> = {
  eq: 'equals',
  neq: 'not equal',
  contains: 'contains',
  in: 'one of',
  gte: 'greater or equal',
  lte: 'less or equal',
  between: 'between',
  isNull: 'is empty',
  notNull: 'is filled',
};

/**
 * Operator yang tersedia untuk sebuah field.
 *
 * Field angka/year: perbandingan & rentang. Field teks: kesamaan,
 *substring, dan "salah satu dari". Field tanggal: perbandingan.
 *
 * @param field Metadata field.
 */
export function operatorTersedia(field: FieldReport): OpFilter[] {
  switch (field.klasifikasi) {
    case 'metrik':
      return ['gte', 'lte', 'between', 'eq'];
    default:
      break;
  }
  switch (field.tipe) {
    case 'angka':
    case 'tahun':
      return ['gte', 'lte', 'between', 'eq', 'neq'];
    case 'tanggal':
      return ['gte', 'lte', 'eq'];
    case 'boolean':
      return ['eq', 'neq'];
    default:
      return ['eq', 'neq', 'contains', 'in'];
  }
}