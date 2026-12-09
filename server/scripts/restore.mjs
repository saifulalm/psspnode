#!/usr/bin/env node
/**
 * Pulihkan bundle PSSP yang dibuat scripts/backup.mjs ke server baru.
 *
 *   node scripts/restore.mjs <folder-bundle> --yes [opsi]
 *
 *   --yes            wajib: menyatakan bahwa data akan ditulis
 *   --dry-run        hanya periksa checksum + tampilkan rencana (tanpa tulis)
 *   --db-only / --files-only
 *   --uploads DIR    folder tujuan unggahan (default UPLOAD_ROOT atau server/uploads)
 *   --force          timpa database/folder yang sudah berisi (yang lama disimpan, tidak dihapus)
 *   --skip-checksum   lewati verifikasi sha256 (lebih cepat, kurang aman)
 *
 * Urutan aman: verifikasi -> impor induk ke anak -> reset sequence -> ekstrak berkas -> cocokkan jumlah.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PrismaClient, Prisma } from '@prisma/client';
import { parseSql } from './lib/ddl.mjs';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHUNK = 500;

function loadEnv() {
  const file = path.join(SERVER_DIR, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    const key = line.slice(0, i).trim();
    if (!(key in process.env)) process.env[key] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
  }
}

function args() {
  const argv = process.argv.slice(2);
  const out = { bundle: null, yes: false, dryRun: false, dbOnly: false, filesOnly: false,
    uploads: null, force: false, skipChecksum: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--yes' || a === '-y') out.yes = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--db-only') out.dbOnly = true;
    else if (a === '--files-only') out.filesOnly = true;
    else if (a === '--force') out.force = true;
    else if (a === '--skip-checksum') out.skipChecksum = true;
    else if (a === '--uploads') out.uploads = argv[++i];
    else if (!a.startsWith('--') && !out.bundle) out.bundle = a;
    else {
      console.error(`argumen tidak dikenal: ${a}`);
      process.exit(2);
    }
  }
  return out;
}

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');

function sha256(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (c) => h.update(c)).on('error', reject)
      .on('end', () => resolve(h.digest('hex')));
  });
}

function countFiles(dir) {
  let files = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(d, e.name));
      else if (e.isFile()) files += 1;
    }
  };
  walk(dir);
  return files;
}

function decode(fieldType, value) {
  if (value === null || value === undefined) return null;
  switch (fieldType) {
    case 'BigInt':
      return typeof value === 'bigint' ? value : BigInt(String(value));
    case 'DateTime':
      return value instanceof Date ? value : new Date(value);
    case 'Bytes':
      return Buffer.from(value?.$bytes ?? value, 'base64');
    default:
      return value;
  }
}

function modelIndex() {
  const models = Prisma.dmmf.datamodel.models;
  const byTable = new Map();
  for (const m of models) {
    byTable.set(m.dbName || m.name, {
      name: m.name,
      table: m.dbName || m.name,
      delegate: m.name[0].toLowerCase() + m.name.slice(1),
      types: Object.fromEntries(m.fields.filter((f) => f.kind === 'scalar').map((f) => [f.name, f.type])),
      idField: m.fields.find((f) => f.isId) || null,
    });
  }
  return byTable;
}

async function verifyBundle(bundle, manifest, opt) {
  const problems = [];
  for (const [name, expected] of Object.entries(manifest.checksums || {})) {
    const file = path.join(bundle, name);
    if (!fs.existsSync(file)) {
      problems.push(`${name} tidak ada`);
      continue;
    }
    if (opt.skipChecksum) continue;
    process.stderr.write(`  memeriksa ${name} ... `);
    const got = await sha256(file);
    process.stderr.write(got === expected ? 'cocok\n' : 'TIDAK COCOK\n');
    if (got !== expected) problems.push(`${name}: sha256 berbeda dari manifest`);
  }
  return problems;
}

async function resetSequences(prisma, tables) {
  const url = process.env.DATABASE_URL || '';
  if (url.startsWith('mysql')) return [];
  const done = [];
  for (const m of tables.values()) {
    if (!m.idField || !['Int', 'BigInt'].includes(m.idField.type)) continue;
    const col = m.idField.name;
    try {
      const seqRows = await prisma.$queryRawUnsafe(
        `SELECT pg_get_serial_sequence('"${m.table}"', '${col}') AS seq`);
      const seq = seqRows?.[0]?.seq;
      if (!seq) continue;
      const maxRows = await prisma.$queryRawUnsafe(
        `SELECT MAX("${col}")::text AS max FROM "${m.table}"`);
      const max = maxRows?.[0]?.max;
      if (max === null || max === undefined) {
        await prisma.$executeRawUnsafe(`SELECT setval('${seq}', 1, false)`);
      } else {
        await prisma.$executeRawUnsafe(`SELECT setval('${seq}', ${max}, true)`);
      }
      done.push(`${m.table}.${col}`);
    } catch (err) {
      done.push(`${m.table}.${col} (dilewati: ${err.message.split('\n')[0]})`);
    }
  }
  return done;
}

async function countTables(prisma) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`);
  return rows?.[0]?.n ?? 0;
}

/**
 * Membuat tabel di database tujuan bila belum ada, memakai schema.sql dari bundel.
 * Di server baru tidak ada folder prisma/migrations, jadi DDL ikut dalam bundel.
 */
async function applySchema(bundle, manifest, prisma, opt) {
  const tables = await countTables(prisma);
  const file = manifest.schema?.file ? path.join(bundle, manifest.schema.file) : null;

  if (tables > 0) {
    console.log(`  skema: ${tables} tabel sudah ada, DDL dari bundel tidak dijalankan`);
    return { tables };
  }
  if (!file || !fs.existsSync(file)) {
    throw new Error('database tujuan belum punya tabel dan bundel ini tidak menyertakan schema.sql. ' +
      'Buat ulang bundel dengan scripts/backup.mjs versi ini, atau siapkan tabel lebih dulu.');
  }

  const statements = parseSql(fs.readFileSync(file, 'utf8'));
  if (opt.dryRun) {
    console.log(`  skema: ${statements.length} perintah akan membuat ${manifest.schema.tables} tabel (database kosong)`);
    return { tables: 0, willCreate: true };
  }

  console.log(`  skema: database kosong, membuat ${manifest.schema.tables} tabel...`);
  let applied = 0;
  for (const sql of statements) {
    try {
      await prisma.$executeRawUnsafe(sql);
      applied += 1;
    } catch (err) {
      const msg = String(err.message).split('\n').filter(Boolean).slice(-1)[0].trim();
      if (/already exists/i.test(msg)) continue;
      throw new Error(`DDL gagal pada perintah ${applied + 1}/${statements.length} ` +
        `(${sql.split('\n')[0].slice(0, 90)}): ${msg}`);
    }
  }
  const after = await countTables(prisma);
  console.log(`  skema: ${after} tabel siap (${applied} perintah)`);
  return { tables: after };
}

async function restoreDatabase(bundle, manifest, opt) {
  const file = path.join(bundle, manifest.databaseFile);
  if (!fs.existsSync(file)) throw new Error(`berkas database tidak ada: ${file}`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.format !== 'pssp-dataset') throw new Error('format database.json tidak dikenali');

  const prisma = new PrismaClient();
  const models = modelIndex();
  const order = (data.order || []).map((t) => models.get(t)).filter(Boolean);
  try {
    const state = await applySchema(bundle, manifest, prisma, opt);
    const current = {};
    let occupied = 0;
    for (const m of order) {
      if (state.tables === 0) {
        current[m.table] = 0;
        continue;
      }
      const n = await prisma[m.delegate].count();
      current[m.table] = n;
      occupied += n;
    }
    if (occupied > 0 && !opt.force) {
      const list = Object.entries(current).filter(([, n]) => n > 0)
        .map(([t, n]) => `${t}=${n}`).join(', ');
      throw new Error(`database tujuan sudah berisi ${occupied} baris (${list}). ` +
        'Jalankan dengan --force bila memang ingin menimpa.');
    }
    if (opt.dryRun) {
      console.log(`  database tujuan: ${occupied} baris`);
      for (const [table, rows] of Object.entries(data.tables)) {
        console.log(`  ${table.padEnd(20)} ${String(rows.length).padStart(6)} baris akan diimpor`);
      }
      return { counts: current, models };
    }

    if (occupied > 0) {
      console.log('  mengosongkan tabel tujuan (anak lebih dulu)...');
      for (const m of [...order].reverse()) await prisma[m.delegate].deleteMany();
    }

    for (const m of order) {
      const rows = data.tables[m.table] || [];
      let inserted = 0;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const slice = rows.slice(i, i + CHUNK).map((row) => {
          const out = {};
          for (const [k, v] of Object.entries(row)) out[k] = decode(m.types[k], v);
          return out;
        });
        await prisma[m.delegate].createMany({ data: slice });
        inserted += slice.length;
      }
      console.log(`  ${m.table.padEnd(20)} ${String(inserted).padStart(6)} baris`);
    }

    const seq = await resetSequences(prisma, new Map(order.map((m) => [m.table, m])));
    if (seq.length) console.log(`  sequence disetel: ${seq.join(', ')}`);

    const after = {};
    const diffs = [];
    for (const m of order) {
      after[m.table] = await prisma[m.delegate].count();
      const expected = data.counts?.[m.table];
      if (typeof expected === 'number' && expected !== after[m.table]) {
        diffs.push(`${m.table}: manifest ${expected}, hasil ${after[m.table]}`);
      }
    }
    if (diffs.length) throw new Error(`jumlah baris tidak cocok:\n  ${diffs.join('\n  ')}`);
    return { counts: after, models };
  } finally {
    await prisma.$disconnect();
  }
}

function restoreFiles(bundle, manifest, opt) {
  const tgz = path.join(bundle, manifest.uploads.file);
  if (!fs.existsSync(tgz)) throw new Error(`arsip berkas tidak ada: ${tgz}`);
  const target = path.resolve(opt.uploads || process.env.UPLOAD_ROOT || path.join(SERVER_DIR, 'uploads'));
  const existing = fs.existsSync(target) ? countFiles(target) : 0;

  if (opt.dryRun) {
    console.log(`  berkas: ${manifest.uploads.files} akan diekstrak ke ${target} (sekarang ${existing})`);
    return { target, files: existing };
  }

  if (existing > 0) {
    if (!opt.force) throw new Error(`folder tujuan sudah berisi ${existing} berkas: ${target}. ` +
      'Pakai --force; folder lama akan diganti nama, bukan dihapus.');
    const aside = `${target}.bak-${stamp()}`;
    fs.renameSync(target, aside);
    console.log(`  folder lama dipindah ke ${aside}`);
  }
  fs.mkdirSync(target, { recursive: true });
  const res = spawnSync('tar', ['-xzf', tgz, '-C', target], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (res.error) throw new Error(`tar gagal: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`tar keluar dengan kode ${res.status}`);
  const files = countFiles(target);
  console.log(`  ${files} berkas diekstrak ke ${target} (manifest: ${manifest.uploads.files})`);
  if (files !== manifest.uploads.files) {
    throw new Error(`jumlah berkas tidak cocok: hasil ${files}, manifest ${manifest.uploads.files}`);
  }
  return { target, files };
}

async function main() {
  loadEnv();
  const opt = args();
  if (!opt.bundle) {
    console.error('Pemakaian: node scripts/restore.mjs <folder-bundle> --yes [--dry-run] [--db-only|--files-only] [--force]');
    process.exit(2);
  }
  const bundle = path.resolve(opt.bundle);
  const manifestPath = path.join(bundle, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error(`manifest.json tidak ditemukan di ${bundle}`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.format !== 'pssp-backup') throw new Error('manifest bukan bundel PSSP');

  console.log(`Restore PSSP dari ${bundle}`);
  console.log(`  dibuat ${manifest.createdAt} · database ${manifest.database?.name ?? '?'} ` +
    `(${mb(manifest.uploads?.bytes ?? 0)} berkas, ${manifest.rowTotal} baris)`);

  const problems = await verifyBundle(bundle, manifest, opt);
  if (problems.length) throw new Error(`bundel tidak utuh:\n  ${problems.join('\n  ')}`);

  if (opt.dryRun) console.log('\nMode periksa saja (--dry-run), tidak ada yang ditulis.');

  if (!opt.filesOnly) {
    if (!opt.dryRun && !opt.yes) throw new Error('tambahkan --yes untuk menulis ke database');
    await restoreDatabase(bundle, manifest, opt);
  }

  if (!opt.dbOnly && manifest.uploads) {
    if (!opt.dryRun && !opt.yes) throw new Error('tambahkan --yes untuk mengekstrak berkas');
    restoreFiles(bundle, manifest, opt);
  }

  console.log('\nRestore selesai.');
  if (!opt.dryRun) {
    console.log('Langkah berikutnya: set DATABASE_URL + SESSION_SECRET, build, lalu cek /api/health.');
  }
}

main().catch((err) => {
  console.error(`Restore gagal: ${err.message}`);
  process.exit(1);
});
