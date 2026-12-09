/**
 * Pipeline import data legacy -> PostgreSQL `pssp_v2`.
 *
 * Sumber yang didukung:
 * - `.json` (seed payload `{ tables: { tabel: [baris] } }`) — didukung penuh,
 * - `.sql` / `.sql.gz` (mysqldump) — dideteksi, perlu konversi ke JSON dulu,
 * - koneksi MySQL langsung — dideteksi, butuh paket `mysql2` (belum terpasang).
 *
 * Jalankan:
 *   node scripts/import-to-postgres.mjs <sumber.json> [--dry-run]
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

/** Relasi FK antar tabel — sama dengan peta di `generate-schema.mjs`. */
const FOREIGN_KEYS = [
  { child: 'beasiswa', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
  { child: 'dokumen', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
  { child: 'dokumen_upload', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
  { child: 'dokumen_upload', parent: 'dokumen_tipe', childColumn: 'document_type_id', parentColumn: 'id' },
  { child: 'indeks_akademik', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
  { child: 'pembayaran', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
  { child: 'jurusan', parent: 'universitas', childColumn: 'universitas_id', parentColumn: 'id' },
  { child: 'news', parent: 'categories', childColumn: 'category_id', parentColumn: 'id' },
  { child: 'role_permissions', parent: 'roles', childColumn: 'role_id', parentColumn: 'id' },
  { child: 'm_stateprovince', parent: 'm_country', childColumn: 'country_id', parentColumn: 'id' },
];

/**
 * Deteksi tipe sumber dari nama file.
 *
 * @param {string} filePath Nama file sumber.
 * @returns {'seed-json'|'mysqldump'} Tipe sumber.
 */
export function detectSource(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json')) return 'seed-json';
  if (lower.endsWith('.sql') || lower.endsWith('.sql.gz')) return 'mysqldump';
  throw new Error(`Tipe sumber "${filePath}" tidak dikenali. Gunakan .json atau .sql/.sql.gz.`);
}

/**
 * Susun urutan import berdasarkan dependensi FK (topological sort).
 *
 * @param {string[]} tables Daftar tabel.
 * @returns {string[]} Urutan import.
 */
export function planOrder(tables) {
  const edges = FOREIGN_KEYS.filter((rel) => tables.includes(rel.child) && tables.includes(rel.parent));
  const masuk = new Map(tables.map((t) => [t, 0]));
  for (const rel of edges) masuk.set(rel.child, masuk.get(rel.child) + 1);

  const siap = tables.filter((t) => masuk.get(t) === 0).sort();
  const urutan = [];

  while (siap.length > 0) {
    const tabel = siap.shift();
    urutan.push(tabel);
    for (const rel of edges) {
      if (rel.parent !== tabel) continue;
      const sisa = masuk.get(rel.child) - 1;
      masuk.set(rel.child, sisa);
      if (sisa === 0) {
        siap.push(rel.child);
        siap.sort();
      }
    }
  }

  if (urutan.length !== tables.length) {
    throw new Error('Siklus dependensi FK terdeteksi pada tabel sumber.');
  }
  return urutan;
}

/**
 * Baca payload seed JSON.
 *
 * @param {string} path Path file JSON.
 */
export function readSeed(path) {
  const isi = readFileSync(path, 'utf-8');
  const payload = JSON.parse(isi);
  if (!payload || typeof payload.tables !== 'object') {
    throw new Error('Payload seed harus berformat { "tables": { "tabel": [ ... ] } }');
  }
  return payload;
}

/**
 * Jalankan pipeline import.
 *
 * @param {string} sumber Path file sumber.
 * @param {{dryRun?: boolean}} opsi Opsi jalannya.
 */
export async function main(sumber, opsi = {}) {
  const tipe = detectSource(sumber);

  if (tipe === 'mysqldump') {
    console.error(
      '[import] Sumber mysqldump terdeteksi tetapi belum dikonversi otomatis.\n' +
        '        Konversi dump ke payload JSON { "tables": { ... } } lalu jalankan ulang.',
    );
    process.exitCode = 2;
    return;
  }

  const payload = readSeed(resolve(sumber));
  const tables = Object.keys(payload.tables);
  const urutan = planOrder(tables);

  console.log(`[import] ${tables.length} tabel, urutan import:`);
  for (const tabel of urutan) {
    console.log(`  - ${tabel} (${payload.tables[tabel].length} baris)`);
  }

  if (opsi.dryRun) {
    console.log('[import] Mode dry-run: tidak ada data yang ditulis.');
    return;
  }

  const prisma = new PrismaClient();
  try {
    for (const tabel of urutan) {
      const baris = payload.tables[tabel];
      if (!baris.length) continue;

      // Nama tabel pada model Prisma = nama tabel DB lowercase dengan `@@map`,
      // jadi akses via `$queryRawUnsafe` menjaga nama kolom apa adanya.
      await prisma.$transaction(
        baris.map((row) =>
          prisma.$executeRawUnsafe(
            buildInsert(tabel, row),
          ),
        ),
        { timeout: 60_000 },
      );
      console.log(`[import] ${tabel}: ${baris.length} baris masuk`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Escape identifier SQL (nama tabel / nama kolom).
 *
 * Identifier PostgreSQL ditulis di dalam kutip ganda. Kutip ganda di dalam
 * identifier harus di-DOUBLE (`""`), kalau tidak attacker bisa menutup kutip
 * dan menyuntikkan SQL — mis. nama kolom `evil") VALUES (1,2,3); --` tanpa
 * escaping menjadi:
 *   INSERT INTO "siswa" ("evil") VALUES (1,2,3); --") VALUES (...)
 *
 * Null byte juga ditolak: PostgreSQL memotong string di null byte, sehingga
 * `siswa\0x` bisa menjadi `siswa` + sisipan tak terlihat.
 *
 * @param {string} nama Identifier yang akan di-escape.
 * @param {string} label Label untuk pesan error (mis. "nama tabel").
 * @returns {string} Identifier aman, TANPA kutip pembungkus.
 */
export function escapeIdentifier(nama, label = 'identifier') {
  if (typeof nama !== 'string' || nama.length === 0) {
    throw new Error(`${label} tidak boleh kosong`);
  }
  if (nama.includes('\u0000')) {
    throw new Error(`${label} "${nama}" memuat null byte yang tidak diizinkan`);
  }
  return nama.replace(/"/g, '""');
}

/**
 * Bangun statement INSERT untuk satu baris.
 *
 * Nama kolom & nilai di-escape; nilai `null` ditulis literal NULL.
 *
 * @param {string} tabel Nama tabel.
 * @param {Record<string, unknown>} row Baris data.
 */
export function buildInsert(tabel, row) {
  const tabelSql = escapeIdentifier(tabel, 'nama tabel');
  const kolom = Object.keys(row);
  const kolomSql = kolom
    .map((nama) => `"${escapeIdentifier(nama, 'nama kolom')}"`)
    .join(', ');
  const nilaiSql = kolom
    .map((nama) => {
      const nilai = row[nama];
      if (nilai === null || nilai === undefined) return 'NULL';
      if (typeof nilai === 'number' || typeof nilai === 'bigint') return String(nilai);
      if (typeof nilai === 'boolean') return nilai ? 'TRUE' : 'FALSE';
      if (nilai instanceof Date) return `'${nilai.toISOString()}'`;
      if (typeof nilai === 'object') return `'${JSON.stringify(nilai).replace(/'/g, "''")}'`;
      return `'${String(nilai).replace(/'/g, "''")}'`;
    })
    .join(', ');

  return `INSERT INTO "${tabelSql}" (${kolomSql}) VALUES (${nilaiSql}) ON CONFLICT DO NOTHING`;
}

// Jalankan sebagai CLI.
if (process.argv[1] && process.argv[1].endsWith('import-to-postgres.mjs')) {
  const args = process.argv.slice(2);
  const sumber = args.find((arg) => !arg.startsWith('--'));
  const dryRun = args.includes('--dry-run');

  if (!sumber) {
    console.error('Pemakaian: node scripts/import-to-postgres.mjs <sumber.json> [--dry-run]');
    process.exit(2);
  }

  main(sumber, { dryRun }).catch((error) => {
    console.error('[import] Gagal:', error.message);
    process.exit(1);
  });
}
