#!/usr/bin/env node
/**
 * Menambah kolom yang dibutuhkan impor dataset PSSP.
 *
 *   node scripts/ensure-columns.mjs [--dry-run]
 *
 * Proyek ini tidak menyimpan folder prisma/migrations, jadi penyesuaian skema
 * dijalankan langsung ke PostgreSQL dan aman diulang (ADD COLUMN IF NOT EXISTS).
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const dryRun = process.argv.includes('--dry-run');

const COLUMNS = [
  ['beasiswa', 'degree_en', 'text'],
  ['beasiswa', 'jurusan_indo', 'text'],
  ['beasiswa', 'program_beasiswa', 'text'],
  ['beasiswa', 'catatan_status_siswa', 'text'],
  ['beasiswa', 'tanggal_lulus', 'timestamp(3)'],
  ['beasiswa', 'hasil_evaluasi', 'text'],
  ['beasiswa', 'invoice_terakhir', 'text'],
  ['beasiswa', 'invoice_terbaru', 'text'],
  ['beasiswa', 'total_sks_ditempuh', 'integer'],
  ['beasiswa', 'total_sks_lulus', 'integer'],
  ['beasiswa', 'status_akademik', 'text'],
  ['beasiswa', 'final_transcript', 'text'],
  ['beasiswa', 'ijazah_diploma', 'text'],
  ['beasiswa', 'panduan_kurikulum', 'text'],
  ['dokumen', 'jenjang', 'text'],
  ['dokumen_upload', 'jenjang', 'text'],
  ['pembayaran', 'jenjang', 'text'],
  ['universitas', 'alamat_universitas', 'text'],
];

const prisma = new PrismaClient();
let added = 0;
try {
  for (const [table, column, type] of COLUMNS) {
    if (dryRun) {
      console.log(`  akan: ${table}.${column} ${type}`);
      continue;
    }
    const [row] = await prisma.$queryRawUnsafe(
      `SELECT 1 AS ada FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
      table, column,
    );
    if (row) continue;
    await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${type}`);
    console.log(`  + ${table}.${column} ${type}`);
    added += 1;
  }

  if (!dryRun) {
    const [siswa] = await prisma.$queryRawUnsafe(
      `SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'siswa' AND column_name = 'email'`,
    );
    if (siswa?.is_nullable === 'NO') {
      await prisma.$executeRawUnsafe('ALTER TABLE "siswa" ALTER COLUMN "email" DROP NOT NULL');
      console.log('  ~ siswa.email kini boleh kosong (unique tetap berlaku)');
    }
  }

  console.log(dryRun ? 'Selesai (dry-run, tidak ada perubahan).' : `Selesai, ${added} kolom ditambahkan.`);
} finally {
  await prisma.$disconnect();
}
