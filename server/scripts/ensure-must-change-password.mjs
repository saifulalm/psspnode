#!/usr/bin/env node
/**
 * Menambah kolom `users.must_change_password`.
 *
 *   node scripts/ensure-must-change-password.mjs [--dry-run]
 *
 * Proyek ini tidak menyimpan folder prisma/migrations, jadi penyesuaian skema
 * dijalankan langsung ke PostgreSQL dan aman diulang (ADD COLUMN IF NOT EXISTS).
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const dryRun = process.argv.includes('--dry-run');

const prisma = new PrismaClient();
try {
  if (dryRun) {
    console.log('  akan: users.must_change_password boolean NOT NULL DEFAULT false');
  } else {
    const [row] = await prisma.$queryRawUnsafe(
      `SELECT 1 AS ada FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'must_change_password'`,
    );
    if (!row) {
      await prisma.$executeRawUnsafe(
        'ALTER TABLE "users" ADD COLUMN "must_change_password" boolean NOT NULL DEFAULT false',
      );
      console.log('  + users.must_change_password boolean NOT NULL DEFAULT false');
    } else {
      console.log('  = users.must_change_password sudah ada');
    }
  }
} finally {
  await prisma.$disconnect();
}
