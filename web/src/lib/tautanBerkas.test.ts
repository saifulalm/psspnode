import { describe, it, expect } from 'vitest';
import { namaBerkas, tautanBerkas } from './tautanBerkas';

/**
 * Kontrak tautan berkas legacy.
 *
 * Server baru menyajikan berkas lewat `GET /api/uploads/<nama>` (nama
 * saja). Semua bentuk nilai lama — nama, path `uploads/files/...`, atau
 * URL domain lama — harus dinormalkan ke rute itu supaya tautan seperti
 * `uploads/files/FERPA_Alfa Risen - Auburn University 2024.pdf` bisa
 * dibuka.
 */
describe('lib/tautanBerkas', () => {
  it('mengambil nama berkas dari path dan URL', () => {
    expect(namaBerkas('invoice.pdf')).toBe('invoice.pdf');
    expect(namaBerkas('uploads/files/invoice 2025.pdf')).toBe('invoice 2025.pdf');
    expect(namaBerkas('uploads\\files\\bukti.pdf')).toBe('bukti.pdf');
    expect(namaBerkas('https://pssp.dev/uploads/files/A%20B.pdf?x=1')).toBe('A B.pdf');
    expect(namaBerkas(null)).toBeNull();
    expect(namaBerkas('   ')).toBeNull();
  });

  it('path legacy menjadi endpoint /api/uploads', () => {
    expect(tautanBerkas('uploads/files/Invoice Fall 2025.pdf')).toBe(
      '/api/uploads/Invoice%20Fall%202025.pdf',
    );
    expect(tautanBerkas('FERPA_Alfa Risen - Auburn University 2024.pdf')).toBe(
      '/api/uploads/FERPA_Alfa%20Risen%20-%20Auburn%20University%202024.pdf',
    );
  });

  it('URL domain lama ke folder uploads memakai salinan lokal', () => {
    expect(tautanBerkas('https://pssp.dev/uploads/files/transkrip%20andi.pdf')).toBe(
      '/api/uploads/transkrip%20andi.pdf',
    );
  });

  it('URL eksternal non-uploads dibiarkan', () => {
    expect(tautanBerkas('https://media.corban.edu/image.png')).toBe('https://media.corban.edu/image.png');
  });

  it('nilai kosong dan skema berbahaya tidak dirender', () => {
    expect(tautanBerkas(null)).toBeNull();
    expect(tautanBerkas('')).toBeNull();
    expect(tautanBerkas('javascript:alert(1)')).toBeNull();
  });
});
