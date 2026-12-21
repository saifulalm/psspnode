import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

/**
 * DDL idempoten tabel akses siswa & pengaturan forum.
 *
 * Ditulis manual (bukan `prisma migrate`) mengikuti pola `ensure-forum.mjs`.
 * Semua perintah aman diulang.
 */

const ddl = [
  `CREATE TABLE IF NOT EXISTS siswa_akses (
    id BIGSERIAL PRIMARY KEY,
    siswa_id BIGINT NOT NULL REFERENCES siswa(id) ON DELETE CASCADE ON UPDATE CASCADE,
    fitur VARCHAR(40) NOT NULL,
    -- Default FALSE: baris hanya ada bila administrator sudah memutuskan.
    diizinkan BOOLEAN NOT NULL DEFAULT FALSE,
    diatur_oleh BIGINT REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT siswa_akses_siswa_fitur_uniq UNIQUE (siswa_id, fitur)
  )`,
  'CREATE INDEX IF NOT EXISTS siswa_akses_siswa_id_idx ON siswa_akses(siswa_id)',
  `CREATE TABLE IF NOT EXISTS forum_pengaturan (
    id INT PRIMARY KEY DEFAULT 1,
    nama VARCHAR(120) NOT NULL,
    deskripsi TEXT,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT forum_pengaturan_tunggal CHECK (id = 1)
  )`,
  `INSERT INTO forum_pengaturan (id, nama, deskripsi)
    VALUES (1, 'Forum Siswa PSSP', 'Ruang diskusi lintas provinsi untuk penerima beasiswa PSSP.')
  ON CONFLICT (id) DO NOTHING`,
  'ALTER TABLE forum_kategori ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
  // Akun yang dibuat otomatis dengan kata sandi awal WAJIB menggantinya
  // sebelum boleh memakai aplikasi. Flag ini yang menegakkannya di server.
  'ALTER TABLE "users" ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE',
];

/**
 * Pasang tabel akses siswa & pengaturan forum pada basis data target.
 *
 * @param db Klien Prisma yang sudah terhubung ke target.
 */
export function ensureSiswaAkses(db) {
  return db.$transaction(ddl.map((sql) => db.$executeRawUnsafe(sql)));
}

const dijalankanLangsung = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (dijalankanLangsung && process.argv.includes('--dry-run')) {
  console.log(ddl.join(';\n'));
} else if (dijalankanLangsung) {
  if (!process.env.DATABASE_URL) throw new Error('Tetapkan DATABASE_URL target secara eksplisit.');
  const db = new PrismaClient();
  try {
    await ensureSiswaAkses(db);
  } finally {
    await db.$disconnect();
  }
}
