/**
 * Service pipeline migrasi legacy -> PostgreSQL.
 *
 * Pipeline bersifat agnostic sumber:
 * - `seed-json`  : payload JSON `{ tables: { tabel: [baris] } }` (didukung penuh),
 * - `mysqldump`  : file `.sql` / `.sql.gz` (dideteksi; perlu konversi manual),
 * - `mysql`      : koneksi MySQL langsung (dideteksi; butuh driver mysql2).
 *
 * Logika murni (deteksi, urutan import, diff jumlah baris, cek orphan) berada
 * di sini agar bisa diuji tanpa database; script CLI hanya orkestrasi.
 */

/** Tipe sumber data yang dikenali. */
export type SourceType = 'seed-json' | 'mysqldump' | 'mysql';

/** Payload seed JSON: satu map tabel -> daftar baris. */
export interface SeedPayload {
  tables: Record<string, Record<string, unknown>[]>;
}

/** Relasi FK antar tabel untuk urutan import & cek orphan. */
export interface ForeignKeyRelation {
  /** Tabel anak (punya kolom FK). */
  child: string;
  /** Tabel induk (target FK). */
  parent: string;
  /** Nama kolom FK di tabel anak. */
  childColumn: string;
  /** Nama kolom PK di tabel induk. */
  parentColumn: string;
}

/**
 * Deteksi tipe sumber dari nama file.
 *
 * @param filePath Nama/extension file sumber.
 * @throws Error bila tipe tidak dikenali.
 */
export function detectSourceType(filePath: string): SourceType {
  const lower = filePath.toLowerCase();

  if (lower.endsWith('.json')) return 'seed-json';
  if (lower.endsWith('.sql') || lower.endsWith('.sql.gz')) return 'mysqldump';

  throw new Error(
    `Tipe sumber "${filePath}" tidak dikenali. Gunakan .json (seed), .sql / .sql.gz (mysqldump).`,
  );
}

/**
 * Hitung jumlah baris per tabel pada payload seed.
 *
 * @throws Error bila payload tidak memiliki key `tables`.
 */
export function summarizeSource(payload: SeedPayload): Record<string, number> {
  if (!payload || typeof payload !== 'object' || typeof payload.tables !== 'object' || payload.tables === null) {
    throw new Error('Payload seed harus memiliki key "tables"');
  }

  const ringkasan: Record<string, number> = {};
  for (const [tabel, baris] of Object.entries(payload.tables)) {
    ringkasan[tabel] = Array.isArray(baris) ? baris.length : 0;
  }
  return ringkasan;
}

/**
 * Susun urutan import sesuai dependensi FK.
 *
 * Tabel tanpa relasi tetap ikut (diurutkan berdasarkan nama agar deterministik).
 *
 * @throws Error bila ada siklus dependensi.
 */
export function planImportOrder(
  tables: string[],
  relations: ForeignKeyRelation[],
): string[] {
  const ada = new Set(tables);
  const edges = relations.filter(
    (rel) => ada.has(rel.child) && ada.has(rel.parent) && rel.child !== rel.parent,
  );

  // Topological sort (Kahn). Siklus dideteksi bila tidak semua simpul habis.
  const masuk = new Map<string, number>();
  for (const tabel of ada) masuk.set(tabel, 0);
  for (const rel of edges) {
    masuk.set(rel.child, (masuk.get(rel.child) ?? 0) + 1);
  }

  const siap = [...masuk.entries()]
    .filter(([, jumlah]) => jumlah === 0)
    .map(([tabel]) => tabel)
    .sort();

  const urutan: string[] = [];
  while (siap.length > 0) {
    const tabel = siap.shift() as string;
    urutan.push(tabel);

    for (const rel of edges) {
      if (rel.parent !== tabel) continue;
      const jumlah = (masuk.get(rel.child) ?? 1) - 1;
      masuk.set(rel.child, jumlah);
      if (jumlah === 0) {
        siap.push(rel.child);
        siap.sort();
      }
    }
  }

  if (urutan.length !== tables.length) {
    const sisa = tables.filter((tabel) => !urutan.includes(tabel));
    throw new Error(`Siklus dependensi FK terdeteksi pada tabel: ${sisa.join(', ')}`);
  }

  return urutan;
}

/** Selisih jumlah baris antara sumber dan tujuan. */
export interface CountDifference {
  table: string;
  source: number;
  target: number;
}

/** Hasil perbandingan jumlah baris. */
export interface CountDiffResult {
  ok: boolean;
  differences: CountDifference[];
}

/**
 * Bandingkan jumlah baris sumber vs tujuan.
 *
 * @param source Jumlah baris per tabel di sumber.
 * @param target Jumlah baris per tabel di tujuan.
 */
export function diffCounts(
  source: Record<string, number>,
  target: Record<string, number>,
): CountDiffResult {
  const tabel = new Set([...Object.keys(source), ...Object.keys(target)]);
  const differences: CountDifference[] = [];

  for (const nama of [...tabel].sort()) {
    const jumlahSource = source[nama] ?? 0;
    const jumlahTarget = target[nama] ?? 0;
    if (jumlahSource !== jumlahTarget) {
      differences.push({ table: nama, source: jumlahSource, target: jumlahTarget });
    }
  }

  return { ok: differences.length === 0, differences };
}

/** Baris anak yang induknya tidak ditemukan. */
export interface OrphanRow {
  child: string;
  childId: unknown;
  missingParentId: unknown;
}

/**
 * Cari baris anak yang FK-nya menunjuk induk yang tidak ada.
 *
 * @param relations Relasi FK yang diperiksa.
 * @param tables Data per tabel (baris mentah).
 */
export function findOrphans(
  relations: ForeignKeyRelation[],
  tables: Record<string, Record<string, unknown>[]>,
): OrphanRow[] {
  const orphans: OrphanRow[] = [];

  for (const rel of relations) {
    const barisAnak = tables[rel.child] ?? [];
    const barisInduk = tables[rel.parent] ?? [];

    const indukAda = new Set(
      barisInduk.map((baris) => baris[rel.parentColumn]).map(nilai => String(nilai)),
    );

    for (const baris of barisAnak) {
      const nilaiFk = baris[rel.childColumn];
      // FK kosong (NULL) bukan orphan.
      if (nilaiFk === null || nilaiFk === undefined || nilaiFk === '') continue;

      if (!indukAda.has(String(nilaiFk))) {
        orphans.push({
          child: rel.child,
          childId: baris.id,
          missingParentId: nilaiFk,
        });
      }
    }
  }

  return orphans;
}
