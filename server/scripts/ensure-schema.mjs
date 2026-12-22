#!/usr/bin/env node
/**
 * Menyinkronkan skema PostgreSQL dengan `prisma/schema.prisma`.
 *
 * Proyek ini TIDAK menyimpan folder `prisma/migrations` — skema dikelola
 * lewat DDL idempoten (CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS).
 * Karena itu tiap deploy harus menjalankan skrip-skrip `ensure-*.mjs`.
 *
 * Tanpa ini, query Anyanya gagal 500 "INTERNAL_ERROR" begitu skema di server
 * tertinggal dari kode. Contoh nyata: kolom `users.must_change_password`
 * baru ada di commit redesign Akses Siswa, sedangkan basis data server
 * di-restore jauh sebelumnya. Prisma memilih SEMUA kolom saat query, jadi
 * satu kolom yang belum ada membuat seluruh query pada tabel itu gagal.
 *
 * Semua perintah idempoten — aman diulang.
 *
 * Jalankan:
 *   node scripts/ensure-schema.mjs            # sinkronkan
 *   node scripts/ensure-schema.mjs --dry-run  # hanya tampilkan rencana
 */
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = dirname(dirname(fileURLToPath(import.meta.url)));

/**
 * Skrip `ensure-*.mjs` yang dijalankan berurutan.
 *
 * Urutan penting: kolom dasar dulu, baru tabel yang merujuknya.
 */
const SKRIP = [
  ['ensure-columns.mjs', 'kolom tambahan (impor dataset PSSP)'],
  ['ensure-must-change-password.mjs', 'users.must_change_password'],
  ['ensure-forum.mjs', 'tabel forum (kategori, topik, balasan)'],
  ['ensure-siswa-akses.mjs', 'tabel siswa_akses & forum_pengaturan'],
  ['ensure-dokumen-akses.mjs', 'tabel dokumen_akses_pengaturan'],
  ['ensure-report-config.mjs', 'tabel report_configs'],
];

if (process.argv.includes('--dry-run')) {
  console.log('Rencana sinkronisasi skema:');
  for (const [, judul] of SKRIP) console.log(`  - ${judul}`);
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL belum diset. Jalankan dari folder server/ dengan .env tersedia.',
  );
}

for (const [file, judul] of SKRIP) {
  process.stdout.write(`  ... ${judul}\n`);
  const hasil = spawnSync(process.execPath, [join(serverDir, 'scripts', file)], {
    cwd: serverDir,
    stdio: 'inherit',
    env: process.env,
  });
  if (hasil.status !== 0) {
    console.error(`[ensure-schema] ${file} GAGAL (exit ${hasil.status}) — sinkronisasi berhenti.`);
    process.exit(hasil.status ?? 1);
  }
}

console.log('Skema tersinkron.');
