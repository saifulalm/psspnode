import { createServer } from 'vite';

/**
 * Menjalankan `prisma/seed.ts` lewat transform Vite, bukan esbuild CLI.
 * `tsx` gagal pada sebagian mesin Windows karena proses esbuild berhenti
 * ("The service was stopped"); Vite sudah tersedia di workspace ini.
 */
const server = await createServer({
  root: process.cwd(),
  configFile: false,
  server: { middlewareMode: true },
  appType: 'custom',
});

let exitCode = 0;
try {
  const mod = await server.ssrLoadModule('/prisma/seed.ts');
  if (typeof mod.seedDatabase !== 'function') {
    throw new Error('seedDatabase tidak diekspor dari prisma/seed.ts');
  }
  await mod.seedDatabase();
  console.log('Seed selesai.');
} catch (error) {
  console.error('Seed gagal:', error);
  exitCode = 1;
} finally {
  await server.close();
}

process.exit(exitCode);
