import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

/**
 * DDL idempoten tabel forum.
 *
 * Ditulis manual (bukan lewat `prisma migrate`) karena basis data PSSP
 * dikelola dengan skrip DDL, bukan riwayat migrasi. Semua perintah aman
 * diulang: `IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, dan seed
 * `ON CONFLICT DO NOTHING`.
 *
 * Bentuk forum mengikuti forum umum (XenForo): kategori → topik → balasan,
 * dengan penghitung `views`, penanda `dipin` (disematkan) dan `dikunci`.
 */

/** Kategori awal — dibuat sekali, tidak pernah ditimpa. */
const kategoriAwal = [
  ['umum', 'Umum', 'Diskusi bebas seputar program beasiswa PSSP.', 1],
  ['beasiswa', 'Beasiswa', 'Pendaftaran, persyaratan, dan pengumuman beasiswa.', 2],
  ['akademik', 'Akademik', 'Perkuliahan, KRS, IPK, dan urusan kampus.', 3],
  ['kampus', 'Kehidupan Kampus', 'Asrama, organisasi, dan keseharian mahasiswa.', 4],
];

/** Nilai seed kategori sebagai literal SQL (nilai statis, bukan masukan pengguna). */
const seedKategori = kategoriAwal
  .map(([slug, nama, deskripsi, urutan]) => `('${slug}', '${nama}', '${deskripsi}', ${urutan})`)
  .join(',\n    ');

const ddl = [
  `CREATE TABLE IF NOT EXISTS forum_kategori (
    id BIGSERIAL PRIMARY KEY,
    slug VARCHAR(80) NOT NULL UNIQUE,
    nama VARCHAR(120) NOT NULL,
    deskripsi TEXT,
    urutan INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `INSERT INTO forum_kategori (slug, nama, deskripsi, urutan) VALUES
    ${seedKategori}
  ON CONFLICT (slug) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS forum_posting (
    id BIGSERIAL PRIMARY KEY,
    parent_id BIGINT REFERENCES forum_posting(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    judul VARCHAR(160), isi TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP(3)
  )`,
  `ALTER TABLE forum_posting ADD COLUMN IF NOT EXISTS kategori_id BIGINT
    REFERENCES forum_kategori(id) ON DELETE RESTRICT ON UPDATE CASCADE`,
  `ALTER TABLE forum_posting ADD COLUMN IF NOT EXISTS views INT NOT NULL DEFAULT 0`,
  `ALTER TABLE forum_posting ADD COLUMN IF NOT EXISTS dipin BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE forum_posting ADD COLUMN IF NOT EXISTS dikunci BOOLEAN NOT NULL DEFAULT FALSE`,
  // Topik lama (dibuat sebelum kategori ada) dipindahkan ke kategori "umum".
  `UPDATE forum_posting SET kategori_id = (SELECT id FROM forum_kategori WHERE slug = 'umum')
    WHERE kategori_id IS NULL`,
  `ALTER TABLE forum_posting ALTER COLUMN kategori_id SET NOT NULL`,
  'CREATE INDEX IF NOT EXISTS forum_posting_parent_id_deleted_at_id_idx ON forum_posting(parent_id, deleted_at, id)',
  'CREATE INDEX IF NOT EXISTS forum_posting_user_id_idx ON forum_posting(user_id)',
  'CREATE INDEX IF NOT EXISTS forum_posting_kategori_id_dipin_id_idx ON forum_posting(kategori_id, dipin, id)',
];

/**
 * Pasang skema forum pada basis data target.
 *
 * @param db Klien Prisma yang sudah terhubung ke target.
 */
export function ensureForum(db) {
  return db.$transaction(ddl.map((sql) => db.$executeRawUnsafe(sql)));
}

const dijalankanLangsung = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (dijalankanLangsung && process.argv.includes('--dry-run')) {
  console.log(ddl.join(';\n'));
} else if (dijalankanLangsung) {
  if (!process.env.DATABASE_URL) throw new Error('Tetapkan DATABASE_URL target secara eksplisit.');
  const db = new PrismaClient();
  try {
    await ensureForum(db);
  } finally {
    await db.$disconnect();
  }
}
