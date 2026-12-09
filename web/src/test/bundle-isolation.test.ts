import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/**
 * Kontrak pemisahan bundle three.js (F18).
 *
 * three.js harus TIDAK ikut bundle utama — kalau tidak, setiap halaman
 * (Siswa, Beasiswa, dst.) ikut memuat ~1,2 MB three.js padahal tak memakainya.
 * Pemisahan dilakukan lewat `manualChunks` di vite.config + dynamic import
 * (lazy) pada modul scene.
 *
 * Regresi bundling sulit dideteksi lewat test unit, jadi di sini diperiksa
 * **konfigurasi** yang menghasilkannya.
 */
describe('Pemisahan bundle three.js (F18)', () => {
  /** Direktori web workspace. */
  const webRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

  it('vite.config memisahkan three/r3f/drei ke chunk sendiri', () => {
    const config = readFileSync(join(webRoot, 'vite.config.ts'), 'utf8');

    // Vite 8 (Rolldown) hanya menerima `manualChunks` berbentuk fungsi.
    expect(config).toContain('manualChunks');
    expect(config).toContain("id.includes('node_modules/three')");
    expect(config).toContain("id.includes('@react-three')");
    expect(config).toContain("return 'three'");
  });

  it('modul scene three.js hanya dimuat lewat lazy() (dynamic import)', () => {
    const globeCanvas = readFileSync(
      join(webRoot, 'src', 'features', 'dashboard', 'globe', 'GlobeCanvas.tsx'),
      'utf8',
    );

    // Ada `lazy(() => import(...))`…
    expect(globeCanvas).toMatch(/lazy\(\s*\(\)\s*=>\s*import\(/);
    // …dan TIDAK ada import statis ke modul scene.
    expect(globeCanvas).not.toMatch(/^import .*from '\.\/IndonesiaGlobe'/m);
  });

  it('hanya modul scene yang mengimpor three/r3f/drei', () => {
    const files = [
      'src/features/dashboard/globe/GlobeCanvas.tsx',
      'src/features/dashboard/globe/IndonesiaGlobe.tsx',
      'src/features/dashboard/chart/chartData.ts',
      'src/features/dashboard/globe/geo.ts',
      'src/features/dashboard/globe/markers.ts',
    ];

    const pengimpor = files.filter((file) => {
      const isi = readFileSync(join(webRoot, file), 'utf8');

      return /from '(three|@react-three\/fiber|@react-three\/drei)'/.test(isi);
    });

    // Hanya `IndonesiaGlobe.tsx` (scene) boleh mengimpor three.
    expect(pengimpor).toEqual(['src/features/dashboard/globe/IndonesiaGlobe.tsx']);
  });

  it('modul pure dashboard bebas import react/three/DOM', () => {
    const pure = [
      'src/features/dashboard/chart/chartData.ts',
      'src/features/dashboard/globe/geo.ts',
      'src/features/dashboard/globe/markers.ts',
    ];

    for (const file of pure) {
      const isi = readFileSync(join(webRoot, file), 'utf8');

      expect(isi).not.toMatch(/from '(react|three|@react-three\/[^']+)'/);
      expect(isi).not.toMatch(/\b(document|window|navigator|localStorage)\b/);
    }
  });
});
