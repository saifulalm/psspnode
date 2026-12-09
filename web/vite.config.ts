import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Konfigurasi Vite + Vitest untuk workspace web.
 *
 * Port dan alamat API bisa diubah lewat environment (atau `.env.local` di
 * folder ini), sehingga folder web bisa dipisah dari server tanpa mengedit
 * konfigurasi:
 *   VITE_API_TARGET   alamat API (default http://localhost:4010)
 *   VITE_DEV_PORT     port dev server (default 5273)
 *   VITE_PREVIEW_PORT port `vite preview` (default 5050)
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_TARGET || process.env.VITE_API_TARGET || 'http://localhost:4010';
  const devPort = Number(env.VITE_DEV_PORT || process.env.VITE_DEV_PORT || 5273);
  const previewPort = Number(env.VITE_PREVIEW_PORT || process.env.VITE_PREVIEW_PORT || 5050);

  return {
    plugins: [react()],
    server: {
      port: devPort,
      strictPort: true,
      proxy: {
        '/api': apiTarget,
      },
    },
    preview: {
      host: '0.0.0.0',
      port: previewPort,
      strictPort: true,
      proxy: {
        '/api': apiTarget,
      },
    },
    build: {
      outDir: 'dist',
      rollupOptions: {
        output: {
          // Rolldown (Vite 8) hanya menerima bentuk fungsi.
          manualChunks(id: string) {
            if (id.includes('node_modules/three') || id.includes('@react-three')) {
              return 'three';
            }
            return undefined;
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      // Worker thread, bukan `forks`: pool `forks` memakai `child_process.fork`
      // yang diblokir pada beberapa mesin Windows (EPERM).
      pool: 'threads',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
      setupFiles: ['./src/test/setup.ts'],
      // Batas waktu default Vitest (5 detik) terlalu ketat untuk suite ini:
      // jumlah file test bertambah sehingga banyak worker berjalan paralel,
      // dan render three.js/R3F di jsdom ikut melambat.
      testTimeout: 20000,
      hookTimeout: 20000,
    },
  };
});
