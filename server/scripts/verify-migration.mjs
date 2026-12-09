/**
 * Verifikasi hasil migrasi legacy -> PostgreSQL `pssp_v2`.
 *
 * Yang diperiksa:
 * - jumlah baris per tabel (sumber vs tujuan),
 * - FK orphan (baris anak yang induknya tidak ada),
 * - sample perbandingan field-by-field.
 *
 * Jalankan:
 *   node scripts/verify-migration.mjs <sumber.json> [--sample=50]
 *
 * Exit code: 0 = lolos, 1 = ada selisih/orphan, 2 = sumber tidak valid.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

/** Relasi FK antar tabel. */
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
 * Hitung jumlah baris per tabel pada payload seed.
 *
 * @param {Record<string, unknown[]>} tables Payload seed.
 */
export function summarize(tables) {
  const hasil = {};
  for (const [tabel, baris] of Object.entries(tables)) {
    hasil[tabel] = Array.isArray(baris) ? baris.length : 0;
  }
  return hasil;
}

/**
 * Bandingkan jumlah baris sumber vs tujuan.
 *
 * @param {Record<string, number>} source Jumlah baris sumber.
 * @param {Record<string, number>} target Jumlah baris tujuan.
 */
export function diffCounts(source, target) {
  const tabel = new Set([...Object.keys(source), ...Object.keys(target)]);
  const differences = [];

  for (const nama of [...tabel].sort()) {
    const a = source[nama] ?? 0;
    const b = target[nama] ?? 0;
    if (a !== b) differences.push({ table: nama, source: a, target: b });
  }

  return { ok: differences.length === 0, differences };
}

/**
 * Cari baris anak yang FK-nya menunjuk induk yang tidak ada.
 *
 * @param {Record<string, unknown[]>} tables Data per tabel.
 */
export function findOrphans(tables) {
  const orphans = [];

  for (const rel of FOREIGN_KEYS) {
    const barisAnak = tables[rel.child] ?? [];
    const barisInduk = tables[rel.parent] ?? [];
    const indukAda = new Set(
      barisInduk.map((baris) => String(baris[rel.parentColumn])),
    );

    for (const baris of barisAnak) {
      const nilai = baris[rel.childColumn];
      if (nilai === null || nilai === undefined || nilai === '') continue;
      if (!indukAda.has(String(nilai))) {
        orphans.push({
          child: rel.child,
          childId: baris.id,
          missingParentId: nilai,
        });
      }
    }
  }

  return orphans;
}

/**
 * Bandingkan sample baris sumber vs tujuan field-by-field.
 *
 * @param {string} tabel Nama tabel.
 * @param {unknown[]} sumber Baris sumber.
 * @param {unknown[]} tujuan Baris tujuan.
 * @param {number} sample Berapa baris yang dibandingkan.
 */
export function compareSample(tabel, sumber, tujuan, sample = 50) {
  const selaras = new Map(tujuan.map((baris) => [String(baris.id), baris]));
  const beda = [];

  for (const baris of sumber.slice(0, sample)) {
    const target = selaras.get(String(baris.id));
    if (!target) {
      beda.push({ tabel, id: baris.id, field: '(baris)', sumber: 'ada', tujuan: 'hilang' });
      continue;
    }

    for (const [nama, nilai] of Object.entries(baris)) {
      if (nama === 'id') continue;
      const nilaiTarget = target[nama];
      if (String(nilai ?? '') !== String(nilaiTarget ?? '')) {
        beda.push({
          tabel,
          id: baris.id,
          field: nama,
          sumber: nilai ?? null,
          tujuan: nilaiTarget ?? null,
        });
      }
    }
  }

  return beda;
}

/**
 * Jalankan verifikasi.
 *
 * @param {string} sumber Path file seed JSON.
 * @param {{sample?: number}} opsi Opsi.
 */
export async function main(sumber, opsi = {}) {
  const sample = opsi.sample ?? 50;
  const payload = JSON.parse(readFileSync(resolve(sumber), 'utf-8'));

  if (!payload || typeof payload.tables !== 'object') {
    console.error('[verify] Sumber tidak valid: payload harus punya key "tables".');
    process.exitCode = 2;
    return;
  }

  const source = summarize(payload.tables);
  const prisma = new PrismaClient();

  try {
    const target = {};
    const targetRows = {};

    for (const tabel of Object.keys(payload.tables)) {
      const hasil = await prisma.$queryRawUnsafe(
        `SELECT * FROM "${tabel}" ORDER BY id LIMIT ${Math.max(sample, 1000)}`,
      );
      targetRows[tabel] = hasil;
      const jumlah = await prisma.$queryRawUnsafe(
        `SELECT COUNT(*)::int AS total FROM "${tabel}"`,
      );
      target[tabel] = jumlah[0]?.total ?? 0;
    }

    const diff = diffCounts(source, target);
    const orphans = findOrphans(targetRows);
    // Orphan juga dicek pada sumber — kalau induknya hilang saat diekstrak,
    // tujuannya akan mewarisi FK yatim.
    const orphansSumber = findOrphans(payload.tables);

    const bedaSample = [];
    for (const tabel of Object.keys(payload.tables)) {
      bedaSample.push(
        ...compareSample(tabel, payload.tables[tabel], targetRows[tabel], sample),
      );
    }

    console.log('[verify] Ringkasan jumlah baris:');
    for (const tabel of Object.keys(source).sort()) {
      const tanda = source[tabel] === target[tabel] ? 'OK ' : 'SELISIH';
      console.log(`  ${tanda} ${tabel}: sumber=${source[tabel]} target=${target[tabel] ?? 0}`);
    }

    if (!diff.ok) {
      console.error('\n[verify] SELISIH jumlah baris terdeteksi:');
      for (const d of diff.differences) {
        console.error(`  - ${d.table}: sumber=${d.source} target=${d.target}`);
      }
    }

    if (orphans.length > 0 || orphansSumber.length > 0) {
      console.error(
        `\n[verify] ${orphans.length} orphan di tujuan, ${orphansSumber.length} orphan di sumber:`,
      );
      for (const o of [...orphansSumber, ...orphans].slice(0, 50)) {
        console.error(
          `  - ${o.child}#${o.childId} -> induk#${o.missingParentId}`,
        );
      }
    }

    if (bedaSample.length > 0) {
      console.error(`\n[verify] ${bedaSample.length} perbedaan field pada sample:`);
      for (const b of bedaSample.slice(0, 50)) {
        console.error(`  - ${b.tabel}#${b.id}.${b.field}: sumber=${b.sumber} target=${b.tujuan}`);
      }
    }

    const lolos =
      diff.ok && orphans.length === 0 && orphansSumber.length === 0 && bedaSample.length === 0;
    if (lolos) {
      console.log('\n[verify] LOLOS — data sumber dan tujuan identik.');
      process.exitCode = 0;
    } else {
      console.error('\n[verify] GAGAL — ada selisih yang harus diperbaiki.');
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

// Jalankan sebagai CLI.
if (process.argv[1] && process.argv[1].endsWith('verify-migration.mjs')) {
  const args = process.argv.slice(2);
  const sumber = args.find((arg) => !arg.startsWith('--'));
  const argSample = args.find((arg) => arg.startsWith('--sample='));
  const sample = argSample ? Number(argSample.split('=')[1]) : 50;

  if (!sumber) {
    console.error('Pemakaian: node scripts/verify-migration.mjs <sumber.json> [--sample=50]');
    process.exit(2);
  }

  main(sumber, { sample }).catch((error) => {
    console.error('[verify] Gagal:', error.message);
    process.exit(1);
  });
}
