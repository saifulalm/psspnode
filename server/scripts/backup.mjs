#!/usr/bin/env node
/**
 * Backup bundle PSSP: isi database + folder unggahan + manifest.
 *
 *   node scripts/backup.mjs [--out DIR] [--skip-db] [--skip-files]
 *                           [--uploads DIR] [--exclude sessions]
 *
 * Hasil: satu folder `backups/pssp-<stamp>/` berisi
 *   database.json   seluruh baris per tabel (hasil Prisma, bukan SQL mentah)
 *   uploads.tar.gz  arsip folder unggahan apa adanya
 *   manifest.json   jumlah baris, ukuran, sha256, asal database
 *
 * Tanpa pg_dump/mysqldump: satu-satunya alat yang dibutuhkan Node + tar.
 * Restore-nya ada di scripts/restore.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PrismaClient, Prisma } from '@prisma/client';
import { introspect, renderStatements, renderSql } from './lib/ddl.mjs';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
  const out = { out: null, skipDb: false, skipFiles: false, uploads: null, exclude: [] };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--skip-db') out.skipDb = true;
    else if (a === '--skip-files') out.skipFiles = true;
    else if (a === '--out') out.out = argv[++i];
    else if (a === '--uploads') out.uploads = argv[++i];
    else if (a === '--exclude') out.exclude.push(...String(argv[++i]).split(','));
    else {
      console.error(`argumen tidak dikenal: ${a}`);
      process.exit(2);
    }
  }
  return out;
}

const stamp = () => {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

function sha256(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (c) => h.update(c))
      .on('error', reject)
      .on('end', () => resolve(h.digest('hex')));
  });
}

function countFiles(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) {
        files += 1;
        bytes += fs.statSync(p).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
}

/** Model Prisma dalam urutan induk -> anak, supaya foreign key selalu terpenuhi. */
function modelGraph() {
  const models = Prisma.dmmf.datamodel.models.map((m) => ({
    name: m.name,
    table: m.dbName || m.name,
    delegate: m.name[0].toLowerCase() + m.name.slice(1),
    fields: m.fields,
    idField: m.fields.find((f) => f.isId) || null,
  }));
  const byName = new Map(models.map((m) => [m.name, m]));
  const deps = new Map(models.map((m) => [m.name, new Set()]));
  for (const m of models) {
    for (const f of m.fields) {
      if (f.kind === 'object' && f.relationFromFields?.length && byName.has(f.type) && f.type !== m.name) {
        deps.get(m.name).add(f.type);
      }
    }
  }
  const order = [];
  const state = new Map();
  const visit = (name, trail) => {
    if (state.get(name) === 'done') return;
    if (state.get(name) === 'open') throw new Error(`relasi melingkar: ${[...trail, name].join(' -> ')}`);
    state.set(name, 'open');
    for (const dep of deps.get(name)) visit(dep, [...trail, name]);
    state.set(name, 'done');
    order.push(name);
  };
  for (const m of models) visit(m.name, []);
  return { models, order, byName, deps };
}

function encode(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return { $bytes: value.toString('base64') };
  if (typeof value === 'object') return JSON.parse(JSON.stringify(value));
  return value;
}

async function backupDatabase(bundleDir, exclude) {
  const prisma = new PrismaClient();
  const started = Date.now();
  try {
    const { models, order, byName } = modelGraph();
    const tables = {};
    const counts = {};
    let total = 0;
    for (const name of order) {
      const m = byName.get(name);
      if (exclude.includes(m.table) || exclude.includes(m.name)) {
        counts[m.table] = 'dilewati';
        continue;
      }
      const rows = await prisma[m.delegate].findMany();
      tables[m.table] = rows.map((row) => {
        const out = {};
        for (const [k, v] of Object.entries(row)) out[k] = encode(v);
        return out;
      });
      counts[m.table] = rows.length;
      total += rows.length;
      process.stderr.write(`  ${m.table.padEnd(20)} ${String(rows.length).padStart(6)} baris\n`);
    }
    const payload = {
      format: 'pssp-dataset',
      version: 1,
      exportedAt: new Date().toISOString(),
      prismaClient: Prisma.prismaVersion?.client ?? null,
      order: order.map((n) => byName.get(n).table).filter((t) => t in tables),
      counts,
      tables,
    };
    const file = path.join(bundleDir, 'database.json');
    fs.writeFileSync(file, JSON.stringify(payload));
    process.stderr.write(`  database.json ${mb(fs.statSync(file).size)}, ${total} baris, ${((Date.now() - started) / 1000).toFixed(1)}s\n`);

    const schema = await introspect(prisma);
    const statements = renderStatements(schema);
    const schemaFile = path.join(bundleDir, 'schema.sql');
    fs.writeFileSync(schemaFile, renderSql(statements, [
      'Struktur tabel PSSP (dibuat dari katalog PostgreSQL saat backup).',
      'Dipakai scripts/restore.mjs untuk menyiapkan database tujuan yang masih kosong.',
      `Dibuat ${new Date().toISOString()} · ${schema.tables.length} tabel · ${statements.length} perintah`,
      'Bisa juga dijalankan manual: psql "$DATABASE_URL" -f schema.sql',
    ]));
    process.stderr.write(`  schema.sql ${schema.tables.length} tabel, ${statements.length} perintah\n`);
    return {
      file, counts, total, order: payload.order,
      schema: { file: schemaFile, tables: schema.tables.length, statements: statements.length },
    };

  } finally {
    await prisma.$disconnect();
  }
}

function backupFiles(bundleDir, uploadRoot) {
  if (!fs.existsSync(uploadRoot)) throw new Error(`folder unggahan tidak ditemukan: ${uploadRoot}`);
  const tgz = path.join(bundleDir, 'uploads.tar.gz');
  const started = Date.now();
  const res = spawnSync('tar', ['-czf', tgz, '.'], { cwd: uploadRoot, stdio: ['ignore', 'inherit', 'inherit'] });
  if (res.error) throw new Error(`tar gagal: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`tar keluar dengan kode ${res.status}`);
  const { files, bytes } = countFiles(uploadRoot);
  process.stderr.write(`  uploads.tar.gz ${mb(fs.statSync(tgz).size)} dari ${files} berkas (${mb(bytes)}), ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
  return { file: tgz, files, bytes };
}

function databaseInfo() {
  const url = process.env.DATABASE_URL || '';
  const info = { dialect: url.startsWith('mysql') ? 'mysql' : 'postgresql' };
  try {
    const u = new URL(url);
    info.host = u.hostname;
    info.port = u.port || '(default)';
    info.name = u.pathname.replace(/^\//, '');
  } catch {
    info.name = '(tidak terbaca dari DATABASE_URL)';
  }
  return info;
}

async function main() {
  loadEnv();
  const opt = args();
  if (!process.env.DATABASE_URL && !opt.skipDb) {
    console.error('DATABASE_URL belum diset (server/.env atau environment).');
    process.exit(2);
  }
  const uploadRoot = path.resolve(opt.uploads || process.env.UPLOAD_ROOT || path.join(SERVER_DIR, 'uploads'));
  const bundleDir = path.resolve(opt.out || path.join(SERVER_DIR, 'backups', `pssp-${stamp()}`));
  fs.mkdirSync(bundleDir, { recursive: true });

  console.log(`Backup PSSP -> ${bundleDir}`);
  const manifest = {
    format: 'pssp-backup',
    version: 1,
    createdAt: new Date().toISOString(),
    database: databaseInfo(),
    uploadRoot,
    uploads: null,
    databaseFile: null,
    counts: {},
    rowTotal: 0,
    checksums: {},
  };

  if (!opt.skipDb) {
    console.log('Database:');
    const db = await backupDatabase(bundleDir, opt.exclude);
    manifest.databaseFile = path.basename(db.file);
    manifest.counts = db.counts;
    manifest.rowTotal = db.total;
    manifest.tableOrder = db.order;
    manifest.checksums[manifest.databaseFile] = await sha256(db.file);
    manifest.schema = {
      file: path.basename(db.schema.file),
      tables: db.schema.tables,
      statements: db.schema.statements,
    };
    manifest.checksums[manifest.schema.file] = await sha256(db.schema.file);
  }

  if (!opt.skipFiles) {
    console.log('Aset unggahan:');
    const files = backupFiles(bundleDir, uploadRoot);
    manifest.uploads = { file: path.basename(files.file), files: files.files, bytes: files.bytes };
    manifest.checksums[manifest.uploads.file] = await sha256(files.file);
  }

  if (manifest.databaseFile) manifest.checksums[manifest.databaseFile] = await sha256(path.join(bundleDir, manifest.databaseFile));
  if (manifest.uploads) manifest.checksums[manifest.uploads.file] = await sha256(path.join(bundleDir, manifest.uploads.file));

  const manifestPath = path.join(bundleDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  console.log(`\nSelesai: ${bundleDir}`);
  console.log(`  tabel       : ${Object.keys(manifest.counts).length}, ${manifest.rowTotal} baris`);
  if (manifest.uploads) console.log(`  berkas      : ${manifest.uploads.files} (${mb(manifest.uploads.bytes)})`);
  console.log(`  manifest    : ${manifestPath}`);
  console.log(`\nLangkah berikutnya: pindahkan folder itu ke server, lalu jalankan`);
  console.log(`  node scripts/restore.mjs ${path.relative(process.cwd(), bundleDir) || '.'} --yes`);
}

main().catch((err) => {
  console.error(`Backup gagal: ${err.message}`);
  process.exit(1);
});
