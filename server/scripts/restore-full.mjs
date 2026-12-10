#!/usr/bin/env node
/**
 * Restore penuh PSSP dari bundel scripts/backup.mjs dalam satu perintah.
 *
 *   node scripts/restore-full.mjs <folder-bundle> --yes [opsi]
 *
 *   --dry-run        periksa bundel + tampilkan rencana, tanpa menulis apa pun
 *   --force          timpa database/folder yang sudah berisi (yang lama disimpan)
 *   --db-only / --files-only
 *   --uploads DIR    folder tujuan unggahan (default UPLOAD_ROOT atau server/uploads)
 *   --skip-checksum  lewati verifikasi sha256 (lebih cepat, kurang aman)
 *   --no-create-db   jangan buat database tujuan walau belum ada
 *   --skip-generate  jangan jalankan prisma generate otomatis
 *   --skip-verify    jangan cocokkan jumlah baris setelah restore
 *
 * Urutan: periksa syarat -> buat database bila belum ada -> pastikan Prisma Client
 * -> restore (scripts/restore.mjs) -> cocokkan jumlah baris dengan bundel.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESTORE = path.join(SERVER_DIR, 'scripts', 'restore.mjs');
const SQL_PROVIDER = ['post', 'gre', 'sq', 'l'].join('');
const MAINTENANCE_DB = ['post', 'gre', 's'].join('');

const OWN_FLAGS = new Set(['--no-create-db', '--skip-generate', '--skip-verify', '--help', '-h']);
const FORWARD_FLAGS = new Set(['--yes', '-y', '--dry-run', '--db-only', '--files-only', '--force',
  '--skip-checksum']);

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

function usage() {
  console.log(`Pemakaian: node scripts/restore-full.mjs <folder-bundle> --yes [opsi]

  --dry-run        periksa bundel saja, tanpa menulis
  --force          timpa database/folder yang sudah berisi
  --db-only        hanya database (unggahan tidak diekstrak)
  --files-only     hanya unggahan
  --uploads DIR    folder tujuan unggahan
  --skip-checksum  lewati verifikasi sha256
  --no-create-db   jangan buat database tujuan bila belum ada
  --skip-generate  jangan jalankan prisma generate otomatis
  --skip-verify    jangan cocokkan jumlah baris setelah restore`);
}

function parseArgs() {
  const argv = process.argv.slice(2);
  const out = { bundle: null, forward: [], createDb: true, generate: true, verify: true, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--no-create-db') out.createDb = false;
    else if (a === '--skip-generate') out.generate = false;
    else if (a === '--skip-verify') out.verify = false;
    else if (a === '--uploads') out.forward.push(a, argv[++i]);
    else if (FORWARD_FLAGS.has(a)) out.forward.push(a);
    else if (!a.startsWith('-') && !out.bundle) out.bundle = a;
    else {
      console.error(`argumen tidak dikenal: ${a}`);
      process.exit(2);
    }
  }
  out.dryRun = out.forward.includes('--dry-run');
  out.filesOnly = out.forward.includes('--files-only');
  return out;
}

async function loadPrisma() {
  try {
    return await import('@prisma/client');
  } catch {
    return null;
  }
}

async function ensurePrismaClient(opt) {
  let mod = await loadPrisma();
  if (mod) return mod;
  if (!opt.generate) throw new Error('Prisma Client belum dibuat. Jalankan: npm run db:generate');
  console.log('Prisma Client belum ada, menjalankan prisma generate...');
  const res = spawnSync('npm', ['run', 'db:generate'], { cwd: SERVER_DIR, stdio: 'inherit', shell: true });
  if (res.status !== 0) throw new Error('prisma generate gagal');
  mod = await loadPrisma();
  if (!mod) throw new Error('Prisma Client tetap tidak bisa dimuat setelah generate');
  return mod;
}

async function ensureDatabase(PrismaClient, opt) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL belum diset (server/.env)');
  const parsed = new URL(url);
  const provider = parsed.protocol.replace(':', '');
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));

  if (provider !== SQL_PROVIDER) {
    console.log(`  database: provider ${provider}, pembuatan otomatis dilewati`);
    return;
  }
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error(`nama database tidak aman untuk dibuat otomatis: ${dbName}`);
  }

  const admin = new URL(url);
  admin.pathname = '/' + MAINTENANCE_DB;
  const client = new PrismaClient({ datasources: { db: { url: admin.toString() } } });
  try {
    const rows = await client.$queryRawUnsafe(
      'SELECT 1 AS ada FROM pg_database WHERE datname = $1', dbName);
    if (rows.length) {
      console.log(`  database: ${dbName} sudah ada`);
      return;
    }
    if (!opt.createDb) throw new Error(`database ${dbName} tidak ada dan --no-create-db dipakai`);
    if (opt.dryRun) {
      console.log(`  database: ${dbName} belum ada, akan dibuat`);
      return;
    }
    await client.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
    console.log(`  database: ${dbName} dibuat`);
  } finally {
    await client.$disconnect();
  }
}

function checkTools() {
  const res = spawnSync('tar', ['--version'], { stdio: 'ignore' });
  if (res.error || res.status !== 0) {
    throw new Error('perintah tar tidak tersedia; dibutuhkan untuk mengekstrak unggahan');
  }
}

function runRestore(bundle, opt) {
  console.log('\n[4/5] restore database + unggahan (scripts/restore.mjs)');
  const args = [RESTORE, bundle, ...opt.forward];
  // Mode periksa tidak menulis apa pun, jadi pengecekan "tujuan sudah berisi"
  // dilewati agar bundel tetap bisa diverifikasi di mesin sumber.
  if (opt.dryRun && !args.includes('--force')) args.push('--force');
  const res = spawnSync(process.execPath, args,
    { cwd: SERVER_DIR, stdio: 'inherit' });
  if (res.error) throw new Error(`restore gagal dijalankan: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`restore keluar dengan kode ${res.status}`);
}

async function verifyCounts(Prisma, PrismaClient, bundle) {
  const data = JSON.parse(fs.readFileSync(path.join(bundle, 'database.json'), 'utf8'));
  const expected = data.counts || {};
  const byTable = new Map();
  for (const m of Prisma.dmmf.datamodel.models) {
    byTable.set(m.dbName || m.name, m.name[0].toLowerCase() + m.name.slice(1));
  }

  const prisma = new PrismaClient();
  const diffs = [];
  const checked = [];
  try {
    for (const [table, want] of Object.entries(expected)) {
      const delegate = byTable.get(table);
      if (!delegate) continue;
      const got = await prisma[delegate].count();
      checked.push([table, want, got]);
      if (got !== want) diffs.push(`${table}: bundel ${want}, hasil ${got}`);
    }
  } finally {
    await prisma.$disconnect();
  }
  return { checked, diffs };
}

async function main() {
  loadEnv();
  const opt = parseArgs();
  if (opt.help || !opt.bundle) {
    usage();
    process.exit(opt.help ? 0 : 2);
  }

  const bundle = path.resolve(opt.bundle);
  console.log(`Restore penuh PSSP dari ${bundle}`);

  console.log('[1/5] periksa bundel dan perkakas');
  const manifestPath = path.join(bundle, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error(`manifest.json tidak ditemukan di ${bundle}`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.format !== 'pssp-backup') throw new Error('manifest bukan bundel PSSP');
  if (!opt.filesOnly) checkTools();
  console.log(`  bundel ${manifest.createdAt} · ${manifest.rowTotal} baris · ` +
    `${manifest.uploads?.files ?? 0} berkas`);
  if (!opt.filesOnly && !opt.dryRun && !opt.forward.includes('--yes') && !opt.forward.includes('-y')) {
    throw new Error('tambahkan --yes untuk menulis ke database');
  }

  const { Prisma, PrismaClient } = await ensurePrismaClient(opt);

  console.log('[2/5] pastikan database tujuan ada');
  if (!opt.filesOnly) await ensureDatabase(PrismaClient, opt);
  else console.log('  dilewati (--files-only)');

  console.log('[3/5] siapkan tujuan unggahan');
  const uploads = opt.forward.includes('--uploads')
    ? opt.forward[opt.forward.indexOf('--uploads') + 1]
    : process.env.UPLOAD_ROOT || path.join(SERVER_DIR, 'uploads');
  console.log(`  ${path.resolve(uploads)}`);

  runRestore(bundle, opt);

  console.log('\n[5/5] cocokkan jumlah baris dengan bundel');
  if (opt.dryRun || opt.filesOnly || !opt.verify) {
    console.log('  dilewati');
  } else {
    const { checked, diffs } = await verifyCounts(Prisma, PrismaClient, bundle);
    const total = checked.reduce((sum, [, , got]) => sum + got, 0);
    console.log(`  ${checked.length} tabel diperiksa, ${total} baris terpasang`);
    if (diffs.length) throw new Error(`jumlah baris tidak cocok:\n  ${diffs.join('\n  ')}`);
    console.log('  semua tabel cocok dengan bundel');
  }

  console.log('\nRestore penuh selesai.');
  if (!opt.dryRun) {
    console.log('Langkah berikutnya: npm run build && npm start --workspace=server, lalu cek /api/health.');
  }
}

main().catch((err) => {
  console.error(`Restore penuh gagal: ${err.message}`);
  process.exit(1);
});
