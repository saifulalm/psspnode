import { Prisma } from '@prisma/client';

/**
 * Registry relasi Report Center (R27).
 *
 * R26 hanya bisa memivot SATU tabel per report. R27 membaca GRAF RELASI
 * tabel: dimensi boleh diambil dari tabel **naik** (many-to-one), metrik
 * boleh diagregasi dari tabel **anak** (one-to-many), dan atribut boleh
 * diambil dari tabel **katalog** lewat pencocokan nama.
 *
 * Prinsip:
 * - Tak ada SQL dinamis dari input mentah. Semua jalur relasi diverifikasi
 *   terhadap DMMF Prisma saat runtime, jadi alias tak dikenal otomatis
 *   ditolak (422), bukan bocor data.
 * - Sisi relasi ditentukan dari DMMF: `relationFromFields` terisi ⇒ **naik**
 *   (model sumber pegang FK), kosong ⇒ **anak** (model lain pegang FK
 *   ke model sumber).
 * - Katalog (join by name) dipisah karena tak ada FK-nya — cocoknya lewat
 *   teks yang dinormalisasi.
 */

/** Sisi relasi terhadap tabel sumber. */
export type SisiRelasi = 'naik' | 'anak';

/** Jumlah level jalur yang dibolehkan (sumber → anak → naik). */
export const MAKS_LEVEL_JALUR = 3;

/** Satu tabel katalog yang bisa di-join by name. */
export interface KatalogRelasi {
  /** Prefix jalur (mis. `katalog`). */
  prefix: string;
  /** Nama model Prisma tabel katalog. */
  model: string;
  /** Field pada tabel sumber yang dicocokkan ke kolom katalog. */
  sumberField: string;
  /** Field pada tabel katalog yang jadi kunci pencocokan. */
  kunciField: string;
  /** Field katalog yang boleh jadi dimensi. */
  dimensi: string[];
  /** Label Bahasa Indonesia. */
  label: string;
  /** Label Bahasa Inggris. */
  labelEn: string;
}

/** Satu sumber report (tabel sumber) + relasi yang boleh diakses. */
export interface SumberRelasi {
  /** Kunci sumber (sama dengan kunci dataset registry). */
  kunci: string;
  /** Nama model Prisma tabel sumber. */
  model: string;
  /** Label Bahasa Indonesia. */
  label: string;
  /** Label Bahasa Inggris. */
  labelEn: string;
  /** Tabel katalog yang boleh di-join by name. */
  katalog: KatalogRelasi[];
}

/**
 * Registry sumber relasi.
 *
 * Katalog hanya ditambahkan untuk `beasiswa` — satu-satunya dataset yang
 * menyimpan NAMA kampus & jurusan (bukan FK), sehingga atribut katalog
 * (`status_universitas`, `negara`) tak bisa dibaca lewat FK.
 */
export const SUMBER_RELASI: SumberRelasi[] = [
  {
    kunci: 'beasiswa',
    model: 'Beasiswa',
    label: 'Profil Beasiswa',
    labelEn: 'Scholarship Profile',
    katalog: [
      {
        prefix: 'katalog',
        model: 'Universitas',
        sumberField: 'universitas',
        kunciField: 'nama_universitas',
        dimensi: ['status_universitas', 'negara', 'negara_bagian', 'alamat_universitas'],
        label: 'Katalog Universitas',
        labelEn: 'University Catalog',
      },
      {
        prefix: 'katalog_jurusan',
        model: 'Jurusan',
        sumberField: 'jurusan',
        kunciField: 'jurusan',
        dimensi: ['panduan_kurikulum'],
        label: 'Katalog Jurusan',
        labelEn: 'Major Catalog',
      },
    ],
  },
  { kunci: 'siswa', model: 'Siswa', label: 'Peserta', labelEn: 'Participants', katalog: [] },
  {
    kunci: 'pembayaran',
    model: 'Pembayaran',
    label: 'Invoice & Transkrip',
    labelEn: 'Invoice & Transcript',
    katalog: [],
  },
  { kunci: 'dokumen', model: 'Dokumen', label: 'Link Arsip', labelEn: 'Archive Links', katalog: [] },
  {
    kunci: 'dokumen_upload',
    model: 'DokumenUpload',
    label: 'Upload Dokumen',
    labelEn: 'Document Uploads',
    katalog: [],
  },
  {
    kunci: 'indeks_akademik',
    model: 'IndeksAkademik',
    label: 'Indeks Akademik',
    labelEn: 'Academic Index',
    katalog: [],
  },
  { kunci: 'alumni', model: 'Alumni', label: 'Alumni', labelEn: 'Alumni', katalog: [] },
  {
    kunci: 'universitas',
    model: 'Universitas',
    label: 'Katalog Universitas',
    labelEn: 'University Catalog',
    katalog: [],
  },
  {
    kunci: 'jurusan',
    model: 'Jurusan',
    label: 'Katalog Jurusan',
    labelEn: 'Major Catalog',
    katalog: [],
  },
  { kunci: 'users', model: 'Users', label: 'Pengguna', labelEn: 'Users', katalog: [] },
  {
    kunci: 'm_provinsi',
    model: 'MProvinsi',
    label: 'Master Provinsi',
    labelEn: 'Province Master',
    katalog: [],
  },
  {
    kunci: 'm_kabkota',
    model: 'MKabkota',
    label: 'Master Kab/Kota',
    labelEn: 'Regency/City Master',
    katalog: [],
  },
  {
    kunci: 'dokumen_tipe',
    model: 'DokumenTipe',
    label: 'Master Tipe Dokumen',
    labelEn: 'Document Type Master',
    katalog: [],
  },
];

/** Peta sumber berdasarkan kunci. */
const PETA_SUMBER = new Map(SUMBER_RELASI.map((item) => [item.kunci, item]));

/**
 * Ambil sumber relasi berdasarkan kunci.
 *
 * @param kunci Kunci sumber.
 */
export function sumberRelasi(kunci: string): SumberRelasi | undefined {
  return PETA_SUMBER.get(kunci);
}

/** Hasil parsing alamat field. */
export interface AlamatTerurai {
  /** Segmen jalur (kosong = field native tabel sumber). */
  jalur: string[];
  /** Nama field terakhir. */
  field: string;
}

/**
 * Urai alamat field `<jalur>.<field>`.
 *
 * - `ipk` ⇒ jalur kosong (field native tabel sumber).
 * - `siswa.provinsi` ⇒ jalur `['siswa']`.
 * - `dokumen_upload.dokumen_tipe.nama_tipe` ⇒ jalur 2 segmen.
 *
 * @param alamat Alamat field.
 * @throws Error bila alamat tak valid.
 */
export function parseAlamat(alamat: string): AlamatTerurai {
  const teks = (alamat ?? '').trim();
  if (!teks) {
    throw new Error('Alamat field kosong');
  }
  const segmen = teks.split('.');
  if (segmen.length > MAKS_LEVEL_JALUR) {
    throw new Error(`Alamat "${alamat}" melebihi ${MAKS_LEVEL_JALUR} level`);
  }
  for (const bagian of segmen) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(bagian)) {
      throw new Error(`Alamat "${alamat}" tidak valid`);
    }
  }
  const field = segmen.pop() as string;
  return { jalur: segmen, field };
}

/** Satu langkah relasi (naik atau anak). */
export interface LangkahRelasi {
  /** Nama field relasi di model sumber. */
  field: string;
  /** Sisi relasi terhadap sumber. */
  sisi: SisiRelasi;
  /** Nama model target. */
  target: string;
}

/**
 * Ambil daftar relasi **naik** milik sebuah model.
 *
 * Relasi naik = model sumber yang memegang FK ke model target.
 *
 * @param model Nama model.
 */
export function relasiNaik(model: string): LangkahRelasi[] {
  const meta = Prisma.dmmf.datamodel.models.find((item) => item.name === model);
  if (!meta) return [];
  return meta.fields
    .filter(
      (field) =>
        field.kind === 'object' && (field.relationFromFields?.length ?? 0) > 0,
    )
    .map((field) => ({
      field: field.name,
      sisi: 'naik' as const,
      target: field.type,
    }));
}

/**
 * Ambil daftar relasi **anak** milik sebuah model.
 *
 * Relasi anak = model lain yang memegang FK ke model sumber.
 *
 * @param model Nama model.
 */
export function relasiAnak(model: string): LangkahRelasi[] {
  const meta = Prisma.dmmf.datamodel.models.find((item) => item.name === model);
  if (!meta) return [];
  return meta.fields
    .filter(
      (field) =>
        field.kind === 'object' && (field.relationFromFields?.length ?? 0) === 0,
    )
    .map((field) => ({
      field: field.name,
      sisi: 'anak' as const,
      target: field.type,
    }));
}

/**
 * Satu jalur relasi yang boleh diekspos untuk sebuah sumber.
 *
 * `jalur` = daftar alias model target (lihat `aliasModel`). Contoh:
 * - `['siswa']` — naik ke tabel `siswa` (sumber pegang FK).
 * - `['siswa', 'pembayaran']` — naik ke `siswa`, lalu turun ke tabel
 *   `pembayaran` (child dari `siswa`).
 *
 * Field pada jalur yang mengandung langkah `anak` HANYA boleh jadi metrik
 * — menjadikannya dimensi akan menggandakan metrik sumber (grain pivot
 * berubah). Jalur yang seluruhnya `naik` boleh jadi dimensi & metrik.
 */
export interface JalurRelasi {
  /** Segmen jalur (alias model target). */
  jalur: string[];
  /** Field yang boleh jadi dimensi. */
  dimensi: string[];
  /** Field yang boleh jadi metrik (termasuk `_baris`). */
  metrik: string[];
}

/**
 * Whitelist jalur relasi per sumber.
 *
 * Sengaja TIDAK otomatis: menambah relasi ke schema.prisma tak boleh
 * otomatis membuka data baru ke report. Developer harus mendaftarkan
 * jalur & field-nya di sini.
 */
export const JALUR_WHITELIST: Record<string, JalurRelasi[]> = {
  beasiswa: [
    {
      jalur: ['siswa'],
      dimensi: ['provinsi', 'kabkota', 'jkelamin'],
      metrik: [],
    },
    {
      jalur: ['siswa', 'pembayaran'],
      dimensi: [],
      metrik: ['total_invoice', '_baris'],
    },
    {
      jalur: ['siswa', 'dokumen_upload'],
      dimensi: [],
      metrik: ['file_size', '_baris'],
    },
    {
      jalur: ['siswa', 'indeks_akademik'],
      dimensi: [],
      metrik: ['ipk', 'total_sks', 'sks', '_baris'],
    },
  ],
  siswa: [
    { jalur: ['users'], dimensi: ['roles'], metrik: [] },
    {
      jalur: ['beasiswa'],
      dimensi: [],
      metrik: [
        'ipk',
        'biaya_hidup',
        'biaya_pendidikan',
        'tunggakan',
        'total_sks_ditempuh',
        'total_sks_lulus',
        '_baris',
      ],
    },
    { jalur: ['pembayaran'], dimensi: [], metrik: ['total_invoice', '_baris'] },
    { jalur: ['dokumen_upload'], dimensi: [], metrik: ['file_size', '_baris'] },
    {
      jalur: ['indeks_akademik'],
      dimensi: [],
      metrik: ['ipk', 'total_sks', 'sks', '_baris'],
    },
  ],
  pembayaran: [
    { jalur: ['siswa'], dimensi: ['provinsi', 'kabkota'], metrik: [] },
  ],
  dokumen: [
    { jalur: ['siswa'], dimensi: ['provinsi', 'kabkota'], metrik: [] },
  ],
  dokumen_upload: [
    { jalur: ['siswa'], dimensi: ['provinsi', 'kabkota'], metrik: [] },
    { jalur: ['dokumen_tipe'], dimensi: ['nama_tipe', 'kode_tipe'], metrik: [] },
  ],
  indeks_akademik: [
    { jalur: ['siswa'], dimensi: ['provinsi', 'kabkota'], metrik: [] },
  ],
  universitas: [{ jalur: ['jurusan'], dimensi: [], metrik: ['_baris'] }],
  jurusan: [
    {
      jalur: ['universitas'],
      dimensi: ['nama_universitas', 'status_universitas', 'negara'],
      metrik: [],
    },
  ],
  users: [{ jalur: ['siswa'], dimensi: [], metrik: ['_baris'] }],
};

/**
 * Resolusi sebuah jalur alias menjadi langkah relasi konkret.
 *
 * Setiap segmen alias dicocokkan ke field relasi pada model berjalan.
 * Kalau satu segmen tak cocok ⇒ jalur tidak sah (dipakai service untuk
 * menolak alamat ngawur dengan 422).
 *
 * @param model Nama model sumber.
 * @param jalur Segmen alias jalur.
 */
export function modelJalur(
  model: string,
  jalur: string[],
): RelasiLangkah[] | undefined {
  const hasil: RelasiLangkah[] = [];
  let berjalan = model;
  for (const alias of jalur) {
    const langkah = cariLangkah(berjalan, alias);
    if (!langkah) return undefined;
    hasil.push(langkah);
    berjalan = langkah.target;
  }
  return hasil;
}

/**
 * Ambil whitelist jalur untuk sebuah sumber.
 *
 * @param kunci Kunci sumber.
 */
export function jalurSumber(kunci: string): JalurRelasi[] {
  return JALUR_WHITELIST[kunci] ?? [];
}

/**
 * Ubah nama model Prisma menjadi alias jalur (snake_case).
 *
 * `DokumenUpload` → `dokumen_upload`, `MProvinsi` → `m_provinsi`.
 * Alias ini SAMA dengan kunci dataset registry, jadi jalurnya konsisten
 * antar tabel.
 *
 * @param model Nama model.
 */
export function aliasModel(model: string): string {
  return model
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

/**
 * Satu langkah relasi beserta alias jalurnya.
 *
 * Alias selalu = nama model target (snake_case) ⇒ konsisten dengan kunci
 * dataset registry, dan unik per model asal (dua relasi ke model yang sama
 * tak mungkin terjadi di schema Prisma).
 */
export interface RelasiLangkah {
  /** Alias jalur (snake_case model target). */
  alias: string;
  /** Nama field relasi di Prisma (bukan alias). */
  prismaField: string;
  /** Sisi relasi terhadap model asal. */
  sisi: SisiRelasi;
  /** Nama model target. */
  target: string;
}

/**
 * Ambil semua langkah relasi milik sebuah model (naik + anak).
 *
 * @param model Nama model.
 */
export function langkahRelasi(model: string): RelasiLangkah[] {
  const meta = Prisma.dmmf.datamodel.models.find((item) => item.name === model);
  if (!meta) return [];
  const hasil: RelasiLangkah[] = [];
  for (const field of meta.fields) {
    if (field.kind !== 'object') continue;
    const dari = field.relationFromFields?.length ?? 0;
    hasil.push({
      alias: aliasModel(field.type),
      prismaField: field.name,
      sisi: dari > 0 ? 'naik' : 'anak',
      target: field.type,
    });
  }
  return hasil;
}

/**
 * Cari langkah relasi pada sebuah model berdasarkan alias jalur.
 *
 * @param model Nama model asal.
 * @param alias Alias jalur.
 */
export function cariLangkah(
  model: string,
  alias: string,
): RelasiLangkah | undefined {
  return langkahRelasi(model).find((item) => item.alias === alias);
}

/**
 * Ambil daftar field scalar beserta tipe Prisma-nya.
 *
 * @param model Nama model.
 */
export function scalarModel(model: string): Set<string> {
  return new Set(scalarTipe(model).keys());
}

/**
 * Ambil peta field scalar → tipe Prisma sebuah model.
 *
 * Dipakai untuk menentukan tipe logis field yang dibaca lewat relasi
 * (mis. `total_invoice` dari tabel `pembayaran`).
 *
 * @param model Nama model.
 */
export function scalarTipe(model: string): Map<string, string> {
  const meta = Prisma.dmmf.datamodel.models.find((item) => item.name === model);
  const hasil = new Map<string, string>();
  if (!meta) return hasil;
  for (const field of meta.fields) {
    if (field.kind === 'scalar') hasil.set(field.name, field.type);
  }
  return hasil;
}

/**
 * Filter baris aktif untuk sebuah model (soft delete / flag aktif).
 *
 * Baris anak yang tak difilter akan ikut teragregasi ke metrik — itu
 * jebakan: total invoice report ≠ total invoice di DB.
 *
 * Konvensi (sama dengan `barisAktif` pada registry dataset):
 * - `deleted_at` → `{ deleted_at: null }`
 * - `is_deleted` → `{ is_deleted: false }`
 * - `aktif_record` → `{ aktif_record: true }`
 * - tak ada kolomnya → tak difilter
 *
 * @param model Nama model.
 */
export function filterBarisAktif(model: string): Record<string, unknown> | undefined {
  const meta = Prisma.dmmf.datamodel.models.find((item) => item.name === model);
  if (!meta) return undefined;
  const nama = meta.fields
    .filter((field) => field.kind === 'scalar')
    .map((field) => field.name);
  if (nama.includes('deleted_at')) return { deleted_at: null };
  if (nama.includes('is_deleted')) return { is_deleted: false };
  if (nama.includes('aktif_record')) return { aktif_record: true };
  return undefined;
}
