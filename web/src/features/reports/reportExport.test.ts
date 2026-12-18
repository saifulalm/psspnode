import { describe, it, expect } from 'vitest';
import { bangunIsiPdf } from './reportExport';
import type { HasilPivot } from './reportData';

/**
 * Uji ekspor Report Center (R26).
 *
 * Fokus pada dua jebakan nyata:
 * 1. Placeholder i18n (`{basis}`) tak boleh tampil mentah di PDF.
 * 2. Karakter di luar WinAnsiEncoding (mis. "Σ") tak boleh dipakai — PDF
 *    1.4 + Helvetica/WinAnsi akan merender-nya sebagai literal "?".
 */

/** Payload pivot contoh: 2 baris, tanpa dimensi kolom. */
const hasil: HasilPivot = {
  dataset: 'beasiswa',
  kolom: [],
  baris: [
    { nilai: ['Papua'], sel: [[899]], metrik: [899] },
    { nilai: ['Maluku'], sel: [[3]], metrik: [3] },
  ],
  metrik: [
    {
      field: '_baris',
      label: 'Jumlah Baris',
      labelEn: 'Row Count',
      agregat: 'count',
      satuan: 'baris',
    },
  ],
  total: 902,
  basis: 'baris',
  meta: { barisTersaring: 902, barisDatar: 1702, terpotong: false, took: 12 },
};

/** Fungsi terjemahan palsu — menyisipkan vars seperti `t()` sungguhan. */
const t = (kunci: string, vars?: Record<string, string | number>) => {
  const kamus: Record<string, string> = {
    'laporan.meta.dataset': 'Dataset',
    'laporan.meta.baris': 'Baris',
    'laporan.meta.total': 'Total',
    'laporan.meta.barisTersaring': 'Baris tersaring',
    'laporan.meta.barisDatar': 'Baris data',
    'laporan.pdf.ringkasan': 'Ringkasan',
    'laporan.pdf.catatanMetode': 'Catatan Metodologi',
    'laporan.pdf.rekomendasi': 'Rekomendasi',
    'laporan.pdf.tabelPivot': 'Tabel Pivot',
    'laporan.pdf.tabelRingkas': 'Tabel Ringkas',
    'laporan.pdf.subtotal': 'Subtotal',
    'laporan.pdf.catatanBasis': 'Basis perhitungan: {basis}.',
    'laporan.pdf.basis.baris': 'baris tabel',
    'laporan.pdf.basis.peserta': 'peserta unik',
  };
  const teks = kamus[kunci] ?? kunci;
  if (!vars) return teks;
  return teks.replace(/\{(\w+)\}/g, (utuh, nama) =>
    nama in vars ? String(vars[nama]) : utuh,
  );
};

describe('Ekspor Report Center', () => {
  const isi = bangunIsiPdf({
    judul: 'Rekap Provinsi',
    subjudul: 'Profil Beasiswa · Provinsi',
    hasil,
    labelDimensi: 'Provinsi',
    labelMetrik: 'Jumlah Baris · jumlah',
    bahasa: 'id',
    t,
  });

  it('tidak ada placeholder i18n yang tak tersubstitusi', () => {
    const semua = [
      ...isi.meta,
      ...isi.catatan,
      ...isi.ringkasan.map((item) => item.label),
    ];
    for (const teks of semua) {
      expect(teks).not.toMatch(/\{[a-z]+\}/i);
    }
  });

  it('catatan metodologi memakai satuan basis terjemahan', () => {
    expect(isi.catatan.join(' ')).toContain('baris tabel');
  });

  it('tidak memakai karakter di luar WinAnsiEncoding (Σ, —)', () => {
    const seluruh = JSON.stringify(isi);
    // "—" (em dash) & "·" ada di WinAnsi; "Σ" tidak ada.
    expect(seluruh).not.toContain('Σ');
  });

  it('baris subtotal memakai label "Subtotal", bukan "Σ"', () => {
    const kepala = isi.bagian[0]?.tabel?.kolom.map((k) => k.judul) ?? [];
    expect(kepala.some((judul) => judul.includes('Subtotal'))).toBe(true);
  });

  it('angka tabel sama dengan payload pivot', () => {
    const baris = isi.bagian[1]?.tabel?.baris ?? [];
    expect(baris[0]).toEqual(['Papua', '899']);
    expect(baris[1]).toEqual(['Maluku', '3']);
  });
});
