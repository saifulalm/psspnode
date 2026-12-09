import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Folder root paket `server`, dicari dengan menelusuri folder induk sampai
 * menemukan `package.json` bernama `server`.
 *
 * Tidak memakai jumlah level tetap dari `import.meta.url` karena modul yang
 * sama bisa berjalan dari dua lokasi berbeda: `src/services/...` saat dev
 * (tsx/vitest) dan `dist/server.mjs` saat produksi (bundle esbuild). Keduanya
 * harus menghasilkan folder `uploads/` dan `data/` yang sama.
 */
export function cariServerRoot(mulai: string): string {
  let dir = mulai;
  for (let naik = 0; naik < 6; naik += 1) {
    const pkgPath = path.join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: string };
        if (pkg.name === 'server') {
          return dir;
        }
      } catch {
        // package.json tak terbaca — lanjut mencari di folder induk.
      }
    }
    const induk = path.dirname(dir);
    if (induk === dir) {
      break;
    }
    dir = induk;
  }
  return path.resolve(mulai, '..', '..');
}

/** Root paket server berdasarkan lokasi modul pemanggil. */
export const SERVER_ROOT = cariServerRoot(path.dirname(fileURLToPath(import.meta.url)));
