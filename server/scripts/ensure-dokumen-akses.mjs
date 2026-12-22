import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

/**
 * DDL idempoten tabel pengaturan akses dokumen.
 *
 * Mengikuti pola `ensure-forum.mjs` / `ensure-siswa-akses.mjs`: skema
 * dikelola lewat DDL manual, bukan `prisma migrate`. Semua perintah aman
 * diulang.
 *
 * Pengaturan ini yang menentukan bagaimana berkas siswa boleh dibuka dari
 * halaman viewer: tampil saja, perlu kata sandi untuk mengunduh, atau
 * tidak boleh diunduh sama sekali.
 */

const ddl = [
  `CREATE TABLE IF NOT EXISTS dokumen_akses_pengaturan (
    id INT PRIMARY KEY DEFAULT 1,
    -- bebas | perlu_password | diblokir
    mode_unduh VARCHAR(20) NOT NULL DEFAULT 'perlu_password',
    -- hash bcrypt kata sandi unduh; NULL = belum disetel (unduh terkunci)
    password_hash TEXT,
    izinkan_klik_kanan BOOLEAN NOT NULL DEFAULT FALSE,
    masa_tiket_detik INT NOT NULL DEFAULT 120,
    catatan TEXT,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT dokumen_akses_pengaturan_tunggal CHECK (id = 1)
  )`,
  `ALTER TABLE dokumen_akses_pengaturan ADD COLUMN IF NOT EXISTS password_hash TEXT`,
  `INSERT INTO dokumen_akses_pengaturan (id, mode_unduh, izinkan_klik_kanan, masa_tiket_detik)
    VALUES (1, 'perlu_password', FALSE, 120)
  ON CONFLICT (id) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS dokumen_akses_tiket (
    token VARCHAR(64) PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    cap_jari VARCHAR(64) NOT NULL,
    -- pratinjau = stream ke viewer; unduh = berkas disimpan pengguna
    tujuan VARCHAR(20) NOT NULL DEFAULT 'pratinjau',
    dibuat_oleh BIGINT REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    dibuat_pada TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    kedaluwarsa_pada TIMESTAMP(3) NOT NULL
  )`,
  `ALTER TABLE dokumen_akses_tiket ADD COLUMN IF NOT EXISTS tujuan VARCHAR(20) NOT NULL DEFAULT 'pratinjau'`,
  'CREATE INDEX IF NOT EXISTS dokumen_akses_tiket_kedaluwarsa_idx ON dokumen_akses_tiket(kedaluwarsa_pada)',
];

/**
 * Pasang tabel pengaturan akses dokumen pada basis data target.
 *
 * @param db Klien Prisma yang sudah terhubung ke target.
 */
export function ensureDokumenAkses(db) {
  return db.$transaction(ddl.map((sql) => db.$executeRawUnsafe(sql)));
}

const dijalankanLangsung = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (dijalankanLangsung && process.argv.includes('--dry-run')) {
  console.log(ddl.join(';\n'));
} else if (dijalankanLangsung) {
  if (!process.env.DATABASE_URL) throw new Error('Tetapkan DATABASE_URL target secara eksplisit.');
  const db = new PrismaClient();
  try {
    await ensureDokumenAkses(db);
  } finally {
    await db.$disconnect();
  }
}
