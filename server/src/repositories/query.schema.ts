import { z } from 'zod';
import { JENIS_KELAMIN, KELULUSAN_TEPAT_WAKTU } from '@pssp/shared';

/**
 * Skema validasi parameter query untuk endpoint list.
 *
 * Tanpa validasi, `page=abc` membuat `Math.max(1, NaN)` = NaN sehingga Prisma
 * melempar error → HTTP 500. Nilai enum di luar daftar juga ditolak Prisma
 * dengan error internal. Yang benar: 422 dengan pesan per-field.
 */

/** Batas atas jumlah baris per halaman (harus sama dengan query builder). */
export const MAX_PAGE_LIMIT = 500;

/**
 * Halaman yang diminta.
 *
 * Nilai harus bilangan bulat positif. `page=1e999` menghasilkan `Infinity`,
 * jadi batas eksplisit dipakai agar tidak pernah jadi tak-terbatas.
 */
export const pageSchema = z.coerce
  .number({ error: 'Nomor halaman harus berupa angka' })
  .int('Nomor halaman harus bilangan bulat')
  .min(1, 'Nomor halaman minimal 1')
  .max(1_000_000, 'Nomor halaman terlalu besar')
  .optional();

/** Jumlah baris per halaman. */
export const limitSchema = z.coerce
  .number({ error: 'Jumlah baris harus berupa angka' })
  .int('Jumlah baris harus bilangan bulat')
  .min(1, 'Jumlah baris minimal 1')
  .max(MAX_PAGE_LIMIT, `Jumlah baris maksimal ${MAX_PAGE_LIMIT}`)
  .optional();

/** Arah sorting. */
export const orderTypeSchema = z
  .enum(['asc', 'desc'], { error: 'Arah sorting harus asc atau desc' })
  .optional();

/** Kolom dasar sorting (divalidasi lagi di query builder lewat allowlist). */
export const orderBySchema = z
  .string()
  .max(64, 'Kolom sorting terlalu panjang')
  .optional();

/** Term pencarian multi-kolom. */
export const searchSchema = z
  .string()
  .max(200, 'Kata kunci pencarian terlalu panjang')
  .optional();

/** Filter wilayah (tidak perlu batasan jumlah). */
export const wilayahSchema = z.string().max(255).optional();

/** Filter status siswa — nilainya harus salah satu dari enum legacy. */
export const statusSiswaSchema = z.string().max(50).optional();

/**
 * Filter jenis kelamin — enum MySQL, case-insensitive seperti collation
 * `utf8_general_ci`. Nilai di-canonical-kan ke huruf kapital ('Pria') supaya
 * cocok dengan nilai enum PostgreSQL yang case-sensitive.
 */
export const jenisKelaminSchema = z
  .enum(
    JENIS_KELAMIN.map((nilai) => nilai.toLowerCase()) as unknown as [
      (typeof JENIS_KELAMIN)[number],
      ...(typeof JENIS_KELAMIN)[number][],
    ],
    { error: 'Jenis kelamin harus Pria atau Wanita' },
  )
  .transform((nilai) => nilai.charAt(0).toUpperCase() + nilai.slice(1).toLowerCase())
  .optional();

/**
 * Filter kelulusan tepat waktu — enum MySQL, case-insensitive.
 * Nilai di-canonical-kan ke 'Ya' / 'Tidak'.
 */
export const kelulusanTepatWaktuSchema = z
  .enum(
    KELULUSAN_TEPAT_WAKTU.map((nilai) => nilai.toLowerCase()) as unknown as [
      (typeof KELULUSAN_TEPAT_WAKTU)[number],
      ...(typeof KELULUSAN_TEPAT_WAKTU)[number][],
    ],
    { error: 'Kelulusan tepat waktu harus Ya atau Tidak' },
  )
  .transform((nilai) => nilai.charAt(0).toUpperCase() + nilai.slice(1).toLowerCase())
  .optional();

/** Filter bebas (kolom varchar) — panjang dibatasi agar aman. */
export const filterTextSchema = z.string().max(255).optional();

/**
 * Filter ketersediaan berkas dokumen (transkrip/invoice): `ada` atau
 * `belum`. Diterapkan setelah pengumpulan dokumen, bukan di kolom tabel.
 */
export const ketersediaanDokumenSchema = z.enum(['ada', 'belum']).optional();

/** Skema query list Siswa. */
export const siswaQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  provinsi: wilayahSchema,
  kabkota: wilayahSchema,
  jkelamin: jenisKelaminSchema,
});

/** Skema query list Beasiswa. */
export const beasiswaQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  field: filterTextSchema,
  value: filterTextSchema,
  status_siswa: statusSiswaSchema,
  status_beasiswa: filterTextSchema,
  status_universitas: filterTextSchema,
  provinsi: wilayahSchema,
  negara: filterTextSchema,
  universitas: filterTextSchema,
  jurusan: filterTextSchema,
  jenjang_pendidikan: filterTextSchema,
  kelulusan_tepat_waktu: kelulusanTepatWaktuSchema,
  transkrip: ketersediaanDokumenSchema,
  invoice: ketersediaanDokumenSchema,
});

/**
 * Skema query list Pembayaran (Invoice & Transkrip).
 *
 * `status_pembayaran_exact` dipakai untuk filter status PERSIS (3 nilai
 * legacy: "Belum Dibayar", "Siap Dibayar", "Sudah Dibayar") — nilainya
 * di-canonical-kan supaya case-insensitive seperti collation MySQL.
 */
export const pembayaranQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  field: filterTextSchema,
  value: filterTextSchema,
  status_pembayaran: filterTextSchema,
  status_pembayaran_exact: filterTextSchema,
  tahun_akademik: filterTextSchema,
  semester: filterTextSchema,
  jenjang: filterTextSchema,
  provinsi: wilayahSchema,
  siswa_id: filterTextSchema,
});

/**
 * Skema query list Arsip & Dokumen (`dokumen`).
 *
 * Filter `provinsi` diterapkan lewat relasi `siswa` (lihat service), bukan
 * kolom snapshot `dokumen.Provinsi` yang bisa basi.
 */
export const dokumenQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  provinsi: wilayahSchema,
  siswa_id: filterTextSchema,
  tahun_akademik: filterTextSchema,
  jenjang: filterTextSchema,
  status_transkrip: filterTextSchema,
  status_invoice: filterTextSchema,
});

/**
 * Skema query list Upload Dokumen (`dokumen_upload`).
 *
 * `tahun_akademik` berupa INTEGER di database — nilainya divalidasi ketat
 * supaya string non-angka tidak diteruskan ke Prisma (HTTP 500).
 */
export const dokumenUploadQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  document_type_id: filterTextSchema,
  siswa_id: filterTextSchema,
  tahun_akademik: filterTextSchema,
  jenjang: filterTextSchema,
  semester: filterTextSchema,
  status: filterTextSchema,
});

/**
 * Skema query list Alumni.
 *
 * `tahun_wisuda` berupa INTEGER di database — nilainya divalidasi ketat
 * supaya string non-angka tidak diteruskan ke Prisma (HTTP 500).
 */
export const alumniQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  status_pekerjaan: filterTextSchema,
  asal_provinsi: filterTextSchema,
  nama_program_beasiswa: filterTextSchema,
  tahun_wisuda: z.coerce
    .number({ error: 'Tahun wisuda harus berupa angka' })
    .int('Tahun wisuda harus bilangan bulat')
    .min(1900, 'Tahun wisuda minimal 1900')
    .max(3000, 'Tahun wisuda terlalu besar')
    .optional(),
});

/** Operator filter laporan (whitelist — bukan string bebas). */
export const laporanOpSchema = z.enum([
  'eq',
  'neq',
  'contains',
  'in',
  'gte',
  'lte',
  'between',
  'isNull',
  'notNull',
]);

/** Agregasi metrik laporan (whitelist). */
export const laporanAgregatSchema = z.enum([
  'sum',
  'avg',
  'min',
  'max',
  'count',
  'distinct',
]);

/**
 * Skema filter laporan.
 *
 * `value` dibatasi 255 karakter; `in` maksimal 50 item. Field divalidasi
 * lagi di service terhadap whitelist registry.
 */
export const laporanFilterSchema = z.object({
  field: z.string().min(1).max(64),
  op: laporanOpSchema,
  value: z
    .union([
      z.string().max(255),
      z.number(),
      z.boolean(),
      z.array(z.union([z.string().max(255), z.number()])).max(50),
      z.null(),
    ])
    .optional(),
});

/** Skema metrik laporan. */
export const laporanMetrikSchema = z.object({
  field: z.string().min(1).max(64),
  agregat: laporanAgregatSchema,
});

/**
 * Skema body `POST /api/reports/query`.
 *
 * Dimensi baris 1–2, dimensi kolom 0–1, metrik 1–4.
 */
export const reportsQuerySchema = z.object({
  dataset: z.string().min(1).max(64),
  dimensi: z.array(z.string().min(1).max(64)).min(1).max(2),
  kolom: z.array(z.string().min(1).max(64)).max(1).default([]),
  metrik: z.array(laporanMetrikSchema).min(1).max(4),
  filter: z.array(laporanFilterSchema).max(20).default([]),
  sort: z
    .object({
      field: z.string().min(1).max(64),
      arah: z.enum(['asc', 'desc']),
    })
    .optional(),
  limit: z.coerce
    .number({ error: 'Limit harus berupa angka' })
    .int('Limit harus bilangan bulat')
    .min(1, 'Limit minimal 1')
    .max(500, 'Limit maksimal 500')
    .optional(),
});

/**
 * Skema konfigurasi report tersimpan (JSONB `konfigurasi`).
 *
 * Sama dengan body query, tanpa `dataset` (dataset disimpan terpisah).
 */
export const reportsKonfigurasiSchema = z.object({
  dimensi: z.array(z.string().min(1).max(64)).min(1).max(2),
  kolom: z.array(z.string().min(1).max(64)).max(1).default([]),
  metrik: z.array(laporanMetrikSchema).min(1).max(4),
  filter: z.array(laporanFilterSchema).max(20).default([]),
  sort: z
    .object({
      field: z.string().min(1).max(64),
      arah: z.enum(['asc', 'desc']),
    })
    .optional(),
  chart: z.string().min(1).max(32).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

/** Skema body simpan report baru. */
export const reportsSimpanSchema = z.object({
  nama: z.string().trim().min(1, 'Nama report wajib diisi').max(255),
  dataset: z.string().min(1).max(64),
  konfigurasi: reportsKonfigurasiSchema,
});

/** Skema body ubah report (semua field opsional). */
export const reportsUbahSchema = z.object({
  nama: z.string().trim().min(1, 'Nama report wajib diisi').max(255).optional(),
  dataset: z.string().min(1).max(64).optional(),
  konfigurasi: reportsKonfigurasiSchema.optional(),
});

/** Skema query endpoint nilai unik satu field. */
export const laporanNilaiQuerySchema = z.object({
  dataset: z.string().min(1).max(64),
  field: z.string().min(1).max(64),
});

/** Skema body duplikasi report (nama baru opsional). */
export const reportsDuplikatSchema = z.object({
  nama: z.string().trim().min(1, 'Nama report wajib diisi').max(255).optional(),
});

/**
 * Skema query list log aplikasi / jejak audit.
 *
 * `action` dibatasi 32 karakter (nilai `INSERT`/`UPDATE`/`DELETE`),
 * `table_name` dibatasi 64 karakter (nama tabel).
 */
export const logQuerySchema = z.object({
  page: pageSchema,
  limit: limitSchema,
  ordertype: orderTypeSchema,
  action: z.string().max(32).optional(),
  table_name: z.string().max(64).optional(),
});

/** Filter status siswa — nilai enum legacy. */
const statusSiswaAnalyticsSchema = z.string().max(50).optional();

/** Filter status beasiswa — nilai enum legacy. */
const statusBeasiswaAnalyticsSchema = z.string().max(50).optional();

/**
 * Skema query endpoint analytics dashboard.
 *
 * Semua filter bersifat opsional. Filter bersifat AND dengan row-scope
 * server — memilih provinsi di luar wilayah user hanya menghasilkan data
 * kosong, bukan data lintas wilayah.
 */
export const dashboardAnalyticsQuerySchema = z.object({
  provinsi: wilayahSchema,
  status_siswa: statusSiswaAnalyticsSchema,
  status_beasiswa: statusBeasiswaAnalyticsSchema,
  jenjang_pendidikan: filterTextSchema,
  negara: filterTextSchema,
});

/**
 * Skema query endpoint dashboard demografi (R25).
 *
 * 8 filter yang saling terintegrasi: provinsi ↔ kabkota bersarang;
 * program, tahun, jenjang, negara independen. Semua filter AND.
 */
export const dashboardDemografiQuerySchema = z.object({
  program_beasiswa: filterTextSchema,
  tahun_angkatan: z.coerce
    .number({ error: 'Tahun angkatan harus berupa angka' })
    .int('Tahun angkatan harus bilangan bulat')
    .min(1900, 'Tahun angkatan minimal 1900')
    .max(2100, 'Tahun angkatan maksimal 2100')
    .optional(),
  jenjang_pendidikan: filterTextSchema,
  negara: filterTextSchema,
  provinsi: wilayahSchema,
  kabkota: filterTextSchema,
  status_siswa: statusSiswaAnalyticsSchema,
  gender: z.enum(['Pria', 'Wanita']).optional(),
});

/**
 * Skema query endpoint "lembar provinsi" (R21).
 *
 * `provinsi` boleh polos ("Papua") atau berprefiks ("Provinsi Papua") —
 * server menormalkan keduanya ke satu wilayah kanonik.
 *
 * Filter dimensi baru (kabkota, kampus, jurusan, gender, program) dipakai
 * saat pengguna memilih "Jadikan filter halaman" dari panel rincian.
 */
export const dashboardProvinsiQuerySchema = z.object({
  /**
   * Mode lembar: `semua` = ringkasan lintas provinsi (D7), `provinsi` = satu
   * provinsi (default).
   */
  mode: z.enum(['semua', 'provinsi']).optional(),
  provinsi: wilayahSchema,
  status_siswa: statusSiswaAnalyticsSchema,
  status_beasiswa: statusBeasiswaAnalyticsSchema,
  jenjang_pendidikan: filterTextSchema,
  negara: filterTextSchema,
  kabkota: filterTextSchema,
  kampus: filterTextSchema,
  jurusan: filterTextSchema,
  gender: z.enum(['Pria', 'Wanita']).optional(),
  program: filterTextSchema,
});

/**
 * Skema query drill-down Analysis (klik satu baris grafik).
 *
 * `dimensi` + `nilai` adalah irisan yang diklik; filter lain sama dengan
 * endpoint analytics supaya jumlah detail selalu cocok dengan angka grafik.
 */
export const dashboardAnalyticsDetailQuerySchema = z.object({
  dimensi: z.enum([
    'provinsi',
    'status_siswa',
    'status_beasiswa',
    'jenjang',
    'negara',
    'kelanjutan',
    // Dimensi baru R21 — panel detail per provinsi.
    'kabkota',
    'kampus',
    'jurusan',
    'gender',
    'program',
  ]),
  nilai: z.string().min(1).max(255),
  provinsi: wilayahSchema,
  status_siswa: statusSiswaAnalyticsSchema,
  status_beasiswa: statusBeasiswaAnalyticsSchema,
  jenjang_pendidikan: filterTextSchema,
  negara: filterTextSchema,
  // Filter dimensi baru R21 — aktif saat panel rincian dipakai di dalam
  // lembar provinsi (jumlah detail harus sama dengan angka panel).
  kabkota: filterTextSchema,
  kampus: filterTextSchema,
  jurusan: filterTextSchema,
  gender: z.enum(['Pria', 'Wanita']).optional(),
  program: filterTextSchema,
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  q: z.string().max(120).optional(),
  f_jenjang: z.string().max(120).optional(),
  f_status_siswa: z.string().max(120).optional(),
  f_status_beasiswa: z.string().max(120).optional(),
  // Tahun masuk: angka 4 digit, atau "__kosong" untuk baris tanpa tahun.
  f_tahun: z
    .string()
    .max(20)
    .regex(/^(\d{4}|__kosong)$/, 'Tahun masuk harus 4 digit atau __kosong')
    .optional(),
});


/**
 * Filter teks pendek untuk kolom relasi (mis. `universitas_id`).
 *
 * Nilai tetap string di query string; service yang mengubahnya ke BigInt
 * setelah divalidasi, karena `BigInt("abc")` melempar error.
 */
const idFilterSchema = z
  .string()
  .regex(/^\d{1,18}$/, 'ID harus berupa angka')
  .optional();

/** Skema query list Profil Universitas. */
export const universitasQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  negara: filterTextSchema,
  status_universitas: filterTextSchema,
});

/** Skema query list Jurusan. */
export const jurusanQuerySchema = z.object({
  search: searchSchema,
  page: pageSchema,
  limit: limitSchema,
  orderby: orderBySchema,
  ordertype: orderTypeSchema,
  universitas_id: idFilterSchema,
});

/**
 * Skema pencocokan nama kampus/jurusan dengan data mahasiswa aktif.
 *
 * Dipakai form Tambah/Ubah universitas & jurusan untuk memperlihatkan
 * berapa mahasiswa aktif yang akan terhubung ke nama yang diketik, dan
 * untuk memperingatkan nama katalog yang sudah ada.
 */
export const cocokAkademikQuerySchema = z.object({
  nama: z.string().trim().max(200).optional().default(''),
  universitas_id: idFilterSchema,
  jurusan: z.string().trim().max(200).optional().default(''),
  kecualikan_universitas_id: idFilterSchema,
  kecualikan_jurusan_id: idFilterSchema,
});
