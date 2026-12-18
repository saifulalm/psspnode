import { describe, expect, it } from 'vitest';
import { batangDariPivot } from './ChartWaktu4D';
import type { HasilPivot } from '../reportData';

/**
 * Test reshaping matriks pivot → batang 4D (R28).
 *
 * Kontrak penting:
 * - hanya sel yang punya angka jadi batang;
 * - `null` = tak ada baris ⇒ tak jadi batang (BUKAN batang tinggi 0);
 * - urutan batang mengikuti baris pivot lalu kolom pivot.
 */

/** Bangun hasil pivot uji. */
function hasilUji(
  baris: { nilai: string[]; sel: (number | null)[][] }[],
  nilaiKolom: string[] = [],
): HasilPivot {
  return {
    dataset: 'pembayaran',
    kolom: [
      {
        field: 'tahun_akademik',
        label: 'Tahun Akademik',
        labelEn: 'Academic Year',
        tipe: 'tahun',
        nilai: nilaiKolom,
      },
    ],
    baris: baris.map((item) => ({ ...item, metrik: [item.sel[0][0] ?? 0] })),
    metrik: [
      {
        field: 'total_invoice',
        label: 'Total Invoice',
        labelEn: 'Total Invoice',
        agregat: 'sum',
        satuan: 'IDR',
      },
    ],
    total: baris.length,
    basis: 'baris',
    meta: { barisTersaring: baris.length, barisDatar: baris.length, terpotong: false, took: 1 },
  };
}

describe('Chart 4D waktu — reshaping pivot', () => {
  it('mengubah matriks baris × kolom jadi daftar batang', () => {
    const batang = batangDariPivot(
      hasilUji(
        [
          { nilai: ['Papua'], sel: [[10, 20]] },
          { nilai: ['Jawa'], sel: [[30, 40]] },
        ],
        ['2024', '2025'],
      ),
    );

    expect(batang).toHaveLength(4);
    expect(batang[0]).toMatchObject({
      entitas: 'Papua',
      periode: '2024',
      indeksBaris: 0,
      indeksKolom: 0,
      nilai: 10,
    });
    expect(batang[3]).toMatchObject({
      entitas: 'Jawa',
      periode: '2025',
      indeksKolom: 1,
      nilai: 40,
    });
  });

  it('sel null (tak ada baris) tak jadi batang', () => {
    const batang = batangDariPivot(
      hasilUji(
        [
          { nilai: ['Papua'], sel: [[10, null]] },
          { nilai: ['Jawa'], sel: [[null, 40]] },
        ],
        ['2024', '2025'],
      ),
    );

    // Hanya sel yang berisi angka.
    expect(batang).toHaveLength(2);
    expect(batang.map((item) => item.nilai)).toEqual([10, 40]);
  });

  it('nilai nol tetap jadi batang (0 bukan null)', () => {
    const batang = batangDariPivot(
      hasilUji([{ nilai: ['Papua'], sel: [[0]] }], ['2024']),
    );

    expect(batang).toHaveLength(1);
    expect(batang[0].nilai).toBe(0);
  });

  it('label entitas gabungan multi-dimensi pakai pemisah', () => {
    const batang = batangDariPivot(
      hasilUji([{ nilai: ['Papua', 'Jayapura'], sel: [[10]] }], ['2024']),
    );

    expect(batang[0].entitas).toBe('Papua · Jayapura');
  });

  it('tanpa kolom pivot menghasilkan batang kosong', () => {
    const batang = batangDariPivot(hasilUji([{ nilai: ['Papua'], sel: [[10]] }], []));
    // Kolom kosong ⇒ tak ada indeks kolom untuk dipetakan ⇒ tanpa batang.
    expect(batang).toHaveLength(0);
  });
});