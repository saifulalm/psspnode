import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatCards, type StatCardsData } from './StatCards';

const DATA: StatCardsData = {
  totalSiswa: 120,
  totalBeasiswa: 45,
  totalUniversitas: 8,
  rerataIpk: null,
  totalBiaya: 0,
  totalRealisasi: 0,
};

/**
 * Kontrak kartu KPI modern R11:
 * - empat kartu tampil penuh (grid auto-fit, bukan breakpoint),
 * - rata-rata IPK null tampil "-",
 * - gaya kartu modern (border #E5E8EC).
 */
describe('StatCards modern R11', () => {
  it('menampilkan empat kartu KPI', () => {
    render(<StatCards data={DATA} />);
    expect(screen.getByText('Total Siswa')).toBeInTheDocument();
    expect(screen.getByText('Total Beasiswa')).toBeInTheDocument();
    expect(screen.getByText('Total Universitas')).toBeInTheDocument();
    expect(screen.getByText('Rata-rata IPK')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('rata-rata IPK null tampil dash', () => {
    render(<StatCards data={DATA} />);
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('menyertakan caption basis data pada tiap kartu', () => {
    render(<StatCards data={DATA} />);
    // Caption menegaskan asal angka — "Total Siswa" dari tabel `siswa`,
    // sedangkan kartu lain dari tabel `beasiswa`.
    expect(screen.getByText('Data siswa terdaftar')).toBeInTheDocument();
    expect(screen.getByText('Peserta penerima beasiswa')).toBeInTheDocument();
    expect(screen.getByText('Perguruan tinggi terdaftar')).toBeInTheDocument();
    expect(screen.getByText('Dari data penerima beasiswa')).toBeInTheDocument();
  });

  it('grid memakai auto-fit minmax(220px) — kartu ke-4 tak terpotong', () => {
    render(<StatCards data={DATA} />);
    const grid = screen.getByTestId('kpi-grid');
    expect(grid.getAttribute('style')).toContain('repeat(auto-fit');
    expect(grid.getAttribute('style')).toContain('minmax(220px');
  });
});
