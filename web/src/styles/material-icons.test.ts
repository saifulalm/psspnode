import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Kontrak font ikon:
 * - stylesheet mendaftarkan `@font-face` untuk "Material Icons",
 * - file font ada di `public/fonts/` sehingga Vite menyalinnya ke dist.
 */
describe('material icons', () => {
  it('stylesheet mendaftarkan font-face Material Icons', () => {
    const css = readFileSync(resolve(__dirname, 'material-icons.css'), 'utf8');
    expect(css).toContain('@font-face');
    expect(css).toContain("font-family: 'Material Icons'");
    expect(css).toContain('.material-icons');
  });

  it('file font woff2 tersedia di public/fonts', () => {
    const p = resolve(__dirname, '../../public/fonts/MaterialIcons-Regular.woff2');
    expect(readFileSync(p).length).toBeGreaterThan(1000);
  });
});
