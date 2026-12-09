import 'dotenv/config';
import { buildApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';

/**
 * Bootstrap server.
 * Aplikasi ini memakai session cookie httpOnly (paritas legacy) di belakang REST API.
 */
async function main(): Promise<void> {
  const app = buildApp();

  // Pastikan koneksi database siap sebelum menerima request.
  await prisma.$connect();

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, `Server PSSP siap di http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Mematikan server...');
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error({ err }, 'Gagal menjalankan server');
  process.exit(1);
});
