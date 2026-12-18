import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import {
  namaKabkotaTampil,
  normalisasiProvinsi,
  varianKabkota,
  varianProvinsi,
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
  type TipeLogisField,
  DATASET_REGISTRY,
  FIELD_BARIS,
  ambilDataset,
  cariField,
  daftarField,
} from './reports.dataset';
import {
  filterBarisAktif,
  modelJalur,
  parseAlamat,
  scalarTipe,
  sumberRelasi,
  type RelasiLangkah,
  type SisiRelasi,
} from './reports.relasi';

/**
 * Service query Report Center (R26 → R27) — SATU engine pivot generik.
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
 * R27 menambah engine RELASIONAL:
 * - Dimensi boleh dari tabel **naik** (`siswa.provinsi`) atau tabel
 *   **katalog** (`katalog.negara`, join by name).
 * - Metrik boleh dari tabel **anak** (`siswa.pembayaran.total_invoice`),
 *   diagregasi pada level baris anak lalu digabung per grup pivot.
 *
 * Implementasi memakai `findMany` + agregasi di memori, bukan `groupBy`
 * Prisma: butuh beberapa agregasi berbeda (sum/avg/min/max/distinct) per
 * metrik DAN grouping 2 dimensi sekaligus — `groupBy` Prisma tak bisa
 * expressing itu tanpa banyak query terpisah. Volume data kecil (1.702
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
   * Penting untuk visual 4D waktu (R28): kolom bertipe `tahun`/`tanggal`
   * diperlakukan sebagai sumbu waktu (animasi), bukan kategori biasa.
   */
  tipe?: TipeLogisField;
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
  /** Nama tabel sumber (untuk field relasi). */
  sumber?: string;
  /** Label tabel sumber. */
  sumberLabel?: string;
  /** Label tabel sumber (EN). */
  sumberLabelEn?: string;
  /** Sisi relasi terhadap tabel sumber. */
  sisi?: 'native' | 'naik' | 'anak' | 'katalog';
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
 * Field geografis yang dibaca dari relasi `siswa` (R26 parity).
 *
 * @param dataset Entri registry.
 * @param field Nama field.
 */
function lewatRelasi(dataset: DatasetReport, field: string): boolean {
  if (dataset.scope !== 'relasi') return false;
  return field === 'provinsi' || field === 'kabkota';
}

/**
 * Kumpulkan seluruh baris ANAK dari satu baris sumber (relasi one-to-many).
 *
 * Dipakai untuk metrik sisi `anak`: agregasi harus di level BARIS ANAK,
 * bukan per baris sumber. Kalau tak, satu siswa dengan 2 baris
 * `beasiswa` akan menghitung pembayarannya dua kali.
 *
 * @param baris Baris sumber.
 * @param segmen Segmen relasi (terakhir = sisi anak).
 */
function barisAnak(
  baris: Record<string, unknown>,
  segmen: RelasiLangkah[],
): Record<string, unknown>[] {
  if (segmen.length === 0) return [];
  const segmenInduk = segmen.slice(0, -1);
  const terakhir = segmen[segmen.length - 1];

  let node: unknown = baris;
  for (const bagian of segmenInduk) {
    if (!node || typeof node !== 'object') return [];
    node = (node as Record<string, unknown>)[bagian.prismaField];
  }
  if (!node || typeof node !== 'object') return [];
  const arrayAnak = (node as Record<string, unknown>)[terakhir.prismaField];
  if (!Array.isArray(arrayAnak)) return [];
  return arrayAnak.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === 'object',
  );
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
      : dataset.barisAktif === 'tanpa'
        ? {}
        : { deleted_at: null };

  const scope =
    dataset.scope === 'relasi'
      ? buildRelationScopePredicate<Prisma.SiswaWhereInput>(user)
      : dataset.scope === 'siswa'
        ? buildSiswaScopePredicate<Prisma.SiswaWhereInput>(user)
        : dataset.scope === 'alumni'
          ? buildAlumniScopePredicate<Prisma.SiswaWhereInput>(user)
          : dataset.scope === 'users'
            ? buildUsersScopePredicate<Prisma.SiswaWhereInput>(user)
            : ({} as Prisma.SiswaWhereInput);

  return { AND: [barisAktif, scope] } as Prisma.SiswaWhereInput;
}

/**
 * Row-scope fail-closed untuk tabel `users`.
 *
 * Tabel `users` punya kolom `provinsi`/`kabkota` sendiri, jadi scope-nya
 * meniru `buildSiswaScopePredicate` tapi memakai kolom miliknya sendiri.
 * Role tak tercakup CASE legacy ⇒ 0 baris.
 *
 * @param user User login.
 */
function buildUsersScopePredicate<T>(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): T {
  const role = user.roles.trim().toLowerCase();
  if (role === 'provinsi') {
    const value = user.provinsi?.trim();
    return (value
      ? { provinsi: { in: varianProvinsi(value) } }
      : { id: { in: [] } }) as unknown as T;
  }
  if (role === 'kabkota') {
    const value = user.kabkota?.trim();
    return (value
      ? { kabkota: { in: varianKabkota(value) } }
      : { id: { in: [] } }) as unknown as T;
  }
  if (role === 'administrator' || role === 'kemendagri') {
    return {} as T;
  }
  // Fail-closed.
  return { id: { in: [] } } as unknown as T;
}

/**
 * Hasil resolusi satu alamat field terhadap dataset.
 */
interface AlamatTerpecah {
  /** Metadata field (dari registry dataset). */
  meta: FieldReport;
  /** Segmen relasi (kosong = field native). */
  segmen: RelasiLangkah[];
  /** Model pemilik field terakhir. */
  modelAkhir: string;
  /** Nama field terakhir. */
  fieldAkhir: string;
  /** Katalog yang dipakai (kalau sisi `katalog`). */
  katalog?: {
    prefix: string;
    model: string;
    sumberField: string;
    kunciField: string;
  };
}

/**
 * Pecahkan alamat field menjadi langkah relasi + metadata.
 *
 * Menolak alamat yang tak dikenal ⇒ 422 (bukan 500, bukan data bocor).
 *
 * @param dataset Entri registry.
 * @param alamat Alamat field.
 */
function terpecahAlamat(dataset: DatasetReport, alamat: string): AlamatTerpecah {
  const meta = cariField(dataset, alamat);
  if (!meta) {
    throw validationError('Field tidak dikenal', {
      field: `Field "${alamat}" tidak tersedia pada dataset ini`,
    });
  }

  // Sisi katalog — join by name, tak punya relasi FK.
  if (meta.sisi === 'katalog') {
    const sumber = sumberRelasi(dataset.kunci);
    const prefix = alamat.split('.')[0];
    const katalog = (sumber?.katalog ?? []).find((item) => item.prefix === prefix);
    if (!katalog) {
      throw validationError('Field tidak dikenal', {
        field: `Field "${alamat}" tidak tersedia pada dataset ini`,
      });
    }
    return {
      meta,
      segmen: [],
      modelAkhir: katalog.model,
      fieldAkhir: meta.field,
      katalog: {
        prefix: katalog.prefix,
        model: katalog.model,
        sumberField: katalog.sumberField,
        kunciField: katalog.kunciField,
      },
    };
  }

  // Sisi native / naik / anak.
  if (meta.sisi === 'native') {
    return {
      meta,
      segmen: [],
      modelAkhir: dataset.model,
      fieldAkhir: meta.field,
    };
  }

  let segmen: string[];
  try {
    segmen = parseAlamat(alamat).jalur;
  } catch {
    throw validationError('Field tidak dikenal', {
      field: `Field "${alamat}" tidak tersedia pada dataset ini`,
    });
  }

  const langkah = modelJalur(dataset.model, segmen);
  if (!langkah) {
    throw validationError('Field tidak dikenal', {
      field: `Field "${alamat}" tidak tersedia pada dataset ini`,
    });
  }
  return {
    meta,
    segmen: langkah,
    modelAkhir: langkah[langkah.length - 1].target,
    fieldAkhir: meta.field,
  };
}

/**
 * Validasi dimensi: field wajib dikenal & berstatus dimensi.
 *
 * Dimensi dari tabel ANAK (one-to-many) DITOLAK — menjadikannya dimensi
 * mengubah grain baris pivot sehingga metrik sumber jadi terduplikasi.
 *
 * @param dataset Entri registry.
 * @param alamat Alamat field.
 */
function validasiDimensi(dataset: DatasetReport, alamat: string): AlamatTerpecah {
  const hasil = terpecahAlamat(dataset, alamat);
  if (hasil.meta.klasifikasi !== 'dimensi') {
    throw validationError('Dimensi tidak dikenal', {
      dimensi: `Field "${alamat}" bukan dimensi yang tersedia`,
    });
  }
  if (hasil.meta.sisi === 'anak') {
    throw validationError('Dimensi tidak dikenal', {
      dimensi: `Field "${alamat}" berasal dari tabel anak (relasi one-to-many) dan hanya bisa dipakai sebagai metrik`,
    });
  }
  return hasil;
}

/**
 * Validasi metrik: field dikenal, berstatus metrik, dan agregatnya diizinkan.
 *
 * @param dataset Entri registry.
 * @param metrik Metrik yang diminta.
 */
function validasiMetrik(dataset: DatasetReport, metrik: MetrikReport): AlamatTerpecah {
  if (metrik.field === FIELD_BARIS) {
    if (metrik.agregat !== 'count') {
      throw validationError('Agregasi tidak valid', {
        metrik: 'Metrik jumlah baris hanya boleh memakai agregasi count',
      });
    }
    return {
      meta: {
        field: FIELD_BARIS,
        alamat: FIELD_BARIS,
        sumber: dataset.kunci,
        sumberLabel: dataset.label,
        sumberLabelEn: dataset.labelEn,
        sisi: 'native',
        kolom: FIELD_BARIS,
        klasifikasi: 'metrik',
        tipe: 'angka',
        label: 'Jumlah Baris',
        labelEn: 'Row Count',
        agregat: ['count'],
      },
      segmen: [],
      modelAkhir: dataset.model,
      fieldAkhir: FIELD_BARIS,
    };
  }

  const hasil = terpecahAlamat(dataset, metrik.field);
  if (hasil.meta.klasifikasi !== 'metrik') {
    throw validationError('Metrik tidak dikenal', {
      metrik: `Field "${metrik.field}" bukan metrik yang tersedia`,
    });
  }
  if (!hasil.meta.agregat.includes(metrik.agregat)) {
    throw validationError('Agregasi tidak diizinkan untuk field ini', {
      metrik: `Field "${metrik.field}" tidak boleh memakai agregasi ${metrik.agregat}`,
    });
  }
  return hasil;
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
  const terpecah = terpecahAlamat(dataset, filter.field);
  const meta = terpecah.meta;

  const nilai = filter.value;
  const namaField = terpecah.fieldAkhir;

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

  const virtuoso = (): Record<string, unknown> => {
    switch (filter.op) {
      case 'isNull':
        return { [namaField]: null };
      case 'notNull':
        return { [namaField]: { not: null } };
      case 'eq':
        return {
          [namaField]: { equals: keTipe(nilai), mode: 'insensitive' },
        };
      case 'neq':
        return { [namaField]: { not: keTipe(nilai) } };
      case 'contains':
        return {
          [namaField]: { contains: String(nilai ?? ''), mode: 'insensitive' },
        };
      case 'in': {
        const daftar = Array.isArray(nilai) ? nilai : [nilai];
        return {
          [namaField]: { in: daftar.map((item) => keTipe(item)) },
        };
      }
      case 'gte':
        return { [namaField]: { gte: keTipe(nilai) } };
      case 'lte':
        return { [namaField]: { lte: keTipe(nilai) } };
      case 'between': {
        const daftar = Array.isArray(nilai) ? nilai : [];
        return {
          [namaField]: { gte: keTipe(daftar[0]), lte: keTipe(daftar[1]) },
        };
      }
      default:
        throw validationError('Operator filter tidak dikenal', {
          filter: `Operator "${String(filter.op)}" tidak didukung`,
        });
    }
  };

  // Filter pada field native ⇒ langsung ke kolom sumber.
  if (terpecah.segmen.length === 0) {
    if (lewatRelasi(dataset, filter.field)) {
      return { siswa: virtuoso() } as Prisma.SiswaWhereInput;
    }
    return virtuoso();
  }

  // Filter pada field RELASI ⇒ bangun `where` bersarang.
  // Sisi `naik` → nested object; sisi `anak` → `{ some: ... }`.
  const relations = terpecah.segmen;

  /** Bangun objek where dari innermost ke outermost. */
  const bangun = (index: number): Record<string, unknown> => {
    const langkah = relations[index];
    const isi =
      index === relations.length - 1 ? virtuoso() : bangun(index + 1);
    if (langkah.sisi === 'anak') {
      // Sisi anak ⇒ `{ some: ... }` + filter baris aktif (soft delete).
      const where = filterBarisAktif(langkah.target);
      const isiAnak = where ? { AND: [isi, where] } : isi;
      return { [langkah.prismaField]: { some: isiAnak } };
    }
    return { [langkah.prismaField]: { is: isi } };
  };

  return bangun(0) as Prisma.SiswaWhereInput;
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
 * Node pohon `select` untuk satu level relasi.
 */
interface NodeSelect {
  /** Nama field relasi Prisma pada level ini. */
  prismaField: string;
  /** Field scalar yang dibaca pada model level ini. */
  fields: Set<string>;
  /** Relasi anak yang di-expand (level berikutnya). */
  anak: Map<string, NodeSelect>;
  /** Model target level ini (untuk filter baris aktif). */
  model?: string;
  /** Sisi relasi level ini terhadap model asal. */
  sisi?: SisiRelasi;
}

/**
 * Ambil (atau buat) node pohon select untuk satu segmen jalur.
 *
 * @param pohon Pohon root (key = prismaField level pertama).
 * @param segmen Segmen relasi.
 */
function pohonNode(
  pohon: Map<string, NodeSelect>,
  segmen: RelasiLangkah[],
): NodeSelect {
  const [kepala, ...ekor] = segmen;
  let node = pohon.get(kepala.prismaField);
  if (!node) {
    node = {
      prismaField: kepala.prismaField,
      // `id` selalu diselect — dipakai untuk dedupe baris anak.
      fields: new Set(['id']),
      anak: new Map(),
      model: kepala.target,
      sisi: kepala.sisi,
    };
    pohon.set(kepala.prismaField, node);
  }
  if (ekor.length === 0) return node;
  let anak = node.anak.get(ekor[0].prismaField);
  if (!anak) {
    anak = {
      prismaField: ekor[0].prismaField,
      // `id` selalu diselect — dipakai untuk dedupe baris anak.
      fields: new Set(['id']),
      anak: new Map(),
      model: ekor[0].target,
      sisi: ekor[0].sisi,
    };
    node.anak.set(ekor[0].prismaField, anak);
  }
  return pohonNode(new Map([[anak.prismaField, anak]]), ekor);
}

/**
 * Render node pohon select menjadi objek `select` Prisma.
 *
 * Sisi `anak` (one-to-many) WAJIB difilter baris aktif — tanpa itu
 * baris soft-deleted ikut teragregasi ke metrik anak.
 *
 * @param node Node pohon.
 */
function renderSelect(node: NodeSelect): Record<string, unknown> {
  const select: Record<string, unknown> = {};
  for (const name of node.fields) {
    select[name] = true;
  }
  for (const anak of node.anak.values()) {
    select[anak.prismaField] = renderRelasi(anak);
  }
  return select;
}

/**
 * Render satu relasi (object) menjadi `{ select, where? }`.
 *
 * @param node Node relasi.
 */
function renderRelasi(node: NodeSelect): Record<string, unknown> {
  const hasil: Record<string, unknown> = { select: renderSelect(node) };
  // Hanya sisi `anak` (one-to-many) yang bisa punya `where` di nested
  // select. Relasi to-one (sisi `naik`) tak mendukung `where` di Prisma.
  if (node.sisi === 'anak' && node.model) {
    const where = filterBarisAktif(node.model);
    if (where) hasil.where = where;
  }
  return hasil;
}

/**
 * Delegate Prisma Client untuk sebuah model (nama model → camelCase).
 *
 * @param model Nama model Prisma.
 */
function delegateModel(model: string) {
  const camel = model.charAt(0).toLowerCase() + model.slice(1);
  return (
    prisma as unknown as Record<
      string,
      { findMany: (args: unknown) => Promise<Record<string, unknown>[]> }
    >
  )[camel];
}

/**
 * Muat tabel katalog untuk join by name.
 *
 * Katalog dibaca TANPA row-scope: tabel katalog (`universitas`, `jurusan`)
 * adalah data referensi non-pribadi (parity `akademik.service.ts`).
 *
 * @param model Nama model katalog.
 * @param kunciField Field kunci pencocokan.
 * @param fields Field yang perlu dibaca.
 */
async function muatKatalog(
  model: string,
  kunciField: string,
  fields: Set<string>,
): Promise<Map<string, Record<string, unknown>>> {
  const tipe = scalarTipe(model);
  const select: Record<string, unknown> = {};
  for (const nama of fields) {
    if (tipe.has(nama)) select[nama] = true;
  }
  if (!select[kunciField]) select[kunciField] = true;

  const where = tipe.has('deleted_at') ? { deleted_at: null } : {};
  const baris = await delegateModel(model).findMany({ where, select });
  const peta = new Map<string, Record<string, unknown>>();
  for (const row of baris) {
    peta.set(kunciNama(row[kunciField]), row);
  }
  return peta;
}
/**
 * Field katalog yang perlu dibaca untuk satu dataset.
 *
 * @param model Nama model katalog.
 * @param dataset Entri registry sumber.
 */
function baruFieldKatalog(
  model: string,
  dataset: DatasetReport,
): Set<string> {
  const sumber = sumberRelasi(dataset.kunci);
  const katalog = (sumber?.katalog ?? []).find((item) => item.model === model);
  const fields = new Set<string>();
  if (katalog) {
    for (const nama of katalog.dimensi) fields.add(nama);
  }
  return fields;
}

/**
 * Baca nilai sebuah field pada baris hasil query, mengikuti jalur relasi.
 *
 * @param baris Baris hasil query.
 * @param segmen Segmen relasi (kosong = kolom native).
 * @param field Nama field pada model target.
 */
function nilaiJalur(
  baris: Record<string, unknown>,
  segmen: RelasiLangkah[],
  field: string,
): unknown {
  let node: unknown = baris;
  for (const bagian of segmen) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[bagian.prismaField];
  }
  if (!node || typeof node !== 'object') return undefined;
  return (node as Record<string, unknown>)[field];
}

/**
 * Kumpulkan seluruh nilai sebuah field dari baris anak (relasi one-to-many).
 *
 * Untuk metrik sisi `anak`, agregasi dilakukan di level BARIS ANAK lalu
 * digabung per grup pivot. Example: `siswa.pembayaran.total_invoice`
 * → semua `total_invoice` dari seluruh baris `pembayaran` milik siswa itu.
 *
 * @param baris Baris sumber.
 * @param segmen Segmen relasi (terakhir = sisi anak).
 * @param field Nama field pada model anak.
 */
function nilaiAnak(
  baris: Record<string, unknown>,
  segmen: RelasiLangkah[],
  field: string,
): unknown[] {
  if (segmen.length === 0) return [];
  const segmenInduk = segmen.slice(0, -1);
  const terakhir = segmen[segmen.length - 1];

  let node: unknown = baris;
  for (const bagian of segmenInduk) {
    if (!node || typeof node !== 'object') return [];
    node = (node as Record<string, unknown>)[bagian.prismaField];
  }
  if (!node || typeof node !== 'object') return [];
  const arrayAnak = (node as Record<string, unknown>)[terakhir.prismaField];
  if (!Array.isArray(arrayAnak)) return [];

  const hasil: unknown[] = [];
  for (const item of arrayAnak) {
    if (!item || typeof item !== 'object') continue;
    hasil.push((item as Record<string, unknown>)[field]);
  }
  return hasil;
}

/**
 * Normalisasi kunci pencocokan nama (join by name).
 *
 * Sama dengan `akademik.service.ts`: abaikan kapitalisasi & spasi ganda.
 *
 * @param nilai Nilai sumber.
 */
export function kunciNama(nilai: unknown): string {
  return String(nilai ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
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

  const dimensi = params.dimensi.map((field) => validasiDimensi(dataset, field));
  const metaKolom = params.kolom.map((field) => validasiDimensi(dataset, field));
  const metaMetrik = params.metrik.map((metrik) => validasiMetrik(dataset, metrik));

  // ── Select: pohon field per jalur relasi ────────────────────────────────
  const pohon = new Map<string, NodeSelect>();
  const semuaAlamat = [
    ...dimensi,
    ...metaKolom,
    ...metaMetrik,
  ];

  for (const terpecah of semuaAlamat) {
    if (terpecah.segmen.length === 0) continue;
    const node = pohonNode(pohon, terpecah.segmen);
    node.fields.add(terpecah.fieldAkhir);
  }

  const select: Record<string, unknown> = {};
  for (const terpecah of semuaAlamat) {
    if (terpecah.segmen.length > 0) continue;
    if (terpecah.meta.field === FIELD_BARIS) continue;
    select[terpecah.fieldAkhir] = true;
  }
  // Join by name butuh kolom pencocokan pada tabel sumber.
  for (const terpecah of semuaAlamat) {
    if (!terpecah.katalog) continue;
    select[terpecah.katalog.sumberField] = true;
  }
  // Field geografis R26 (relasi `siswa` tersirat) tetap butuh select.
  // Gabung dengan pohon relasi supaya tak saling menimpa.
  const perluSiswa =
    dimensi.some((d) => lewatRelasi(dataset, d.meta.field)) ||
    metaKolom.some((d) => lewatRelasi(dataset, d.meta.field)) ||
    metaMetrik.some((m) => lewatRelasi(dataset, m.meta.field));
  if (perluSiswa) {
    const node = pohon.get('siswa');
    if (node) {
      node.fields.add('provinsi');
      node.fields.add('kabkota');
    } else {
      pohon.set('siswa', {
        prismaField: 'siswa',
        fields: new Set(['provinsi', 'kabkota']),
        anak: new Map(),
      });
    }
  }
  for (const [nama, node] of pohon) {
    select[nama] = renderRelasi(node);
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

  // ── Join by name (katalog) ───────────────────────────────────────────────
  const petaKatalog = new Map<string, Map<string, Record<string, unknown>>>();
  for (const terpecah of semuaAlamat) {
    if (!terpecah.katalog) continue;
    if (petaKatalog.has(terpecah.katalog.model)) continue;
    petaKatalog.set(
      terpecah.katalog.model,
      await muatKatalog(
        terpecah.katalog.model,
        terpecah.katalog.kunciField,
        baruFieldKatalog(terpecah.katalog.model, dataset),
      ),
    );
  }

  /**
   * Baca nilai satu field pada baris sumber (mengikuti jalur relasi).
   *
   * @param baris Baris sumber.
   * @param terpecah Alamat yang sudah dipecah.
   */
  const bacaNilai = (baris: Record<string, unknown>, terpecah: AlamatTerpecah): unknown => {
    if (terpecah.katalog) {
      const peta = petaKatalog.get(terpecah.katalog.model);
      const kunci = kunciNama(nilaiJalur(baris, [], terpecah.katalog.sumberField));
      const row = peta?.get(kunci);
      return row ? (row[terpecah.fieldAkhir] ?? null) : null;
    }
    if (terpecah.segmen.length === 0) {
      // Field native, atau geografis R26 via relasi `siswa` tersirat.
      if (terpecah.fieldAkhir in baris) return baris[terpecah.fieldAkhir];
      const siswa = baris.siswa as Record<string, unknown> | undefined;
      if (siswa && terpecah.fieldAkhir in siswa) return siswa[terpecah.fieldAkhir];
      return undefined;
    }
    return nilaiJalur(baris, terpecah.segmen, terpecah.fieldAkhir);
  };

  /**
   * Kumpulkan baris anak UNIK di sebuah grup pivot.
   *
   * Baris anak yang sama bisa muncul dari beberapa baris sumber (mis. satu
   * siswa punya 2 baris `beasiswa`) — tanpa dedupe, metrik terhitung
   * berkali-kali lipat. Kunci dedupe = `id` baris anak.
   *
   * @param baris Grup baris sumber.
   * @param segmen Segmen relasi (terakhir = sisi anak).
   */
  const anakUnik = (
    baris: Record<string, unknown>[],
    segmen: RelasiLangkah[],
  ): Record<string, unknown>[] => {
    const seen = new Set<string>();
    const hasil: Record<string, unknown>[] = [];
    for (const row of baris) {
      for (const item of barisAnak(row, segmen)) {
        const kunci = String(item.id ?? '');
        if (kunci && seen.has(kunci)) continue;
        if (kunci) seen.add(kunci);
        hasil.push(item);
      }
    }
    return hasil;
  };

  // ── Grouping: baris × kolom ──────────────────────────────────────────────
  const nilaiKolom = new Set<string>();
  const grupBaris = new Map<
    string,
    { label: string[]; sel: Map<string, Record<string, unknown>[]> }
  >();

  for (const barisRow of baris) {
    const labelBaris = dimensi.map((terpecah) =>
      labelNilai(terpecah.fieldAkhir, bacaNilai(barisRow, terpecah)),
    );
    const kunciBaris = labelBaris.join(' · ');
    const labelKolom = metaKolom.length
      ? labelNilai(metaKolom[0].fieldAkhir, bacaNilai(barisRow, metaKolom[0]))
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

    /**
     * Nilai satu metrik untuk sekumpulan baris sumber.
     *
     * Metrik sisi `anak` diagregasi di level BARIS ANAK UNIK — kalau
     * dijumlahkan per baris sumber, satu siswa dengan beberapa baris
     * `beasiswa` akan menghitung pembayarannya berkali-kali.
     *
     * @param terpecah Alamat metrik.
     * @param barisSumber Baris sumber dalam grup.
     */
    const nilaiMetrik = (
      terpecah: AlamatTerpecah,
      barisSumber: Record<string, unknown>[],
    ): unknown[] => {
      if (terpecah.fieldAkhir === FIELD_BARIS && terpecah.segmen.length === 0) {
        return barisSumber.map(() => 1);
      }
      if (terpecah.segmen.length > 0 && terpecah.meta.sisi === 'anak') {
        return anakUnik(barisSumber, terpecah.segmen).map(
          (item) => item[terpecah.fieldAkhir],
        );
      }
      return barisSumber.map((row) => bacaNilai(row, terpecah));
    };

    const metrikBaris = metaMetrik.map((terpecah, index) =>
      hitungAgregat(nilaiMetrik(terpecah, seluruh), params.metrik[index].agregat),
    );

    // Matriks: metrik utama saja, dipecah per nilai dimensi kolom.
    const selUtama = daftarKolom.length
      ? daftarKolom.map((labelKolom) => {
          const isi = grup.sel.get(labelKolom);
          if (!isi || isi.length === 0) return null;
          const terpecah = metaMetrik[0];
          if (terpecah.fieldAkhir === FIELD_BARIS && terpecah.segmen.length === 0) {
            return isi.length;
          }
          return hitungAgregat(
            nilaiMetrik(terpecah, isi),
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
  const kolomPivot: KolomPivot[] = metaKolom.map((terpecah) => ({
    field: terpecah.meta.alamat,
    label: terpecah.meta.label,
    labelEn: terpecah.meta.labelEn,
    ...(terpecah.meta.kunci ? { kunci: terpecah.meta.kunci } : {}),
    sumber: terpecah.meta.sumber,
    sumberLabel: terpecah.meta.sumberLabel,
    sumberLabelEn: terpecah.meta.sumberLabelEn,
    sisi: terpecah.meta.sisi,
    tipe: terpecah.meta.tipe,
    nilai: daftarKolom,
  }));

  const metaPivot: MetrikPivot[] = metaMetrik.map((terpecah, index) => {
    const agregat = params.metrik[index].agregat;
    return {
      field: terpecah.meta.alamat,
      label: terpecah.meta.label,
      labelEn: terpecah.meta.labelEn,
      ...(terpecah.meta.kunci ? { kunci: terpecah.meta.kunci } : {}),
      sumber: terpecah.meta.sumber,
      sumberLabel: terpecah.meta.sumberLabel,
      sumberLabelEn: terpecah.meta.sumberLabelEn,
      sisi: terpecah.meta.sisi,
      agregat,
      satuan: satuanAgregat(agregat, terpecah.meta.tipe),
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

  const terpecah = terpecahAlamat(dataset, params.field);
  const meta = terpecah.meta;

  const where = whereScope(dataset, user) as Prisma.SiswaWhereInput;
  const select: Record<string, unknown> = {};
  if (terpecah.segmen.length === 0) {
    if (lewatRelasi(dataset, params.field)) {
      select.siswa = { select: { provinsi: true, kabkota: true } };
    } else {
      select[terpecah.fieldAkhir] = true;
    }
  } else {
    // Bangun pohon dari root, lalu render.select — supaya jalur
    // multi-level (mis. `siswa.pembayaran`) tak kehilangan prefix.
    const pohon = new Map<string, NodeSelect>();
    const node = pohonNode(pohon, terpecah.segmen);
    node.fields.add(terpecah.fieldAkhir);
    for (const [nama, anak] of pohon) {
      select[nama] = renderRelasi(anak);
    }
  }

  const baris = await delegateDataset(dataset).findMany({ where, select });

  const set = new Set<string>();
  for (const row of baris) {
    // Sisi `anak` ⇒ banyak nilai per baris sumber (satu per baris anak).
    const mentah =
      meta.sisi === 'anak'
        ? nilaiAnak(row, terpecah.segmen, terpecah.fieldAkhir)
        : [
            terpecah.segmen.length === 0
              ? ambilNilaiBaris(row, terpecah.fieldAkhir)
              : nilaiJalur(row, terpecah.segmen, terpecah.fieldAkhir),
          ];
    for (const nilai of mentah) {
      if (nilai === null || nilai === undefined || nilai === '') continue;
      const teks = String(nilai);
      set.add(
        terpecah.fieldAkhir === 'provinsi' || terpecah.fieldAkhir === 'asal_provinsi'
          ? normalisasiProvinsi(teks) || teks
          : terpecah.fieldAkhir === 'kabkota' || terpecah.fieldAkhir === 'kab_kota'
            ? namaKabkotaTampil(teks) || teks
            : teks,
      );
    }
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