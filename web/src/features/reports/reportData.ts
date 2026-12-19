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

/**
 * Zona tujuan field pada desain laporan.
 *
 * - `baris` / `kolom` — dimensi (pengelompokan).
 * - `nilai` — metrik (agregasi).
 * - `filter` — penyaring baris.
 */
export type ZonaField = 'baris' | 'kolom' | 'nilai' | 'filter';

/** Urutan tampilan zona di panel desain. */
export const URUTAN_ZONA: ZonaField[] = ['baris', 'kolom', 'nilai', 'filter'];

/**
 * Zona yang boleh menerima sebuah field.
 *
 * Aturan mengikuti validasi server supaya UI tak pernah mengirim kombinasi
 * yang akan ditolak 422:
 * - dimensi dari tabel ANAK (relasi one-to-many) TIDAK boleh jadi baris/kolom
 *   (mengubah grain pivot ⇒ metrik sumber terduplikasi);
 * - hanya field berklasifikasi `metrik` yang boleh masuk zona `nilai`;
 * - semua field boleh jadi filter.
 *
 * @param field Metadata field.
 */
export function zonaDizinkan(field: FieldReport): ZonaField[] {
  const zona: ZonaField[] = [];
  const bolehDimensi =
    field.klasifikasi === 'dimensi' && field.sisi !== 'anak';
  if (bolehDimensi) {
    zona.push('baris', 'kolom');
  }
  if (field.klasifikasi === 'metrik') {
    zona.push('nilai');
  }
  zona.push('filter');
  return zona;
}

/** Konfigurasi minimal untuk menghitung zona yang sedang dipakai. */
export interface KonfigurasiZona {
  dimensi: string[];
  kolom: string[];
  metrik: { field: string }[];
  filter: { field: string }[];
}

/** Field sintetis "jumlah baris" — cermin `FIELD_BARIS` server. */
export const FIELD_BARIS = '_baris';

/** Ukuran maksimum tiap zona — mengikuti validasi server. */
export const MAKS_ZONA: Record<ZonaField, number> = {
  baris: 2,
  kolom: 1,
  nilai: 4,
  filter: 20,
};

/**
 * Jumlah isi sebuah zona.
 *
 * @param konfig Konfigurasi pivot.
 * @param zona   Zona yang dihitung.
 */
export function jumlahZona(konfig: KonfigurasiZona, zona: ZonaField): number {
  switch (zona) {
    case 'baris':
      return konfig.dimensi.length;
    case 'kolom':
      return konfig.kolom.length;
    case 'nilai':
      return konfig.metrik.length;
    case 'filter':
      return konfig.filter.length;
    default:
      return 0;
  }
}

/** Konfigurasi pivot lengkap (untuk penambahan field). */
export interface KonfigurasiPivot {
  dimensi: string[];
  kolom: string[];
  metrik: MetrikReport[];
  filter: FilterReport[];
}

/**
 * Tambahkan sebuah field ke zona tujuan.
 *
 * Mengembalikan konfigurasi BARU; konfigurasi lama dikembalikan apa adanya
 * bila penambahan tidak sah (zona penuh, field tak diizinkan di zona itu,
 * atau field sudah ada di zona tersebut). Semua aturan mengikuti validasi
 * server supaya UI tak pernah mengirim payload yang ditolak 422.
 *
 * @param konfig Konfigurasi pivot saat ini.
 * @param alamat Alamat field.
 * @param zona   Zona tujuan.
 * @param meta   Metadata field (boleh tak ada ⇒ agregat/operator default).
 */
export function tambahKeZona(
  konfig: KonfigurasiPivot,
  alamat: string,
  zona: ZonaField,
  meta?: FieldReport,
): KonfigurasiPivot {
  if (meta && !zonaDizinkan(meta).includes(zona)) return konfig;

  switch (zona) {
    case 'baris':
      if (konfig.dimensi.includes(alamat)) return konfig;
      if (konfig.dimensi.length >= MAKS_ZONA.baris) return konfig;
      return { ...konfig, dimensi: [...konfig.dimensi, alamat] };
    case 'kolom':
      // Kolom maks 1: field baru MENGGANTI isi, bukan ditolak karena penuh.
      if (konfig.kolom[0] === alamat) return konfig;
      return { ...konfig, kolom: [alamat] };
    case 'nilai': {
      if (konfig.metrik.some((item) => item.field === alamat)) return konfig;
      if (konfig.metrik.length >= MAKS_ZONA.nilai) return konfig;
      const agregat = meta?.agregat[0] ?? (alamat === FIELD_BARIS ? 'count' : 'sum');
      return {
        ...konfig,
        metrik: [...konfig.metrik, { field: alamat, agregat }],
      };
    }
    case 'filter': {
      if (konfig.filter.some((item) => item.field === alamat)) return konfig;
      if (konfig.filter.length >= MAKS_ZONA.filter) return konfig;
      const op = meta ? (operatorTersedia(meta)[0] ?? 'eq') : 'eq';
      return {
        ...konfig,
        filter: [...konfig.filter, { field: alamat, op, value: '' }],
      };
    }
    default:
      return konfig;
  }
}

/**
 * Zona mana saja yang sedang memakai sebuah field.
 *
 * Dipakai panel desain untuk menandai field yang sudah dipakai (dan
 * mencegah penambahan ganda).
 *
 * @param alamat  Alamat field.
 * @param konfig  Konfigurasi pivot saat ini.
 */
export function zonaFieldTerpakai(
  alamat: string,
  konfig: KonfigurasiZona,
): ZonaField[] {
  const zona: ZonaField[] = [];
  if (konfig.dimensi.includes(alamat)) zona.push('baris');
  if (konfig.kolom.includes(alamat)) zona.push('kolom');
  if (konfig.metrik.some((item) => item.field === alamat)) zona.push('nilai');
  if (konfig.filter.some((item) => item.field === alamat)) zona.push('filter');
  return zona;
}

/**
 * Apakah field cocok dengan kata pencarian.
 *
 * Pencarian menyentuh label (kedua bahasa), nama field, alamat relasi, dan
 * nama tabel asal — supaya "provinsi" menemukan `siswa.provinsi` dan
 * "siswa" menemukan seluruh field dari tabel itu.
 *
 * @param field Metadata field.
 * @param kata  Kata pencarian (kosong ⇒ selalu cocok).
 * @param label Label hasil terjemahan (opsional, ikut dicari).
 */
export function cocokCariField(
  field: FieldReport,
  kata: string,
  label?: string,
): boolean {
  const jarum = kata.trim().toLowerCase();
  if (!jarum) return true;
  const jerami = [
    label ?? '',
    field.label,
    field.labelEn,
    field.field,
    field.alamat,
    field.sumberLabel,
    field.sumberLabelEn,
  ]
    .join(' ')
    .toLowerCase();
  return jerami.includes(jarum);
}

/**
 * Cari metadata field pada skema dataset (dimensi + metrik + filter).
 *
 * @param skema  Skema dataset (boleh null saat skema belum termuat).
 * @param alamat Alamat field.
 */
export function cariFieldSkema(
  skema: SkemaDataset | null,
  alamat: string,
): FieldReport | undefined {
  if (!skema) return undefined;
  return [...skema.dimensi, ...skema.metrik, ...skema.filter].find(
    (item) => item.alamat === alamat,
  );
}

/** Cara mengelompokkan daftar field di panel desain. */
export type ModeKelompokField = 'tabel' | 'klasifikasi';

/** Satu kelompok field. */
export interface KelompokField {
  /** Kunci stabil kelompok. */
  kunci: string;
  /** Label kelompok sesuai bahasa aktif. */
  label: string;
  /** Field di dalam kelompok. */
  fields: FieldReport[];
}

/**
 * Kelompokkan field untuk daftar di panel desain.
 *
 * Mode `tabel` mengelompokkan per tabel asal: field native memakai kunci
 * dataset, field relasi memakai AWAL alamatnya (`siswa`, `siswa.pembayaran`).
 * Mode `klasifikasi` per jenis (dimensi/metrik/filter).
 *
 * @param fields   Daftar field.
 * @param mode     Cara pengelompokan.
 * @param bahasa   Bahasa aktif.
 * @param terjemah Fungsi `t()` untuk label klasifikasi.
 */
export function kelompokField(
  fields: FieldReport[],
  mode: ModeKelompokField,
  bahasa: 'id' | 'en',
  terjemah?: (kunci: string) => string,
): KelompokField[] {
  const peta = new Map<string, KelompokField>();

  for (const field of fields) {
    let kunci: string;
    let label: string;

    if (mode === 'tabel') {
      kunci = field.sisi === 'native' ? field.sumber : field.alamat.split('.')[0];
      label = kunci;
    } else {
      kunci = field.klasifikasi;
      const namaKunci = `laporan.desain.klasifikasi.${field.klasifikasi}`;
      const hasil = terjemah ? terjemah(namaKunci) : namaKunci;
      label = hasil === namaKunci ? field.klasifikasi : hasil;
    }

    const ada = peta.get(kunci);
    if (ada) {
      ada.fields.push(field);
      continue;
    }
    peta.set(kunci, { kunci, label, fields: [field] });
  }

  return [...peta.values()];
}

/**
 * Data grafik ringkasan dari baris pivot.
 *
 * Memakai agregat per baris dari server (`baris.metrik[0]`) — BUKAN sel
 * kolom pertama — supaya grafik tetap konsisten dengan tabel & ekspor
 * saat pivot punya dimensi kolom. Tanpa ini, grafik hanya menampilkan
 * kolom pertama lalu memberi kesan berbeda dari tabel.
 *
 * Baris tanpa nilai (`null` = tak ada baris) dilewati; nilai `0` tetap
 * ditampilkan karena itu angka nyata, bukan data kosong.
 *
 * @param baris     Baris pivot dari server.
 * @param ambilLabel Fungsi penentu label kategori (default: semua label baris digabung).
 */
export function dataRingkasanGrafik(
  baris: BarisPivot[],
  ambilLabel: (baris: BarisPivot) => string = (item) => item.nilai.join(' / '),
): { label: string; nilai: number }[] {
  const hasil: { label: string; nilai: number }[] = [];
  for (const item of baris) {
    const nilai = item.metrik[0];
    if (nilai === null || nilai === undefined) continue;
    hasil.push({ label: ambilLabel(item), nilai });
  }
  return hasil;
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