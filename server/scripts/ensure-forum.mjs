import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

// Dry-run tidak membuka koneksi; eksekusi memerlukan URL yang dipilih operator.
const ddl = [
  `CREATE TABLE IF NOT EXISTS forum_posting (
    id BIGSERIAL PRIMARY KEY,
    parent_id BIGINT REFERENCES forum_posting(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    judul VARCHAR(160), isi TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP(3)
  )`,
  'CREATE INDEX IF NOT EXISTS forum_posting_parent_id_deleted_at_id_idx ON forum_posting(parent_id, deleted_at, id)',
  'CREATE INDEX IF NOT EXISTS forum_posting_user_id_idx ON forum_posting(user_id)',
];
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
