import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { TabelPivot } from './TabelPivot';
import type { HasilPivot } from './reportData';

/**
 * Uji tabel pivot R31.
 *
 * Fokus: kolom total memakai agregat server per baris (`metrik[0]`), bukan
 * jumlah sel kolom — supaya tabel, grafik, dan ekspor satu sumber angka.
 */

/** Hasil pivot dengan dimensi kolom + metrik utama. */
const HASIL: HasilPivot = {
  dataset: 'beasiswa',
  kolom: [
    {
      field: 'negara',
      label: 'Negara',
      labelEn: 'Country',
      nilai: ['Australia', 'Jerman'],
    },
  ],
  baris: [
    { nilai: ['Papua'], sel: [[3, 4]], metrik: [3.25] },
    { nilai: ['Maluku'], sel: [[null, 4]], metrik: [4] },
  ],
  metrik: [
    {
      field: 'ipk',
      label: 'IPK',
      labelEn: 'GPA',
      agregat: 'avg',
      satuan: 'angka',
    },
  ],
  total: 19,
  basis: 'baris',
  meta: {
    barisTersaring: 2,
    barisDatar: 2,
    terpotong: false,
    took: 3,
  },
};

describe('TabelPivot', () => {
  it('menampilkan kolom total berisi agregat server per baris', () => {
    render(
      <TabelPivot
        hasil={HASIL}
        format={(nilai) => String(nilai)}
        labelDimensi="Provinsi"
        labelMetrik="Jumlah Baris"
      />,
    );

    const kepala = screen.getAllByRole('columnheader').map((sel) => sel.textContent);
    expect(kepala).toEqual(['Provinsi', 'Australia', 'Jerman', 'Total']);

    const barisPapua = screen.getAllByRole('row')[1];
    expect(within(barisPapua).getAllByRole('cell').map((sel) => sel.textContent)).toEqual([
      '3',
      '4',
      '3.25',
    ]);
  });

  it('menampilkan tanda strip untuk sel tanpa data, bukan nol', () => {
    render(
      <TabelPivot
        hasil={HASIL}
        format={(nilai) => String(nilai)}
        labelDimensi="Provinsi"
        labelMetrik="Jumlah Baris"
      />,
    );

    const barisMaluku = screen.getAllByRole('row')[2];
    expect(within(barisMaluku).getAllByRole('cell').map((sel) => sel.textContent)).toEqual([
      '—',
      '4',
      '4',
    ]);
  });
});
