import type { Prisma } from '@prisma/client';
import { DEFAULT_ORDER_TYPE, DEFAULT_PAGE_LIMIT } from '@pssp/shared';

/**
 * Query builder generik untuk endpoint list.
 *
 * Paritas dengan legacy:
 * - default `limit = 100` (`MAX_RECORD_COUNT`),
 * - default order mengikuti modul (Siswa `id DESC`, Beasiswa `nama ASC`),
 * - search multi-kolom memakai operator LIKE (case-insensitive),
 * - filter per-field lewat query string (mis. `?provinsi=Papua`).
 */

/** Batas atas jumlah baris per halaman — melindungi database dari abuse. */
export const MAX_PAGE_LIMIT = 500;

/**
 * Escaping karakter wildcard SQL.
 *
 * PostgreSQL LIKE memperlakukan `%` (cocok semua) dan `_` (cocok satu karakter)
 * sebagai wildcard. Kalau term search memuat karakter itu, pengguna yang
 * mengetik `100%` akan melihat semua baris — bukan yang dimaksud.
 * Backslash adalah karakter escape bawaan PostgreSQL untuk LIKE.
 */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Opsi konstruksi query builder — parameter list digabung dalam satu objek. */
export interface BuildListQueryOptions {
  /** Kolom teks yang boleh dicari (daftar persis seperti legacy). */
  searchableColumns: readonly string[];
  /**
   * Kolom numerik (mis. `id`) yang ikut dicari.
   * PostgreSQL tidak bisa LIKE pada kolom numerik, jadi term yang seluruhnya
   * angka dicocokkan dengan kesamaan, term lain mengabaikan kolom ini.
   */
  numericSearchColumns?: readonly string[];
  /**
   * Kolom enum yang ikut dicari (mis. `jkelamin`).
   * Prisma tidak mendukung `contains` pada enum, jadi nilainya dicocokkan di
   * aplikasi: bila ada nilai enum yang memuat term (case-insensitive),
   * baris dengan nilai tersebut ikut cocok.
   */
  enumSearchColumns?: Readonly<Record<string, readonly string[]>>;
  /**
   * Kolom tanggal yang ikut dicari (mis. `tanggallahir`).
   * Prisma tidak mendukung `contains` pada tanggal. Term berformat
   * `YYYY-MM-DD` dicocokkan sebagai rentang hari; term lain mengabaikan kolom.
   */
  dateSearchColumns?: readonly string[];
  /**
   * Kolom relasi yang ikut dicari (mis. `siswa.nama`).
   *
   * Bentuknya: `{ namaRelasi: [kolom, ...] }`. Prisma bisa searching lewat
   * relasi (`siswa: { OR: [...] }`) — berbeda dari search di kolom datar.
   * Legacy `BeasiswaController` searched 14 kolom `siswa.*` — tanpa ini
   * paritas search Beasiswa tidak tercapai.
   */
  relationSearchColumns?: Readonly<Record<string, readonly string[]>>;
  /**
   * Kolom enum di dalam relasi (mis. `siswa.jkelamin`).
   * Prisma tidak mendukung `contains` pada enum, jadi dicocokkan lewat daftar
   * nilainya.
   */
  relationEnumSearchColumns?: Readonly<
    Record<string, Readonly<Record<string, readonly string[]>>>
  >;
  /**
   * Kolom tanggal di dalam relasi (mis. `siswa.tanggallahir`).
   */
  relationDateSearchColumns?: Readonly<Record<string, readonly string[]>>;
  /**
   * Kolom numerik bulat di dalam relasi (mis. `siswa.id`).
   */
  relationNumericSearchColumns?: Readonly<Record<string, readonly string[]>>;
  /**
   * Kolom DECIMAL di dalam tabel (mis. `ipk`, `biaya_hidup`).
   *
   * Prisma tidak mendukung `contains` pada Decimal — term berupa angka
   * dicocokkan dengan kesamaan numerik, term lain mengabaikan kolom ini.
   */
  decimalSearchColumns?: readonly string[];
  /**
   * Kolom INTEGER di dalam tabel (mis. `tahun_dimulai_beasiswa`).
   * D analogue dengan kolom DECIMAL: dicocokkan dengan kesamaan numerik.
   */
  intSearchColumns?: readonly string[];
  /**
   * Filter per-field yang diterapkan ke KOLOM RELASI, bukan kolom tabel.
   *
   * Bentuk: `{ provinsi: { relation: 'siswa', column: 'provinsi' } }`.
   *
   * Dipakai untuk kolom yang **snapshot** (diisi dari input klien) seperti
   * `beasiswa.provinsi` — kolom itu bisa stale/kosong setelah siswa dipindah
   * wilayah, sedangkan row-scope legacy & agregasi dashboard memakai relasi
   * `siswa.provinsi`. Supaya globe, KPI, dan drill-down konsisten, filter
   *nya harus lewat relasi yang sama.
   */
  relationFilters?: Readonly<Record<string, { relation: string; column: string }>>;
  /**
   * Filter per-field yang harus cocok **PERSIS** (bukan `contains`).
   *
   * Bentuk: `{ status_pembayaran: 'Belum Dibayar' }`. Nilai yang diberikan
   * dibandingkan sama persis (case-insensitive untuk kolom teks).
   *
   * Bedanya dengan `filters`: `filters` memakai `equals` — yang sebenarnya
   * sudah persis untuk kolom teks. Tapi kolom INTEGER (`tahun_akademik`)
   * menerima string dari query string, dan `equals` dengan string tak
   * cocok dengan kolom int. `exactFilters` menormalkan nilainya lebih dulu
   * supaya tipe-nya cocok dengan kolom target.
   */
  exactFilters?: Readonly<Record<string, string | number | boolean | undefined>>;
  /** Field yang boleh jadi dasar sorting. */
  allowedOrderColumns: readonly string[];
  /**
   * Field filter yang bertipe enum — nilainya harus salah satu dari daftar
   * ini. Nilai di luar daftar diabaikan (bukan error), karena Prisma menolak
   * nilai enum tak dikenal dengan error internal.
   */
  enumFilterFields?: Readonly<Record<string, readonly string[]>>;
  /** Urutan default modul. */
  defaultOrder: Record<string, 'asc' | 'desc'>;
  /** Field yang boleh dipakai sebagai filter per-field. */
  filterableFields?: readonly string[];
  /** Term pencarian multi-kolom. */
  search?: string;
  /** Halaman yang diminta (dimulai dari 1). */
  page?: number;
  /** Jumlah baris per halaman. */
  limit?: number;
  /** Kolom dasar sorting. */
  orderby?: string;
  /** Arah sorting. */
  ordertype?: 'asc' | 'desc';
  /** Filter per-field, mis. `{ provinsi: 'Papua' }`. */
  filters?: Record<string, string | undefined>;
}

/** Hasil query builder. */
export interface BuiltListQuery {
  where: Prisma.SiswaWhereInput;
  orderBy: Record<string, 'asc' | 'desc'>;
  skip: number;
  take: number;
  page: number;
  limit: number;
}

/**
 * Ubah nilai pagination menjadi bilangan bulat positif yang aman.
 *
 * `NaN`, `Infinity`, dan nilai non-numeric jatuh ke nilai bawaan — Prisma
 * menolak nilai tak valid dengan error internal (HTTP 500).
 *
 * @param nilai Nilai mentah (bisa `NaN`).
 * @param bawaan Nilai yang dipakai bila input tak valid.
 */
function toPositiveInt(nilai: number | undefined, bawaan: number): number {
  if (nilai === undefined || !Number.isFinite(nilai)) return bawaan;
  const bulat = Math.trunc(nilai);
  return bulat < 1 ? 1 : bulat;
}

/**
 * Ubah term search menjadi BigInt bila muat dalam rentang int8 PostgreSQL.
 * Nilai di luar rentang menghasilkan `null` (kolom diabaikan, bukan error).
 */
function toSafeBigInt(term: string): bigint | null {
  try {
    const kandidat = BigInt(term);
    const MIN_INT8 = -(2n ** 63n);
    const MAX_INT8 = 2n ** 63n - 1n;
    return kandidat >= MIN_INT8 && kandidat <= MAX_INT8 ? kandidat : null;
  } catch {
    return null;
  }
}

/**
 * Ubah term search menjadi Number untuk kolom DECIMAL / INTEGER.
 * Term yang bukan angka menghasilkan `null` (kolom diabaikan, bukan error).
 */
function toSafeNumber(term: string): number | null {
  if (!/^-?\d+(\.\d+)?$/.test(term)) return null;
  const nilai = Number(term);
  return Number.isFinite(nilai) ? nilai : null;
}

/**
 * Ubah term search menjadi integer yang muat di rentang INT4 PostgreSQL.
 *
 * Kolom INTEGER Prisma dipetakan ke `int4` (32-bit). Nilai di luar rentang
 * (±2.147.483.647) membuat Prisma membalas error internal → HTTP 500.
 * Jadi term yang terlalu besar harus DIABAIKAN, bukan diteruskan.
 */
function toSafeInt32(term: string): number | null {
  if (!/^-?\d+$/.test(term)) return null;
  const nilai = Number(term);
  if (!Number.isSafeInteger(nilai)) return null;
  const MAX_INT32 = 2_147_483_647;
  if (nilai > MAX_INT32 || nilai < -MAX_INT32) return null;
  return nilai;
}

/**
 * Bangun rentang satu hari untuk term berformat `YYYY-MM-DD`.
 * Tanggal yang tidak nyata (mis. `2026-13-45`) menghasilkan `null`.
 */
function toDayRange(term: string): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(term)) return null;
  const start = new Date(`${term}T00:00:00.000Z`);
  const end = new Date(`${term}T23:59:59.999Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return { start, end };
}

/**
 * Bangun predicate `where`, `orderBy`, `skip`, dan `take` dari query list.
 */
export function buildListQuery(options: BuildListQueryOptions): BuiltListQuery {
  // Pagination harus berupa bilangan bulat positif. Input tak valid (mis.
  // `page=abc` → NaN) tidak boleh lolos ke Prisma — sanitize di sini juga
  // supaya pemanggil yang tidak memakai middleware validasi tetap aman.
  const page = toPositiveInt(options.page, 1);
  const limit = Math.min(MAX_PAGE_LIMIT, toPositiveInt(options.limit, DEFAULT_PAGE_LIMIT));

  const conditions: Prisma.SiswaWhereInput[] = [];

  // Search multi-kolom: OR antar kolom yang dapat dicari.
  const search = options.search?.trim();
  if (search) {
    const escaped = escapeLike(search);
    const orConditions = options.searchableColumns.map((column) => ({
      [column]: { contains: escaped, mode: 'insensitive' },
    })) as Prisma.SiswaWhereInput[];

    // Kolom numerik hanya bisa dicocokkan Equality saat term-nya angka.
    // Term harus muat dalam rentang BigInt PostgreSQL (int8) — nilai di
    // luar rentang membuat Prisma membalas error internal (HTTP 500).
    const numericColumns = options.numericSearchColumns ?? [];
    if (numericColumns.length > 0 && /^\d+$/.test(search)) {
      const nilaiNumerik = toSafeBigInt(search);

      if (nilaiNumerik !== null) {
        for (const column of numericColumns) {
          orConditions.push(
            { [column]: nilaiNumerik } as unknown as Prisma.SiswaWhereInput,
          );
        }
      }
    }

    // Kolom DECIMAL & INTEGER: `contains` tidak didukung Prisma untuk tipe
    // numerik desimal/integer, jadi dicocokkan dengan kesamaan numerik bila
    // term-nya berupa angka.
    const decimalColumns = options.decimalSearchColumns ?? [];
    const intColumns = options.intSearchColumns ?? [];
    if (decimalColumns.length > 0 || intColumns.length > 0) {
      const nilaiDesimal = toSafeNumber(search);
      if (nilaiDesimal !== null) {
        for (const column of decimalColumns) {
          orConditions.push(
            { [column]: nilaiDesimal } as unknown as Prisma.SiswaWhereInput,
          );
        }
        for (const column of intColumns) {
          // Kolom INTEGER dipetakan ke `int4` — nilai di luar ±2.147.483.647
          // harus diabaikan, bukan diteruskan (Prisma balas 500).
          const nilaiInt = toSafeInt32(search);
          if (nilaiInt !== null) {
            orConditions.push(
              { [column]: nilaiInt } as unknown as Prisma.SiswaWhereInput,
            );
          }
        }
      }
    }

    // Kolom enum: `contains` tidak didukung Prisma untuk enum, jadi
    // dicocokkan lewat daftar nilainya.
    const enumColumns = options.enumSearchColumns ?? {};
    for (const [column, values] of Object.entries(enumColumns)) {
      const matched = values.filter((value) =>
        value.toLowerCase().includes(search.toLowerCase()),
      );
      if (matched.length > 0) {
        orConditions.push({ [column]: { in: [...matched] } } as unknown as Prisma.SiswaWhereInput);
      }
    }

    // Kolom tanggal: `contains` tidak didukung Prisma untuk DateTime.
    // Term berformat YYYY-MM-DD dicocokkan sebagai rentang satu hari.
    // Tanggal yang tidak nyata (mis. `2026-13-45`) diabaikan — bukan error.
    const dateColumns = options.dateSearchColumns ?? [];
    if (dateColumns.length > 0) {
      const rentang = toDayRange(search);
      if (rentang) {
        for (const column of dateColumns) {
          orConditions.push({
            [column]: { gte: rentang.start, lte: rentang.end },
          } as unknown as Prisma.SiswaWhereInput);
        }
      }
    }

    // Kolom pada RELASI (mis. `siswa.nama`). Legacy `BeasiswaController`
    // searched 14 kolom `siswa.*` — harus lewat relasi, bukan kolom datar.
    const relationColumns = options.relationSearchColumns ?? {};
    for (const [relation, columns] of Object.entries(relationColumns)) {
      const relationOr: Prisma.SiswaWhereInput[] = columns.map((column) => ({
        [column]: { contains: escaped, mode: 'insensitive' },
      })) as Prisma.SiswaWhereInput[];

      // Enum di dalam relasi.
      const relationEnums = options.relationEnumSearchColumns?.[relation] ?? {};
      for (const [column, values] of Object.entries(relationEnums)) {
        const matched = values.filter((value) =>
          value.toLowerCase().includes(search.toLowerCase()),
        );
        if (matched.length > 0) {
          relationOr.push({
            [column]: { in: [...matched] },
          } as unknown as Prisma.SiswaWhereInput);
        }
      }

      // Tanggal di dalam relasi.
      const relationDates = options.relationDateSearchColumns?.[relation] ?? [];
      if (relationDates.length > 0) {
        const rentang = toDayRange(search);
        if (rentang) {
          for (const column of relationDates) {
            relationOr.push({
              [column]: { gte: rentang.start, lte: rentang.end },
            } as unknown as Prisma.SiswaWhereInput);
          }
        }
      }

      // Numerik bulat di dalam relasi.
      const relationNums = options.relationNumericSearchColumns?.[relation] ?? [];
      if (relationNums.length > 0 && /^\d+$/.test(search)) {
        const nilaiNumerik = toSafeBigInt(search);
        if (nilaiNumerik !== null) {
          for (const column of relationNums) {
            relationOr.push({
              [column]: nilaiNumerik,
            } as unknown as Prisma.SiswaWhereInput);
          }
        }
      }

      if (relationOr.length > 0) {
        orConditions.push({
          [relation]: { OR: relationOr },
        } as unknown as Prisma.SiswaWhereInput);
      }
    }

    conditions.push({ OR: orConditions });
  }

  // Filter per-field (gaya legacy `?provinsi=Papua`).
  if (options.filters) {
    const enumFilters = options.enumFilterFields ?? {};

    for (const [field, value] of Object.entries(options.filters)) {
      if (value === undefined || value === '') continue;
      if (options.filterableFields && !options.filterableFields.includes(field)) continue;

      // Filter enum: nilainya harus salah satu dari daftar. Pencocokan
      // case-insensitive (paritas MySQL ENUM + collation `utf8_general_ci`),
      // lalu di-*canonical*-kan ke nilai enum MySQL — nilai enum PostgreSQL
      // sendiri case-sensitive, jadi `pria` tidak akan cocok dengan `Pria`.
      const allowedValues = enumFilters[field];
      if (allowedValues) {
        const kanonik = allowedValues.find(
          (item) => item.toLowerCase() === value.trim().toLowerCase(),
        );
        // Nilai di luar daftar diabaikan, bukan diteruskan ke Prisma
        // (yang akan menolak dengan error internal → HTTP 500).
        if (!kanonik) continue;
        conditions.push({ [field]: { equals: kanonik } } as Prisma.SiswaWhereInput);
        continue;
      }

      // Filter via RELASI — kolom snapshot (mis. `beasiswa.provinsi`) tak
      // boleh jadi dasar, karena bisa stale. Lihat catatan `relationFilters`.
      const relasi = options.relationFilters?.[field];
      if (relasi) {
        conditions.push({
          [relasi.relation]: {
            [relasi.column]: { equals: value, mode: 'insensitive' },
          },
        } as unknown as Prisma.SiswaWhereInput);
        continue;
      }

      // Kolom varchar: perbandingan case-insensitive agar sama dengan MySQL
      // legacy (`utf8_general_ci`). Tanpa ini `?provinsi=papua` tidak cocok
      // dengan baris `Papua`.
      conditions.push({
        [field]: { equals: value, mode: 'insensitive' },
      } as Prisma.SiswaWhereInput);
    }
  }

  // Filter per-field dengan pencocokan PERSIS.
  //
  // Dipakai untuk kolom yang butuh nilai literal (mis. `tahun_akademik`
  // bertipe INTEGER — query string selalu mengirim string, dan `equals`
  // dengan string tak cocok dengan kolom int). Nilai dinormalisasi lebih
  // dulu: string angka → number, "true"/"false" → boolean.
  if (options.exactFilters) {
    for (const [field, value] of Object.entries(options.exactFilters)) {
      if (value === undefined || value === '') continue;
      if (options.filterableFields && !options.filterableFields.includes(field)) continue;

      let normalized: string | number | boolean = value;
      if (typeof value === 'string') {
        const angka = toSafeNumber(value);
        if (angka !== null) {
          normalized = angka;
        } else if (value.toLowerCase() === 'true' || value.toLowerCase() === 'false') {
          normalized = value.toLowerCase() === 'true';
        }
      }

      // Kolom teks: `equals` + mode insensitive (paritas collation MySQL).
      // Kolom numerik/boolean: `equals` tanpa mode (Prisma menolaknya).
      if (typeof normalized === 'string') {
        conditions.push({
          [field]: { equals: normalized, mode: 'insensitive' },
        } as Prisma.SiswaWhereInput);
      } else {
        conditions.push({
          [field]: { equals: normalized },
        } as Prisma.SiswaWhereInput);
      }
    }
  }

  // Sorting: hanya kolom yang diizinkan; selain itu fallback ke default.
  let orderBy: Record<string, 'asc' | 'desc'> = options.defaultOrder;
  const requested = options.orderby?.trim().toLowerCase();
  if (requested && options.allowedOrderColumns.includes(requested)) {
    const direction =
      options.ordertype === 'asc'
        ? 'asc'
        : options.ordertype === 'desc'
          ? 'desc'
          : DEFAULT_ORDER_TYPE;
    orderBy = { [requested]: direction };
  }

  return {
    where:
      conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { AND: conditions },
    orderBy,
    skip: (page - 1) * limit,
    take: limit,
    page,
    limit,
  };
}
