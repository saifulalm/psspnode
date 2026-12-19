import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipChart, StripRingkasan, LegendaSkala, warnaKategori } from './chartKit';
import { gayaTombolSegment, JENIS_CHART_UI, PlaceholderChart } from './chartUi';

/**
 * Tes kit chart Report Center (R30).
 *
 * Fokus: tooltip, strip ringkasan, legenda skala, dan helper UI.
 * Tidak ada agregasi pivot di client — helper hanya memformat nilai
 * yang sudah datang dari server.
 */

const format = (nilai: number) => String(nilai);

describe('TooltipChart', () => {
  it('menampilkan label, nilai, dan porsi terhadap total', () => {
    render(
      <TooltipChart
        active
        payload={[{ name: 'Papua', value: 905, color: '#1D4ED8' }]}
        label="Papua"
        format={format}
        labelSeri="Jumlah baris"
        total={2000}
        labelPorsi="dari total"
      />,
    );

    expect(screen.getByText('Papua')).toBeTruthy();
    expect(screen.getByText('905')).toBeTruthy();
    expect(screen.getByText('45.3% dari total')).toBeTruthy();
  });

  it('tak menampilkan apa pun saat tidak aktif', () => {
    const { container } = render(
      <TooltipChart
        active={false}
        payload={[{ name: 'Papua', value: 1 }]}
        format={format}
      />,
    );
    expect(container.textContent).toBe('');
  });

  it('tak menampilkan porsi bila total nol', () => {
    render(
      <TooltipChart
        active
        payload={[{ name: 'Papua', value: 5 }]}
        format={format}
        total={0}
      />,
    );
    expect(screen.queryByText(/%/)).toBeNull();
  });
});

describe('StripRingkasan', () => {
  it('menampilkan kategori teratas beserta porsinya', () => {
    render(
      <StripRingkasan
        data={[
          { label: 'Papua', nilai: 905 },
          { label: 'Jawa', nilai: 95 },
        ]}
        format={format}
        labelKategori="Kategori teratas"
        labelNilai="Jumlah baris"
        labelPorsi="Porsi terhadap total"
      />,
    );

    expect(screen.getByText('Papua')).toBeTruthy();
    expect(screen.getByText('905')).toBeTruthy();
    expect(screen.getByText('90.5%')).toBeTruthy();
  });

  it('tak merender apa pun untuk data kosong', () => {
    const { container } = render(
      <StripRingkasan
        data={[]}
        format={format}
        labelKategori="Kategori teratas"
        labelNilai="Jumlah baris"
        labelPorsi="Porsi terhadap total"
      />,
    );
    expect(container.textContent).toBe('');
  });
});

describe('LegendaSkala', () => {
  it('menampilkan rentang min–maks', () => {
    render(
      <LegendaSkala
        minimum={4}
        maximum={905}
        warna={() => '#1D4ED8'}
        label="Nilai"
        format={format}
      />,
    );

    expect(screen.getByText('Nilai')).toBeTruthy();
    expect(screen.getByText('4 → 905')).toBeTruthy();
  });
});

describe('warnaKategori', () => {
  it('mengulang palet bila indeks melebihi panjang palet', () => {
    expect(warnaKategori(0)).toBe(warnaKategori(12));
    expect(warnaKategori(0)).not.toBe(warnaKategori(1));
  });
});

describe('gayaTombolSegment', () => {
  it('menandai tombol aktif', () => {
    const aktif = gayaTombolSegment(true);
    const nonaktif = gayaTombolSegment(false);
    expect(aktif.background).not.toBe(nonaktif.background);
  });
});

describe('JENIS_CHART_UI', () => {
  it('mencakup sepuluh jenis chart tanpa duplikat', () => {
    const jenis = JENIS_CHART_UI.map((item) => item.jenis);
    expect(new Set(jenis).size).toBe(jenis.length);
    expect(jenis).toContain('bar3d');
    expect(jenis).toContain('peta');
  });
});

describe('PlaceholderChart', () => {
  it('menampilkan judul dan pesan', () => {
    render(<PlaceholderChart judul="Belum ada visualisasi" pesan="Tak ada data" />);
    expect(screen.getByText('Belum ada visualisasi')).toBeTruthy();
    expect(screen.getByText('Tak ada data')).toBeTruthy();
  });

  it('tak merender pesan saat mode memuat', () => {
    render(<PlaceholderChart judul="Menyusun" pesan="Tak ada data" memuat />);
    expect(screen.queryByText('Tak ada data')).toBeNull();
  });
});
