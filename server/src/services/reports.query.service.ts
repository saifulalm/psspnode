import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import {
  namaKabkotaTampil,
  normalisasiKabkota,
  normalisasiProvinsi,
} from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { validationError } from '../lib/errors';
import {
  buildAlumniScopePredicate,
  buildRelationScopePredicate,
  buildSiswaScopePredicate,
} from './scope.service';
import {
  type Agregat,
  type DatasetReport,
  type FieldReport,
  DATASET_REGISTRY,
  FIELD_BARIS,
  ambilDataset,
  cariField,
  daftarField,
} from './reports.dataset';

/**
 * Service query Report Center (R26) — SATU engine pivot generik untuk 6
 * dataset.
 *
 * Prinsip (spec R26 §6.2–§6.7):
 * - Row-scope ditegakkan DI SINI (service layer), sebelum agregasi. Semua
 *   angka berasal dari himpunan baris yang sama.
 * - Dimensi geografis pada dataset berelasi (`beasiswa`, `pembayaran`,
 *   `dokumen`, `dokumen_upload`) dibaca dari RELASI `siswa`, bukan kolom
 *   snapshot yang bisa basi (paritas R11).
 * - Filter baris aktif per dataset mengikuti modul asalnya
 *   (`deleted_at IS NULL` / `is_deleted = false`).
 * - Matriks pivot memakai SATU metrik utama (index 0). Metrik lain tampil
 *   sebagai angka agregat per baris (`baris[].metrik`), tanpa pemecahan
 *   kolom.
 * - Sel tanpa baris = `null` (bukan 0). Angka nol tetap `0`.
 *
 * Implementasi memakai `findMany` + agregasi di memori, bukan `groupBy`
 * Prisma: butuh beberapa agregasi berbeda (sum/avg/min/max/distinct) per
 * metrik DAN grouping 2 dimensi sekaligus — `groupBy` Prisma tak bisa
 *-expressing itu tanpa banyak query terpisah. Volume data kecil (1.702
 * baris `beasiswa`, 2.327 `pembayaran`), jadi agregasi di memori aman.
 */

/** Operation filter yang didukung (spec R26 §6.2). */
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

/** Satu filter laporan. */
export interface FilterReport {
  field: string;
  op: OpFilter;
  value?: string | number | boolean | (string | number)[] | null;
}

/** Satu metrik laporan. */
export interface MetrikReport {
  field: string;
  agregat: Agregat;
}

/** Pengurutan hasil pivot. */
export interface SortReport {
  /** `total` (metrik utama) atau nama field dimensi. */
  field: string;
  arah: 'asc' | 'desc';
}

/** Parameter query pivot. */
export interface QueryReportParams {
  dataset: string;
  dimensi: string[];
  kolom: string[];
  metrik: MetrikReport[];
  filter: FilterReport[];
  sort?: SortReport;
  limit?: number;
}

/** Meta kolom pivot. */
export interface KolomPivot {
  field: string;
  label: string;
  labelEn: string;
  kunci?: string;
  nilai: string[];
}

/** Satu baris pivot. */
export interface BarisPivot {
  /** Label tiap dimensi baris (1–2 label). */
  nilai: string[];
  /** Sel matriks: `sel[0][kolomIndex]` — `null` = tak ada baris. */
  sel: (number | null)[][];
  /** Agregat tiap metrik pada baris ini (tanpa pemecahan kolom). */
  metrik: (number | null)[];
}

/** Meta metrik pivot. */
export interface MetrikPivot {
  field: string;
  label: string;
  labelEn: string;
  kunci?: string;
  agregat: Agregat;
  satuan: string;
}

/** Hasil pivot lengkap. */
export interface HasilPivot {
  dataset: string;
  kolom: KolomPivot[];
  baris: BarisPivot[];
  metrik: MetrikPivot[];
  /** Jumlah baris dalam cakupan (setelah filter). */
  total: number;
  /** Satuan hitungan total. */
  basis: 'baris' | 'peserta';
  meta: {
    barisTersaring: number;
    barisDatar: number;
    terpotong: boolean;
    took: number;
  };
}

/** Label untuk nilai kosong. */
const KOSONG = '(Tidak Diisi)';

/** Batas atas jumlah baris pivot yang dikembalikan. */
const BATAS_LIMIT = 500;

/** Batas atas jumlah nilai unik per field (endpoint `/nilai`). */
export const BATAS_NILAI = 200;

/**
 * Satuan display per agregat.
 *
 * @param agregat Agregasi yang dipakai.
 * @param tipe Tipe logis field.
 */
function satuanAgregat(agregat: Agregat, tipe: FieldReport['tipe']): string {
  if (agregat === 'count') return 'baris';
  if (agregat === 'distinct') return 'nilai unik';
  if (tipe === 'tahun') return 'tahun';
  return '';
}

/**
 * Konversi nilai DB (Decimal/Date/string) menjadi angka.
 *
 * Decimal harus jadi number (JSON tak boleh Decimal). `null` tetap `null`
 * supaya "tak ada data" tak berubah jadi 0.
 *
 * @param nilai Nilai mentah dari Prisma.
 */
function keAngka(nilai: unknown): number | null {
  if (nilai === null || nilai === undefined) return null;
  if (nilai instanceof Date) return nilai.getTime();
  if (typeof nilai === 'bigint') return Number(nilai);
  if (typeof nilai === 'number') return Number.isFinite(nilai) ? nilai : null;
  if (typeof nilai === 'string') {
    const angka = Number(nilai);
    return Number.isFinite(angka) ? angka : null;
  }
  // Decimal Prisma: punya `toNumber()` pada prototype.
  const mungkinDecimal = nilai as { toNumber?: () => number };
  if (typeof mungkinDecimal.toNumber === 'function') {
    const angka = mungkinDecimal.toNumber();
    return Number.isFinite(angka) ? angka : null;
  }
  return null;
}

/**
 * Bulatkan angka floating point (hasil bagi) agar payload JSON rapi.
 *
 * 4 desimal cukup untuk IPK, nominal, dan rata-rata; jumlah bulat tak
 * tersentuh.
 *
 * @param angka Angka sumber.
 */
function bulatkan(angka: number): number {
  if (!Number.isFinite(angka)) return 0;
  if (Number.isInteger(angka)) return angka;
  return Math.round(angka * 10_000) / 10_000;
}

/**
 * Field geografis yang dibaca dari relasi `siswa`.
 *
 * @param dataset Entri registry.
 * @param field Nama field.
 */
function lewatRelasi(dataset: DatasetReport, field: string): boolean {
  if (dataset.scope !== 'relasi') return false;
  return field === 'provinsi' || field === 'kabkota' || field === 'jkelamin';
}

/**
 * Normalisasi label nilai dimensi.
 *
 * Wilayah dinormalisasi supaya "Papua" dan "Provinsi Papua" tak terpecah
 * jadi dua baris (jebakan spec §10).
 *
 * @param field Nama field dimensi.
 * @param nilai Nilai mentah.
 */
function labelNilai(field: string, nilai: unknown): string {
  if (nilai === null || nilai === undefined || nilai === '') return KOSONG;
  const teks = String(nilai);
  if (field === 'provinsi' || field === 'asal_provinsi') {
    return normalisasiProvinsi(teks) || KOSONG;
  }
  if (field === 'kabkota' || field === 'kab_kota') {
    return namaKabkotaTampil(teks) || KOSONG;
  }
  return teks;
}

/**
 * Bangun `where` row-scope + baris aktif untuk satu dataset.
 *
 * @param dataset Entri registry.
 * @param user User login.
 */
function whereScope(
  dataset: DatasetReport,
  user: CurrentUser,
): Prisma.SiswaWhereInput {
  const barisAktif =
    dataset.barisAktif === 'is_deleted'
      ? { is_deleted: false }
      : { deleted_at: null };

  const scope =
    dataset.scope === 'relasi'
      ? buildRelationScopePredicate<Prisma.SiswaWhereInput>(user)
      : dataset.scope === 'siswa'
        ? buildSiswaScopePredicate<Prisma.SiswaWhereInput>(user)
        : buildAlumniScopePredicate<Prisma.SiswaWhereInput>(user);

  return { AND: [barisAktif, scope] } as Prisma.SiswaWhereInput;
}

/**
 * Validasi dimensi: field wajib dikenal & berstatus dimensi.
 *
 * @param dataset Entri registry.
 * @param field Nama field.
 */
function validasiDimensi(dataset: DatasetReport, field: string): FieldReport {
  const meta = cariField(dataset, field);
  if (!meta || meta.klasifikasi !== 'dimensi') {
    throw validationError('Dimensi tidak dikenal', {
      dimensi: `Field "${field}" bukan dimensi yang tersedia`,
    });
  }
  return meta;
}

/**
 * Validasi metrik: field dikenal, berstatus metrik, dan agregatnya diizinkan.
 *
 * @param dataset Entri registry.
 * @param metrik Metrik yang diminta.
 */
function validasiMetrik(dataset: DatasetReport, metrik: MetrikReport): FieldReport {
  if (metrik.field === FIELD_BARIS) {
    if (metrik.agregat !== 'count') {
      throw validationError('Agregasi tidak valid', {
        metrik: 'Metrik jumlah baris hanya boleh memakai agregasi count',
      });
    }
    return {
      field: FIELD_BARIS,
      kolom: FIELD_BARIS,
      klasifikasi: 'metrik',
      tipe: 'angka',
      label: 'Jumlah Baris',
      labelEn: 'Row Count',
      agregat: ['count'],
    };
  }

  const meta = cariField(dataset, metrik.field);
  if (!meta || meta.klasifikasi !== 'metrik') {
    throw validationError('Metrik tidak dikenal', {
      metrik: `Field "${metrik.field}" bukan metrik yang tersedia`,
    });
  }
  if (!meta.agregat.includes(metrik.agregat)) {
    throw validationError('Agregasi tidak diizinkan untuk field ini', {
      metrik: `Field "${metrik.field}" tidak boleh memakai agregasi ${metrik.agregat}`,
    });
  }
  return meta;
}

/**
 * Bangun where untuk satu filter.
 *
 * Filter geografis pada dataset berelasi diterapkan pada relasi `siswa`.
 *
 * @param dataset Entri registry.
 * @param filter Filter yang diminta.
 */
function whereFilter(
  dataset: DatasetReport,
  filter: FilterReport,
): Prisma.SiswaWhereInput {
  const meta = cariField(dataset, filter.field);
  if (!meta) {
    throw validationError('Field filter tidak dikenal', {
      filter: `Field "${filter.field}" tidak tersedia pada dataset ini`,
    });
  }

  const nilai = filter.value;

  // Kolom integer/decimal tak boleh menerima string ("2024" vs 2024).
  const keTipe = (input: unknown): unknown => {
    if (meta.tipe === 'angka' || meta.tipe === 'tahun') {
      const angka = Number(input);
      return Number.isFinite(angka) ? angka : input;
    }
    if (meta.tipe === 'boolean') {
      if (input === 'true') return true;
      if (input === 'false') return false;
    }
    return input;
  };

  const virtuoso = (): Prisma.SiswaWhereInput => {
    switch (filter.op) {
      case 'isNull':
        return { [filter.field]: null } as Prisma.SiswaWhereInput;
      case 'notNull':
        return { [filter.field]: { not: null } } as Prisma.SiswaWhereInput;
      case 'eq':
        return {
          [filter.field]: { equals: keTipe(nilai), mode: 'insensitive' },
        } as Prisma.SiswaWhereInput;
      case 'neq':
        return { [filter.field]: { not: keTipe(nilai) } } as Prisma.SiswaWhereInput;
      case 'contains':
        return {
          [filter.field]: { contains: String(nilai ?? ''), mode: 'insensitive' },
        } as Prisma.SiswaWhereInput;
      case 'in': {
        const daftar = Array.isArray(nilai) ? nilai : [nilai];
        return {
          [filter.field]: { in: daftar.map((item) => keTipe(item)) },
        } as Prisma.SiswaWhereInput;
      }
      case 'gte':
        return { [filter.field]: { gte: keTipe(nilai) } } as Prisma.SiswaWhereInput;
      case 'lte':
        return { [filter.field]: { lte: keTipe(nilai) } } as Prisma.SiswaWhereInput;
      case 'between': {
        const daftar = Array.isArray(nilai) ? nilai : [];
        return {
          [filter.field]: { gte: keTipe(daftar[0]), lte: keTipe(daftar[1]) },
        } as Prisma.SiswaWhereInput;
      }
      default:
        throw validationError('Operator filter tidak dikenal', {
          filter: `Operator "${String(filter.op)}" tidak didukung`,
        });
    }
  };

  if (lewatRelasi(dataset, filter.field)) {
    return { siswa: virtuoso() } as Prisma.SiswaWhereInput;
  }
  return virtuoso();
}

/**
 * Ambil nilai dari baris (kolom model atau relasi `siswa`).
 *
 * @param baris Baris hasil query.
 * @param field Nama field.
 */
function ambilNilaiBaris(
  baris: Record<string, unknown>,
  field: string,
): unknown {
  if (field in baris) return baris[field];
  const siswa = baris.siswa as Record<string, unknown> | undefined;
  if (siswa && field in siswa) return siswa[field];
  return undefined;
}

/**
 * Hitung satu agregasi untuk sekumpulan nilai mentah.
 *
 * `null` (nilai kosong) TIDAK ikut dihitung — `avg` hanya memakai baris
 * yang punya nilai, `sum` mengabaikan kosong, `count` menghitung baris
 * yang punya nilai.
 *
 * PENTING: `avg`/`min`/`max` pada himpunan tanpa nilai SATU pun mengembalikan
 * `null`, bukan 0. "Rata-rata IPK = 0" berbeda secara bisnis dari "tidak
 * ada baris dengan IPK". `sum` dan `count` tetap 0 karena 0 adalah nilai
 * yang benar untuk himpunan kosong.
 *
 * @param nilai Nilai mentah per baris.
 * @param agregat Agregasi yang diminta.
 */
function hitungAgregat(nilai: unknown[], agregat: Agregat): number | null {
  const angka = nilai
    .map((item) => keAngka(item))
    .filter((item): item is number => item !== null);

  switch (agregat) {
    case 'count':
      return angka.length;
    case 'distinct':
      return new Set(
        nilai
          .filter((item) => item !== null && item !== undefined && item !== '')
          .map((item) => String(item)),
      ).size;
    case 'sum':
      return bulatkan(angka.reduce((a, b) => a + b, 0));
    case 'avg':
      if (!angka.length) return null;
      return bulatkan(angka.reduce((a, b) => a + b, 0) / angka.length);
    case 'min':
      if (!angka.length) return null;
      return bulatkan(Math.min(...angka));
    case 'max':
      if (!angka.length) return null;
      return bulatkan(Math.max(...angka));
    default:
      return 0;
  }
}

/**
 * Delegate Prisma Client untuk satu dataset.
 *
 * @param dataset Entri registry.
 */
function delegateDataset(dataset: DatasetReport) {
  return (
    prisma as unknown as Record<
      string,
      {
        findMany: (args: unknown) => Promise<Record<string, unknown>[]>;
        count: (args: unknown) => Promise<number>;
      }
    >
  )[dataset.delegate];
}

/**
 * Hitung pivot lengkap untuk satu parameter query.
 *
 * @param params Parameter query.
 * @param user User login (dasar row-scope).
 */
export async function jalankanPivot(
  params: QueryReportParams,
  user: CurrentUser,
): Promise<HasilPivot> {
  const dataset = ambilDataset(params.dataset);
  if (!dataset) {
    throw validationError('Dataset tidak dikenal', {
      dataset: `Dataset "${params.dataset}" tidak tersedia`,
    });
  }

  // ── Validasi dimensi & metrik ────────────────────────────────────────────
  if (params.dimensi.length < 1 || params.dimensi.length > 2) {
    throw validationError('Jumlah dimensi baris harus 1 atau 2', {
      dimensi: 'Pilih satu atau dua dimensi baris',
    });
  }
  if (params.kolom.length > 1) {
    throw validationError('Jumlah dimensi kolom maksimum 1', {
      kolom: 'Pilih paling banyak satu dimensi kolom',
    });
  }
  if (params.metrik.length < 1 || params.metrik.length > 4) {
    throw validationError('Jumlah metrik harus 1 sampai 4', {
      metrik: 'Pilih satu sampai empat metrik',
    });
  }

  params.dimensi.forEach((field) => validasiDimensi(dataset, field));
  const metaKolom = params.kolom.map((field) => validasiDimensi(dataset, field));
  const metaMetrik = params.metrik.map((metrik) => validasiMetrik(dataset, metrik));

  // Field yang harus dibaca dari DB.
  const fieldDibaca = new Set<string>([
    ...params.dimensi,
    ...params.kolom,
    ...params.metrik.map((metrik) => metrik.field).filter((f) => f !== FIELD_BARIS),
    ...params.filter.map((filter) => filter.field),
  ]);

  // ── Select ───────────────────────────────────────────────────────────────
  const select: Record<string, unknown> = {};
  for (const field of fieldDibaca) {
    if (field === FIELD_BARIS) continue;
    if (lewatRelasi(dataset, field)) continue;
    select[field] = true;
  }
  if ([...fieldDibaca].some((field) => lewatRelasi(dataset, field))) {
    select.siswa = { select: { provinsi: true, kabkota: true, jkelamin: true } };
  }

  // ── Query ────────────────────────────────────────────────────────────────
  const scopeWhere = whereScope(dataset, user);
  const where = {
    AND: [
      scopeWhere,
      ...params.filter.map((filter) => whereFilter(dataset, filter)),
    ],
  } as Prisma.SiswaWhereInput;

  const delegate = delegateDataset(dataset);
  const mulai = Date.now();
  const [baris, barisDatar] = await Promise.all([
    delegate.findMany({ where, select }),
    delegate.count({ where: scopeWhere }),
  ]);

  // ── Grouping: baris × kolom ──────────────────────────────────────────────
  const nilaiKolom = new Set<string>();
  const grupBaris = new Map<
    string,
    { label: string[]; sel: Map<string, Record<string, unknown>[]> }
  >();

  for (const barisRow of baris) {
    const labelBaris = params.dimensi.map((field) =>
      labelNilai(field, ambilNilaiBaris(barisRow, field)),
    );
    const kunciBaris = labelBaris.join(' · ');
    const labelKolom = metaKolom.length
      ? labelNilai(params.kolom[0], ambilNilaiBaris(barisRow, params.kolom[0]))
      : null;
    if (labelKolom !== null) nilaiKolom.add(labelKolom);

    let grup = grupBaris.get(kunciBaris);
    if (!grup) {
      grup = { label: labelBaris, sel: new Map() };
      grupBaris.set(kunciBaris, grup);
    }
    const kunciSel = labelKolom ?? '';
    const isi = grup.sel.get(kunciSel);
    if (isi) isi.push(barisRow);
    else grup.sel.set(kunciSel, [barisRow]);
  }

  // Urutan nilai kolom deterministik.
  const daftarKolom = [...nilaiKolom].sort((a, b) => a.localeCompare(b, 'id'));

  // ── Agregasi per grup ────────────────────────────────────────────────────
  const barisPivot: BarisPivot[] = [];
  for (const [, grup] of grupBaris) {
    // Metrik per baris: agregat TANPA pemecahan kolom.
    const seluruh = [...grup.sel.values()].flat();
    const metrikBaris = metaMetrik.map((meta, index) => {
      if (meta.field === FIELD_BARIS) return seluruh.length;
      return hitungAgregat(
        seluruh.map((row) => ambilNilaiBaris(row, meta.field)),
        params.metrik[index].agregat,
      );
    });

    // Matriks: metrik utama saja, dipecah per nilai dimensi kolom.
    const selUtama = daftarKolom.length
      ? daftarKolom.map((labelKolom) => {
          const isi = grup.sel.get(labelKolom);
          if (!isi || isi.length === 0) return null;
          const meta = metaMetrik[0];
          if (meta.field === FIELD_BARIS) return isi.length;
          return hitungAgregat(
            isi.map((row) => ambilNilaiBaris(row, meta.field)),
            params.metrik[0].agregat,
          );
        })
      : [metrikBaris[0]];

    barisPivot.push({ nilai: grup.label, sel: [selUtama], metrik: metrikBaris });
  }

  // ── Sortir ───────────────────────────────────────────────────────────────
  const sort = params.sort;
  if (sort) {
    const arah = sort.arah === 'asc' ? 1 : -1;
    barisPivot.sort((a, b) => {
      if (sort.field === 'total') {
        const nilaiA = a.metrik[0] ?? -Infinity;
        const nilaiB = b.metrik[0] ?? -Infinity;
        return (nilaiA - nilaiB) * arah;
      }
      const indexDimensi = params.dimensi.indexOf(sort.field);
      if (indexDimensi >= 0) {
        const nilaiA = a.nilai[indexDimensi] ?? '';
        const nilaiB = b.nilai[indexDimensi] ?? '';
        return nilaiA.localeCompare(nilaiB, 'id') * arah;
      }
      return 0;
    });
  } else {
    barisPivot.sort((a, b) => (b.metrik[0] ?? -Infinity) - (a.metrik[0] ?? -Infinity));
  }

  // ── Potong ───────────────────────────────────────────────────────────────
  const limit = Math.min(Math.max(params.limit ?? 50, 1), BATAS_LIMIT);
  const terpotong = barisPivot.length > limit;
  const barisTampil = barisPivot.slice(0, limit);

  // ── Meta kolom & metrik ──────────────────────────────────────────────────
  const kolomPivot: KolomPivot[] = metaKolom.map((meta) => ({
    field: meta.field,
    label: meta.label,
    labelEn: meta.labelEn,
    ...(meta.kunci ? { kunci: meta.kunci } : {}),
    nilai: daftarKolom,
  }));

  const metaPivot: MetrikPivot[] = metaMetrik.map((meta, index) => {
    const agregat = params.metrik[index].agregat;
    return {
      field: meta.field,
      label: meta.label,
      labelEn: meta.labelEn,
      ...(meta.kunci ? { kunci: meta.kunci } : {}),
      agregat,
      satuan: satuanAgregat(agregat, meta.tipe),
    };
  });

  return {
    dataset: dataset.kunci,
    kolom: kolomPivot,
    baris: barisTampil,
    metrik: metaPivot,
    total: baris.length,
    basis: dataset.scope === 'siswa' ? 'peserta' : 'baris',
    meta: {
      barisTersaring: baris.length,
      barisDatar,
      terpotong,
      // Durasi eksekusi dalam milidetik (UI menampilkannya sebagai "ms").
      took: Date.now() - mulai,
    },
  };
}

/**
 * Ambil nilai unik satu field untuk dropdown filter.
 *
 * Dihitung DALAM row-scope ⇒ tak jadi jalur kebocoran lintas wilayah.
 *
 * @param params Parameter filter.
 * @param user User login.
 */
export async function ambilNilaiField(
  params: { dataset: string; field: string },
  user: CurrentUser,
): Promise<{ nilai: string[]; terpotong: boolean }> {
  const dataset = ambilDataset(params.dataset);
  if (!dataset) {
    throw validationError('Dataset tidak dikenal', {
      dataset: `Dataset "${params.dataset}" tidak tersedia`,
    });
  }

  const meta = cariField(dataset, params.field);
  if (!meta) {
    throw validationError('Field tidak dikenal', {
      field: `Field "${params.field}" tidak tersedia pada dataset ini`,
    });
  }

  const where = whereScope(dataset, user) as Prisma.SiswaWhereInput;
  const select: Record<string, unknown> = {};
  if (lewatRelasi(dataset, params.field)) {
    select.siswa = { select: { provinsi: true, kabkota: true, jkelamin: true } };
  } else {
    select[params.field] = true;
  }

  const baris = await delegateDataset(dataset).findMany({ where, select });

  const set = new Set<string>();
  for (const row of baris) {
    const nilai = ambilNilaiBaris(row, params.field);
    if (nilai === null || nilai === undefined || nilai === '') continue;
    const teks = String(nilai);
    set.add(
      params.field === 'provinsi' || params.field === 'asal_provinsi'
        ? normalisasiProvinsi(teks) || teks
        : params.field === 'kabkota' || params.field === 'kab_kota'
          ? namaKabkotaTampil(teks) || teks
          : teks,
    );
  }

  const semua = [...set].sort((a, b) => a.localeCompare(b, 'id'));
  const terpotong = semua.length > BATAS_NILAI;
  return { nilai: semua.slice(0, BATAS_NILAI), terpotong };
}

/** Skema satu dataset untuk UI builder. */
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

/**
 * Ambil skema lengkap 6 dataset untuk UI builder.
 *
 * @returns Daftar dataset + field yang boleh dipilih.
 */
export function skemaDataset(): SkemaDataset[] {
  return DATASET_REGISTRY.map((dataset) => {
    const fields = daftarField(dataset);
    return {
      kunci: dataset.kunci,
      label: dataset.label,
      labelEn: dataset.labelEn,
      scope: dataset.scope,
      basis: dataset.scope === 'siswa' ? ('peserta' as const) : ('baris' as const),
      dimensi: fields.filter((item) => item.klasifikasi === 'dimensi'),
      metrik: fields.filter((item) => item.klasifikasi === 'metrik'),
      filter: fields,
      geografi: dataset.geografi ?? [],
    };
  });
}
