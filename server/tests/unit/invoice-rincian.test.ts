import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRincianInvoice, namaBerkasLink } from '../../src/services/invoice-rincian.service';

/**
 * Rincian biaya dibaca dari `data/invoice-rincian.json` (hasil pembacaan
 * teks invoice PDF). Kontrak penting: lookup memakai NAMA BERKAS, tahan
 * terhadap path legacy dan URL, dan tidak mengarang nilai untuk invoice
 * yang tidak ada di indeks.
 */
describe('services/invoice-rincian', () => {
  it('menormalkan path, backslash, URL, dan spasi ter-encode', () => {
    expect(namaBerkasLink('uploads/files/a b.pdf')).toBe('a b.pdf');
    expect(namaBerkasLink('uploads\\files\\a.pdf')).toBe('a.pdf');
    expect(namaBerkasLink('https://pssp.dev/uploads/files/a%20b.pdf?x=1')).toBe('a b.pdf');
    expect(namaBerkasLink(null)).toBeNull();
  });

  it('mengembalikan null untuk berkas yang tidak terindeks', () => {
    expect(getRincianInvoice(null)).toBeNull();
    expect(getRincianInvoice('uploads/files/berkas-tidak-ada.pdf')).toBeNull();
  });

  it('menemukan rincian untuk berkas yang ada di indeks', () => {
    const dataPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../../data/invoice-rincian.json',
    );
    const indeks = JSON.parse(readFileSync(dataPath, 'utf8')) as Record<
      string,
      { file: string; total: number | null }
    >;
    const kunci = Object.keys(indeks)[0];
    const entri = indeks[kunci];

    const hasil = getRincianInvoice(`uploads/files/${entri.file}`);
    expect(hasil).not.toBeNull();
    expect(hasil?.file).toBe(entri.file);
    expect(typeof hasil?.currency).toBe('string');
    expect(hasil?.total === null || typeof hasil?.total === 'number').toBe(true);
  });
});
