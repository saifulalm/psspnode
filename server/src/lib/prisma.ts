import { PrismaClient } from '@prisma/client';

/**
 * Singleton PrismaClient.
 *
 *_tsx watch_ membuat modul dimuat ulang berkali-kali; tanpa singleton setiap
 * reload membuka koneksi baru ke PostgreSQL sampai pool habis.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
