#!/usr/bin/env node
/**
 * Memastikan tabel `report_configs` (Report Center R26) ada di PostgreSQL.
 *
 *   node scripts/ensure-report-config.mjs [--dry-run]
 *
 * Proyek ini tidak menyimpan folder `prisma/migrations`, jadi penyesuaian
 * skema dijalankan langsung ke PostgreSQL dan aman diulang (IF NOT EXISTS).
 *
 * Yang dilakukan:
 * 1. Membuat tabel `report_configs` bila belum ada.
 * 2. Membuat PARTIAL UNIQUE INDEX `(user_id, nama) WHERE deleted_at IS NULL`
 *    — Prisma tak bisa membuat partial index, jadi lewat SQL mentah.
 *    Konsekuensinya: nama report unik HANYA di antara report aktif;
 *    report soft-deleted tak memblokir pemakaian ulang nama yang sama.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const dryRun = process.argv.includes('--dry-run');

const BUAT_TABEL = `
CREATE TABLE IF NOT EXISTS "report_configs" (
  "id"            BIGSERIAL PRIMARY KEY,
  "user_id"       BIGINT      NOT NULL,
  "nama"          VARCHAR(255) NOT NULL,
  "dataset"       VARCHAR(64)  NOT NULL,
  "konfigurasi"   JSONB       NOT NULL,
  "dibuat_at"     TIMESTAMPTZ NOT NULL DEFAULT now(),
  "diperbarui_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "created_at"    TIMESTAMPTZ,
  "updated_at"    TIMESTAMPTZ,
  "deleted_at"    TIMESTAMPTZ
)
`;

const BUAT_INDEX = `
CREATE UNIQUE INDEX IF NOT EXISTS "report_configs_user_nama_aktif_uniq"
  ON "report_configs" ("user_id", "nama")
  WHERE "deleted_at" IS NULL
`;

const BUAT_INDEX_PENCARIAN = `
CREATE INDEX IF NOT EXISTS "report_configs_user_id_idx"
  ON "report_configs" ("user_id")
`;

const prisma = new PrismaClient();

try {
  if (dryRun) {
    console.log('  akan: CREATE TABLE IF NOT EXISTS report_configs');
    console.log('  akan: CREATE UNIQUE INDEX report_configs_user_nama_aktif_uniq');
    console.log('  akan: CREATE INDEX report_configs_user_id_idx');
    console.log('Selesai (dry-run, tidak ada perubahan).');
  } else {
    await prisma.$executeRawUnsafe(BUAT_TABEL);
    await prisma.$executeRawUnsafe(BUAT_INDEX);
    await prisma.$executeRawUnsafe(BUAT_INDEX_PENCARIAN);
    console.log('  + report_configs siap (tabel + 2 index)');
  }
} finally {
  await prisma.$disconnect();
}
