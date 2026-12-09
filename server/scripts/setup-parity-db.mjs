/**
 * Setup database paritas MySQL.
 *
 * Membuat database `pssp_parity` (replika skema DDL legacy `pssp`) lalu
 * meng-import DDL-nya. Database `pssp` (legacy) TIDAK pernah disentuh —
 * parity harness butuh skema legacy yang terisolasi supaya fixture bisa
 * ditulis & dihapus tanpa risiko.
 *
 * Jalankan: node scripts/setup-parity-db.mjs
 */
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const MYSQL_BIN = process.env.MYSQL_BIN ?? 'mysql';
const MYSQL_HOST = process.env.MYSQL_HOST ?? '127.0.0.1';
const MYSQL_PORT = process.env.MYSQL_PORT ?? '3306';
const MYSQL_USER = process.env.MYSQL_USER ?? 'root';
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD ?? '';
const MYSQLDUMP_BIN = process.env.MYSQLDUMP_BIN ?? 'mysqldump';
const LEGACY_DB = process.env.LEGACY_DB ?? 'pssp';
const PARITY_DB = process.env.MYSQL_PARITY_DB ?? 'pssp_parity';

/**
 * Jalankan perintah MySQL dengan argumen yang diberikan.
 *
 * @param {string} bin Path binary mysql.
 * @param {string[]} args Argumen tambahan.
 */
async function mysql(bin, args) {
  await execFileAsync(
    bin,
    [`-h${MYSQL_HOST}`, `-P${MYSQL_PORT}`, `-u${MYSQL_USER}`, `--password=${MYSQL_PASSWORD}`, ...args],
    { maxBuffer: 32 * 1024 * 1024 },
  );
}

async function main() {
  console.log(`Menyiapkan database paritas MySQL "${PARITY_DB}" ...`);

  // 1. Dump DDL (tanpa data) dari database legacy.
  const dumpFile = join(tmpdir(), 'pssp-parity-schema.sql');
  await mkdir(tmpdir(), { recursive: true });

  const { stdout } = await execFileAsync(
    MYSQLDUMP_BIN,
    [
      `-h${MYSQL_HOST}`,
      `-P${MYSQL_PORT}`,
      `-u${MYSQL_USER}`,
      `--password=${MYSQL_PASSWORD}`,
      '--no-data',
      '--skip-dump-date',
      '--routines',
      '--triggers',
      LEGACY_DB,
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );

  await writeFile(dumpFile, stdout, 'utf8');
  console.log(`  DDL legacy di-dump ke ${dumpFile}`);

  // 2. Buat database paritas (drop dulu supaya schema selalu fresh).
  await mysql(
    MYSQL_BIN,
    ['-e', `DROP DATABASE IF EXISTS \`${PARITY_DB}\`; CREATE DATABASE \`${PARITY_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`],
  );
  console.log(`  Database ${PARITY_DB} dibuat`);

  // 3. Import DDL — DDL dikirim lewat file (stdin `mysql.exe` di Windows
  //    dihitung sebagai pipe yang tidak pernah ditutup, sehingga proses
  //    hang). File dump dipakai lewat perintah `source` bawaan MySQL.
  //
  //    `cmd.exe /c` + redirect tidak dipakai: aturan quoting cmd pada Windows
  //    ("The filename, directory name, or volume label syntax is incorrect")
  //    rapuh. `source` via `-e` lebih deterministik.
  const dumpSqlPath = dumpFile.replace(/\\/g, '/');

  await execFileAsync(
    MYSQL_BIN,
    [
      `-h${MYSQL_HOST}`,
      `-P${MYSQL_PORT}`,
      `-u${MYSQL_USER}`,
      `--password=${MYSQL_PASSWORD}`,
      PARITY_DB,
      '-e',
      `source ${dumpSqlPath}`,
    ],
    { maxBuffer: 32 * 1024 * 1024, timeout: 120_000 },
  );
  console.log(`  DDL di-import ke ${PARITY_DB}`);

  // 4. Bersihkan file dump sementara.
  await rm(dumpFile, { force: true });

  // 5. Verifikasi jumlah tabel.
  const { stdout: hasil } = await execFileAsync(
    MYSQL_BIN,
    [
      `-h${MYSQL_HOST}`,
      `-P${MYSQL_PORT}`,
      `-u${MYSQL_USER}`,
      `--password=${MYSQL_PASSWORD}`,
      '--batch',
      '--skip-column-names',
      PARITY_DB,
      '-e',
      'SHOW TABLES;',
    ],
    { maxBuffer: 4 * 1024 * 1024 },
  );

  const jumlahTabel = hasil.split(/\r?\n/).filter((l) => l.trim()).length;
  console.log(`  Jumlah tabel: ${jumlahTabel}`);
  console.log('\nSelesai. Jalankan `node scripts/parity-check.mjs` untuk membandingkan.');
}

main().catch((error) => {
  console.error('[setup-parity] Gagal:', error.message);
  process.exit(1);
});
