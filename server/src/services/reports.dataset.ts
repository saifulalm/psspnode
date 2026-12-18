import { Prisma } from '@prisma/client';

/**
 * Registry dataset Report Center (R26).
 *
 * SATU registry untuk 6 dataset: `beasiswa`, `siswa`, `pembayaran`,
 * `dokumen`, `dokumen_upload`, `alumni`. Menambah dataset baru cukup
 * menambah 1 entri di `DATASET_REGISTRY` — tak ada halaman/kolom baru.
 *
 * Tiga lapis (spec R26 §6.1):
 * 1. **Deteksi = otomatis.** Kolom dibaca dari `Prisma.dmmf.datamodel.models`.
 *    Begitu ada kolom baru di `schema.prisma`, field itu otomatis terlihat
 *    di skema Report Center tanpa tambah kode.
 * 2. **Klasifikasi = heuristik tipe.** `Int`/`Decimal` → kandidat metrik;
 *    `String`/enum → kandidat dimensi; `DateTime` → kandidat dimensi waktu;
 *    `Boolean` → kandidat filter.
 * 3. **Eksposur = daftar exclusion + daftar manual.** Kolom yang lolos
 *    exclusion tapi tak masuk daftar manual tetap TERLIHAT di skema
 *    (untuk inspection) tapi tak bisa dipilih sebagai dimensi/metrik.
 *
 * Jadi kolom baru otomatis KETAHUAN, tapi tak otomatis BOLEH dipakai ⇒
 * tak ada kebocoran data pribadi dari penambahan kolom diam-diam.
 */

/** Klasifikasi field pada report. */
export type KlasifikasiField = 'dimensi' | 'metrik' | 'filter';

/** Tipe logis field (hasil normalisasi tipe Prisma). */
export type TipeLogisField =
  | 'teks'
  | 'angka'
  | 'tahun'
  | 'tanggal'
  | 'boolean'
  | 'enum';

/** Agregasi yang boleh dipakai untuk sebuah field. */
export type Agregat = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct';

/** Satu field yang diekspos ke Report Center. */
export interface FieldReport {
  /** Nama field Prisma (dipakai di API & JSONB tersimpan). */
  field: string;
  /** Nama kolom DB (untuk info saja). */
  kolom: string;
  /** Klasifikasi. */
  klasifikasi: KlasifikasiField;
  /** Tipe logis. */
  tipe: TipeLogisField;
  /** Label Bahasa Indonesia. */
  label: string;
  /** Label Bahasa Inggris. */
  labelEn: string;
  /** Kunci i18n opsional (kalau tak ada, client pakai `label`/`labelEn`). */
  kunci?: string;
  /** Agregasi yang diizinkan untuk field ini. */
  agregat: Agregat[];
  /**
   * Field ini dibaca dari RELASI `siswa`, bukan kolom dataset sendiri.
   *
   * `beasiswa.provinsi` & `pembayaran.provinsi` adalah snapshot yang bisa
   * basi — sumber wilayah yang benar = relasi `siswa` (paritas R11).
   */
  viaRelasi?: boolean;
}

/** Satu entri registry dataset. */
export interface DatasetReport {
  /** Kunci dataset (dipakai di API). */
  kunci: string;
  /** Nama model Prisma. */
  model: string;
  /** Nama delegate Prisma Client (lowercase camel). */
  delegate: string;
  /** Label Bahasa Indonesia. */
  label: string;
  /** Label Bahasa Inggris. */
  labelEn: string;
  /** Predikat row-scope fail-closed. */
  scope: 'relasi' | 'siswa' | 'alumni';
  /** Filter baris aktif (denominator angka). */
  barisAktif: 'deleted_at' | 'is_deleted';
  /** Field yang dibuang dari eksposur (PII & kolom teknis). */
  exclusion: string[];
  /** Dimensi yang diaktifkan (field Prisma). */
  dimensi: string[];
  /** Metrik yang diaktifkan (field Prisma; `_baris` = count baris). */
  metrik: string[];
  /** Label khusus per field (override label otomatis). */
  labelKustom?: Record<string, { label: string; labelEn: string; kunci?: string }>;
  /** Dimensi geografis (untuk menentukan jenis peta). */
  geografi?: string[];
}

/** Field sintetis: jumlah baris. */
export const FIELD_BARIS = '_baris';

/**
 * Label otomatis dari nama field: `realisasi_biayahidup` → "Realisasi Biayahidup".
 *
 * Dipakai saat field tak punya label manual.
 *
 * @param nama Nama field Prisma.
 */
function labelOtomatis(nama: string): string {
  const teks = nama.replace(/_/g, ' ').trim();
  return teks.charAt(0).toUpperCase() + teks.slice(1);
}

/** Peta label khusus lintas dataset (field yang sama, label sama). */
const LABEL_BERSAMA: Record<string, { label: string; labelEn: string; kunci?: string }> = {
  provinsi: { label: 'Provinsi', labelEn: 'Province', kunci: 'laporan.field.provinsi' },
  kabkota: { label: 'Kab/Kota', labelEn: 'Regency/City', kunci: 'laporan.field.kabkota' },
  kab_kota: { label: 'Kab/Kota', labelEn: 'Regency/City', kunci: 'laporan.field.kabkota' },
  negara: { label: 'Negara', labelEn: 'Country', kunci: 'laporan.field.negara' },
  negara_bagian: { label: 'Negara Bagian', labelEn: 'State/Province', kunci: 'laporan.field.negara' },
  jenjang: { label: 'Jenjang', labelEn: 'Level', kunci: 'laporan.field.jenjang' },
  jenjang_pendidikan: {
    label: 'Jenjang Pendidikan',
    labelEn: 'Education Level',
    kunci: 'laporan.field.jenjang',
  },
  jenjang_kuliah: { label: 'Jenjang Kuliah', labelEn: 'Study Level', kunci: 'laporan.field.jenjang' },
  status_siswa: { label: 'Status Siswa', labelEn: 'Student Status', kunci: 'laporan.field.statusSiswa' },
  status_beasiswa: {
    label: 'Status Beasiswa',
    labelEn: 'Scholarship Status',
    kunci: 'laporan.field.statusBeasiswa',
  },
  status_pembayaran: {
    label: 'Status Pembayaran',
    labelEn: 'Payment Status',
    kunci: 'laporan.field.statusPembayaran',
  },
  status_transkrip: {
    label: 'Status Transkrip',
    labelEn: 'Transcript Status',
    kunci: 'laporan.field.statusTranskrip',
  },
  status_invoice: {
    label: 'Status Invoice',
    labelEn: 'Invoice Status',
    kunci: 'laporan.field.statusInvoice',
  },
  status_pekerjaan: {
    label: 'Status Pekerjaan',
    labelEn: 'Employment Status',
    kunci: 'laporan.field.statusPekerjaan',
  },
  ipk: { label: 'IPK', labelEn: 'GPA', kunci: 'laporan.field.ipk' },
  biaya_hidup: { label: 'Biaya Hidup', labelEn: 'Living Cost', kunci: 'laporan.field.biayaHidup' },
  biaya_pendidikan: {
    label: 'Biaya Pendidikan',
    labelEn: 'Tuition Fee',
    kunci: 'laporan.field.biayaPendidikan',
  },
  tunggakan: { label: 'Tunggakan', labelEn: 'Outstanding', kunci: 'laporan.field.tunggakan' },
  program_beasiswa: {
    label: 'Program Beasiswa',
    labelEn: 'Scholarship Program',
    kunci: 'laporan.field.programBeasiswa',
  },
  asal_daerah: { label: 'Asal Daerah', labelEn: 'Origin Region', kunci: 'laporan.field.asalDaerah' },
  kelulusan_tepat_waktu: {
    label: 'Kelulusan Tepat Waktu',
    labelEn: 'On-Time Graduation',
    kunci: 'laporan.field.kelulusanTepatWaktu',
  },
  semester: { label: 'Semester', labelEn: 'Semester', kunci: 'laporan.field.semester' },
  tahun_akademik: {
    label: 'Tahun Akademik',
    labelEn: 'Academic Year',
    kunci: 'laporan.field.tahunAkademik',
  },
  nama_universitas: {
    label: 'Nama Universitas',
    labelEn: 'University',
    kunci: 'laporan.field.namaUniversitas',
  },
  asal_provinsi: {
    label: 'Asal Provinsi',
    labelEn: 'Origin Province',
    kunci: 'laporan.field.provinsi',
  },
  jenis_kelamin: { label: 'Jenis Kelamin', labelEn: 'Gender' },
  jkelamin: { label: 'Jenis Kelamin', labelEn: 'Gender' },
  file_type: { label: 'Tipe Berkas', labelEn: 'File Type' },
  file_size: { label: 'Ukuran Berkas', labelEn: 'File Size' },
  total_sks_ditempuh: { label: 'Total SKS Ditempuh', labelEn: 'Credits Taken' },
  total_sks_lulus: { label: 'Total SKS Lulus', labelEn: 'Credits Passed' },
  status_akademik: { label: 'Status Akademik', labelEn: 'Academic Status' },
  mata_uang: { label: 'Mata Uang', labelEn: 'Currency' },
  semester_label: { label: 'Semester', labelEn: 'Semester' },
};

/**
 * Registry dataset — sumber tunggal untuk seluruh Report Center.
 *
 * Dimensi geografis pada dataset berelasi WAJIB dibaca dari `siswa`
 * (`viaRelasi: true`): snapshot `beasiswa.provinsi` bisa basi (paritas R11).
 */
export const DATASET_REGISTRY: DatasetReport[] = [
  {
    kunci: 'beasiswa',
    model: 'Beasiswa',
    delegate: 'beasiswa',
    label: 'Profil Beasiswa',
    labelEn: 'Scholarship Profile',
    scope: 'relasi',
    barisAktif: 'deleted_at',
    exclusion: [
      'id',
      'siswa_id',
      'nama_siswa',
      'nik',
      'norek_siswa',
      'norek_universitas',
      'email_akademik',
      'website_universitas',
      'rekomendasi',
      'catatan_evaluasi_transkrip_khs',
      'keterangan',
      'notes',
      'dientry_oleh',
      'created_at',
      'updated_at',
      'deleted_at',
      'tanggal_release_transkrip',
      'tanggal_lulus',
      'final_transcript',
      'ijazah_diploma',
      'panduan_kurikulum',
      'invoice_terakhir',
      'invoice_terbaru',
    ],
    dimensi: [
      'provinsi',
      'asal_daerah',
      'negara',
      'negara_bagian',
      'universitas',
      'jurusan',
      'jenjang_pendidikan',
      'status_siswa',
      'status_beasiswa',
      'program_beasiswa',
      'kelulusan_tepat_waktu',
      'mata_uang',
      'status_akademik',
    ],
    metrik: [
      'ipk',
      'biaya_hidup',
      'realisasi_biayahidup',
      'biaya_pendidikan',
      'realisasi_biayapendidikan',
      'tunggakan',
      'tahun_dimulai_beasiswa',
      'tahun_akhir_beasiswa',
      'estimasi_kelulusan',
      'total_sks_ditempuh',
      'total_sks_lulus',
    ],
    geografi: ['provinsi', 'kabkota', 'negara'],
  },
  {
    kunci: 'siswa',
    model: 'Siswa',
    delegate: 'siswa',
    label: 'Peserta',
    labelEn: 'Participants',
    scope: 'siswa',
    barisAktif: 'deleted_at',
    exclusion: [
      'id',
      'user_id',
      'nama',
      'nik',
      'email',
      'notelp',
      'alamat',
      'profilephoto',
      'tanggallahir',
      'dientry_oleh',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    dimensi: ['provinsi', 'kabkota', 'jkelamin'],
    metrik: [],
    geografi: ['provinsi', 'kabkota'],
  },
  {
    kunci: 'pembayaran',
    model: 'Pembayaran',
    delegate: 'pembayaran',
    label: 'Invoice & Transkrip',
    labelEn: 'Invoice & Transcript',
    scope: 'relasi',
    barisAktif: 'deleted_at',
    exclusion: [
      'id',
      'siswa_id',
      'nama_siswa',
      'transcript_link',
      'invoice_link',
      'bukti_pembayaran',
      'keterangan_invoice',
      'dientry_oleh',
      'created_at',
      'updated_at',
      'deleted_at',
      'tanggal_rilis_transcript',
      'tanggal_rilis_invoice',
      'tanggal_pembayaran',
    ],
    dimensi: [
      'tahun_akademik',
      'semester',
      'status_pembayaran',
      'jenjang',
      'provinsi',
    ],
    metrik: ['total_invoice'],
    geografi: ['provinsi'],
  },
  {
    kunci: 'dokumen',
    model: 'Dokumen',
    delegate: 'dokumen',
    label: 'Link Arsip',
    labelEn: 'Archive Links',
    scope: 'relasi',
    barisAktif: 'deleted_at',
    exclusion: [
      'id',
      'siswa_id',
      'ktp',
      'ferpa',
      'passport',
      'visa',
      'surat_sponsor',
      'panduan_kurikulum',
      'transkrip',
      'link_transkrip',
      'invoice',
      'link_invoice',
      'nama_siswa',
      'nik',
      'keterangan',
      'dientry_oleh',
      'created_at',
      'updated_at',
      'deleted_at',
      'tanggal_transkrip',
      'tanggal_invoice',
    ],
    dimensi: [
      'status_transkrip',
      'status_invoice',
      'jenjang',
      'provinsi',
      'tahun_akademik',
    ],
    metrik: [],
    geografi: ['provinsi'],
  },
  {
    kunci: 'dokumen_upload',
    model: 'DokumenUpload',
    delegate: 'dokumenUpload',
    label: 'Upload Dokumen',
    labelEn: 'Document Uploads',
    scope: 'relasi',
    barisAktif: 'is_deleted',
    exclusion: [
      'id',
      'siswa_id',
      'document_type_id',
      'filename',
      'original_filename',
      'file_path',
      'ip',
      'ip_address',
      'notes',
      'dientry_oleh',
      'created_at',
      'updated_at',
      'date_deleted',
      'is_deleted',
      'issue_date',
      'expiry_date',
    ],
    dimensi: ['status', 'jenjang', 'file_type', 'semester', 'tahun_akademik'],
    metrik: ['file_size', 'ipk', 'ip'],
    geografi: [],
  },
  {
    kunci: 'alumni',
    model: 'Alumni',
    delegate: 'alumni',
    label: 'Alumni',
    labelEn: 'Alumni',
    scope: 'alumni',
    barisAktif: 'deleted_at',
    exclusion: [
      'id',
      'nama',
      'email',
      'no_telp',
      'alamat_domisili',
      'alamat_perusahaan',
      'nama_perusahaan',
      'jabatan',
      'job_desc',
      'linked_in_profile',
      'facebok_profile',
      'instagram',
      'twitter',
      'suku',
      'visi_target',
      'photo_upload',
      'tanggal_lahir',
      'timestamp',
      'dientry_oleh',
      'created_at',
      'updated_at',
      'deleted_at',
    ],
    dimensi: [
      'asal_provinsi',
      'kab_kota',
      'jenis_kelamin',
      'jenjang_kuliah',
      'status_pekerjaan',
      'tahun_wisuda',
      'nama_universitas',
      'jurusan',
      'negara',
      'nama_program_beasiswa',
    ],
    metrik: ['tahun_mulai_beasiswa', 'tahun_akhir_beasiswa'],
    geografi: ['asal_provinsi', 'kab_kota', 'negara'],
  },
];

/** Peta dataset berdasarkan kuncinya. */
const PETA_DATASET = new Map(DATASET_REGISTRY.map((item) => [item.kunci, item]));

/**
 * Ambil entri registry dataset.
 *
 * @param kunci Kunci dataset.
 */
export function ambilDataset(kunci: string): DatasetReport | undefined {
  return PETA_DATASET.get(kunci);
}

/**
 * Normalisasi tipe Prisma menjadi tipe logis report.
 *
 * @param tipe Tipe Prisma mentah.
 * @param nama Nama field (untuk deteksi field tahun).
 */
function tipeLogis(tipe: string, nama: string): TipeLogisField {
  if (tipe === 'Int' || tipe === 'BigInt' || tipe.startsWith('Decimal')) {
    // Field tahun: `tahun_*`, `estimasi_kelulusan`, `tahun_wisuda`.
    const adalahTahun =
      nama.startsWith('tahun_') ||
      nama === 'tahun_wisuda' ||
      nama === 'estimasi_kelulusan';
    return adalahTahun ? 'tahun' : 'angka';
  }
  if (tipe === 'DateTime') return 'tanggal';
  if (tipe === 'Boolean') return 'boolean';
  if (tipe === 'Json' || tipe === 'Bytes') return 'teks';
  return 'teks';
}

/**
 * Agregasi yang diizinkan untuk sebuah tipe logis.
 *
 * PENTING: `sum` DILARANG untuk field tahun — tahun bukan additif.
 *
 * @param tipe Tipe logis field.
 */
function agregatUntuk(tipe: TipeLogisField): Agregat[] {
  switch (tipe) {
    case 'angka':
      return ['sum', 'avg', 'min', 'max', 'count'];
    case 'tahun':
      return ['min', 'max', 'avg', 'count'];
    case 'tanggal':
      return ['min', 'max', 'count'];
    case 'boolean':
      return ['count', 'distinct'];
    default:
      return ['count', 'distinct'];
  }
}

/**
 * Ambil metadata model Prisma dari DMMF.
 *
 * @param model Nama model.
 */
function modelDmmf(model: string): Prisma.DMMF.Model | undefined {
  return Prisma.dmmf.datamodel.models.find((item) => item.name === model);
}

/**
 * Bangun daftar field yang diekspos untuk satu dataset.
 *
 * Field yang lolos exclusion TETAP terlihat di skema (klasifikasi
 * `filter`) tapi tak bisa dipilih sebagai dimensi/metrik sampai masuk
 * daftar manual.
 *
 * @param dataset Entri registry.
 */
export function daftarField(dataset: DatasetReport): FieldReport[] {
  const model = modelDmmf(dataset.model);
  if (!model) return [];

  const exclusion = new Set(dataset.exclusion);
  const hasil: FieldReport[] = [];

  for (const field of model.fields) {
    // Field relasi (object) tak punya kolom DB ⇒ tak bisa jadi dimensi.
    if (field.kind !== 'scalar') continue;
    if (exclusion.has(field.name)) continue;

    const tipe = tipeLogis(field.type, field.name);
    const kustom = dataset.labelKustom?.[field.name] ?? LABEL_BERSAMA[field.name];
    const label = kustom?.label ?? labelOtomatis(field.name);
    const labelEn = kustom?.labelEn ?? labelOtomatis(field.name);

    // whether the field is selectable as a dimension/metric
    const adalahDimensi = dataset.dimensi.includes(field.name);
    const adalahMetrik = dataset.metrik.includes(field.name);

    // Dimensi geografis pada dataset berelasi dibaca dari relasi `siswa`.
    const viaRelasi =
      dataset.scope === 'relasi' &&
      (field.name === 'provinsi' || field.name === 'kabkota');

    if (adalahDimensi) {
      hasil.push({
        field: field.name,
        kolom: field.dbName ?? field.name,
        klasifikasi: 'dimensi',
        tipe,
        label,
        labelEn,
        ...(kustom?.kunci ? { kunci: kustom.kunci } : {}),
        agregat: agregatUntuk(tipe),
        ...(viaRelasi ? { viaRelasi: true } : {}),
      });
      continue;
    }

    if (adalahMetrik) {
      hasil.push({
        field: field.name,
        kolom: field.dbName ?? field.name,
        klasifikasi: 'metrik',
        tipe,
        label,
        labelEn,
        ...(kustom?.kunci ? { kunci: kustom.kunci } : {}),
        agregat: agregatUntuk(tipe),
      });
      continue;
    }

    // Field ekstra: terlihat di skema, tak bisa dipilih.
    hasil.push({
      field: field.name,
      kolom: field.dbName ?? field.name,
      klasifikasi: 'filter',
      tipe,
      label,
      labelEn,
      ...(kustom?.kunci ? { kunci: kustom.kunci } : {}),
      agregat: agregatUntuk(tipe),
    });
  }

  return hasil;
}

/**
 * Ambil daftar field yang boleh dipakai sebagai dimensi/metrik/filter.
 *
 * @param dataset Entri registry.
 */
export function fieldTerpilih(dataset: DatasetReport): FieldReport[] {
  return daftarField(dataset).filter((item) => item.klasifikasi !== 'filter');
}

/**
 * Cari metadata satu field pada dataset.
 *
 * @param dataset Entri registry.
 * @param field Nama field Prisma.
 */
export function cariField(
  dataset: DatasetReport,
  field: string,
): FieldReport | undefined {
  return daftarField(dataset).find((item) => item.field === field);
}

/**
 * Daftar field yang boleh difilter (semua field non-exclusion).
 *
 * @param dataset Entri registry.
 */
export function fieldFilter(dataset: DatasetReport): FieldReport[] {
  return daftarField(dataset);
}
