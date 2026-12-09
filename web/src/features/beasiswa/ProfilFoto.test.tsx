import { describe, it, expect } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { ProfilFoto, inisial, urlFotoProfil } from './ProfilFoto';

/**
 * Kontrak `ProfilFoto` (R15).
 *
 * Dua hal yang wajib benar:
 * 1. Kolom `siswa.profilephoto` bernilai NULL untuk semua peserta saat
 *    ini — jadi fallback avatar inisial bukan fitur pelengkap, tapi jalur
 *    utama. Gambar yang gagal dimuat juga harus jatuh ke inisial.
 * 2. Foto dibaca lewat `GET /api/uploads/<nama>` — endpoint itu butuh
 *    cookie sesi, jadi harus pakai `<img>` biasa (bukan fetch blob).
 */

describe('urlFotoProfil', () => {
  it('mengembalikan null untuk foto kosong (F27)', () => {
    expect(urlFotoProfil(null)).toBeNull();
    expect(urlFotoProfil('')).toBeNull();
    expect(urlFotoProfil(undefined)).toBeNull();
  });

  it('membentuk URL endpoint uploads (F27)', () => {
    expect(urlFotoProfil('andi.jpg')).toBe('/api/uploads/andi.jpg');
  });

  it('mengambil nama berkas terakhir dari path (F27)', () => {
    expect(urlFotoProfil('uploads/photos/budi.png')).toBe('/api/uploads/budi.png');
    expect(urlFotoProfil('C:\\uploads\\budi.png')).toBe('/api/uploads/budi.png');
  });

  it('meng-encode nama berkas yang mengandung spasi (F27)', () => {
    expect(urlFotoProfil('foto andi.jpg')).toBe('/api/uploads/foto%20andi.jpg');
  });
});

describe('inisial', () => {
  it('mengambil maksimal dua huruf awal (F27)', () => {
    expect(inisial('Andi Prasetyo')).toBe('AP');
    expect(inisial('Andi')).toBe('A');
    expect(inisial('Andi Prasetyo Junior')).toBe('AP');
  });

  it('mengembalikan tanda tanya bila nama kosong (F27)', () => {
    expect(inisial(null)).toBe('?');
    expect(inisial('')).toBe('?');
  });
});

describe('ProfilFoto', () => {
  it('menampilkan avatar inisial bila foto null (F27)', () => {
    const { container } = render(<ProfilFoto nama="Andi Prasetyo" foto={null} />);

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('AP');
  });

  it('menampilkan gambar bila foto tersedia (F27)', () => {
    const { container } = render(<ProfilFoto nama="Andi Prasetyo" foto="andi.jpg" />);

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/api/uploads/andi.jpg');
    expect(img?.getAttribute('alt')).toContain('Andi Prasetyo');
  });

  it('fallback ke inisial saat gambar gagal dimuat (F27)', () => {
    const { container } = render(<ProfilFoto nama="Andi Prasetyo" foto="rusak.jpg" />);

    expect(container.querySelector('img')).not.toBeNull();

    fireEvent.error(container.querySelector('img') as HTMLImageElement);

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('AP');
  });
  it('ukuran inisial proporsional terhadap ukuran kotak (F32)', () => {
    // Bug R15: `fontSize: ${ukuran / 6}rem` → "20rem" = 320px, inisial
    // terpotong keluar lingkaran. Remedianya harus dalam px.
    const { container } = render(<ProfilFoto nama="Andi Prasetyo" foto={null} ukuran={120} />);
    const kotak = container.querySelector('[data-testid="profil-foto"]');

    const fontSize = Number.parseFloat(getComputedStyle(kotak as Element).fontSize);

    // Untuk kotak 120px, inisial idealnya ~20px (sekitar 1/6 tinggi).
    expect(fontSize).toBeGreaterThan(10);
    expect(fontSize).toBeLessThan(40);
  });

  it('ukuran inisial ikut menyesuaikan ukuran kotak kecil (F32)', () => {
    const { container } = render(<ProfilFoto nama="Andi Prasetyo" foto={null} ukuran={48} />);
    const kotak = container.querySelector('[data-testid="profil-foto"]');

    const fontSize = Number.parseFloat(getComputedStyle(kotak as Element).fontSize);

    expect(fontSize).toBeGreaterThan(4);
    expect(fontSize).toBeLessThan(20);
  });
  it('memulihkan tampilan gambar bila foto berubah (F36)', () => {
    // Bug: state `gagal` tak di-reset saat prop `foto` berubah. Kalau
    // komponen yang sama dipakai ulang untuk peserta lain (mis. daftar
    // dirender ulang), gambar yang gagal dimuat sebelumnya membuat
    // peserta berikutnya juga tampil inisial — padahal fotonya ada.
    const { container, rerender } = render(
      <ProfilFoto nama="Andi Prasetyo" foto="rusak.jpg" />,
    );

    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();

    // Foto baru — harus tampil gambar lagi.
    rerender(<ProfilFoto nama="Budi Santoso" foto="budi.jpg" />);

    expect(container.querySelector('img')?.getAttribute('src')).toBe('/api/uploads/budi.jpg');
  });
});
