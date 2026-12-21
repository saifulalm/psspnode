/**
 * Postinstall root — menyiapkan Prisma Client untuk workspace `server`.
 *
 * `@prisma/client` punya hook `postinstall` sendiri yang mencari `schema.prisma`
 * mulai dari root repo. Di monorepo ini schema ada di `server/prisma/`, jadi
 * hook tersebut tak menemukan apa pun dan menulis client sebagai stub throw.
 * Akibatnya seluruh tipe `Prisma.*` hilang dan `tsc` gagal ratusan error
 * (TS2694 `has no exported member 'SiswaWhereInput'`) serta `npm start` gagal
 * dengan "did not initialize yet".
 *
 * Skrip ini menutup celah itu: pastikan `server/.env` ada (dibuat dari
 * `.env.example` bila belum ada), lalu jalankan `prisma generate` dari dalam
 * workspace `server` supaya client ter-generate penuh.
 *
 * `prisma generate` tak butuh koneksi database, hanya variabel `DATABASE_URL`
 * yang harus terdefinisi supaya skema tervalidasi.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootRepo = dirname(dirname(fileURLToPath(import.meta.url)));
const serverDir = join(rootRepo, 'server');
const envFile = join(serverDir, '.env');
const envExample = join(serverDir, '.env.example');

/** Pastikan `server/.env` ada agar `prisma generate` bisa memuat `DATABASE_URL`. */
function pastikanEnvAda() {
  if (existsSync(envFile)) return 'memakai .env yang ada';
  if (!existsSync(envExample)) return 'tidak ada .env maupun .env.example';
  copyFileSync(envExample, envFile);
  return '.env dibuat dari .env.example (isi DATABASE_URL sebelum start)';
}

/** Cari berkas CLI Prisma yang bisa dijalankan `node` langsung (lintas OS). */
function jalurCliPrisma() {
  const pkgPath = require.resolve('prisma/package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.prisma;
  return join(dirname(pkgPath), bin ?? 'build/index.js');
}

/** Jalankan `prisma generate` di dalam workspace server. */
function generateClient() {
  const hasil = spawnSync(process.execPath, [jalurCliPrisma(), 'generate'], {
    cwd: serverDir,
    stdio: 'inherit',
  });
  return hasil.status === 0;
}

const statusEnv = pastikanEnvAda();
console.log(`[postinstall] ${statusEnv}`);

if (!generateClient()) {
  // Gagal keras: client stub akan membuat build server lolos diam-diam dan
  // aplikasi crash saat start. Lebih baik `npm ci` berhenti di sini.
  console.error('[postinstall] prisma generate GAGAL — Prisma Client tak ter-generate.');
  process.exit(1);
}

console.log('[postinstall] Prisma Client siap.');
