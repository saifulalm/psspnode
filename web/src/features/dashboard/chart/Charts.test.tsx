import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProvinceBarChart } from './ProvinceBarChart';
import { StatusDonutChart } from './StatusDonutChart';
import { TrendLineChart } from './TrendLineChart';
import { buildYAxis, type ChartDatum } from './chartData';

/** Kontrak komponen chart SVG — tanpa library chart pihak ketiga. */
describe('Komponen chart dashboard', () => {
  const CONTOH: ChartDatum[] = [
    { label: 'Papua', value: 10, color: '#2FA4E7' },
    { label: 'Maluku', value: 5, color: '#1d9ce5' },
  ];

  it('ProvinceBarChart merender label dan nilai tiap bar', () => {
    render(<ProvinceBarChart data={CONTOH} />);

    expect(screen.getByText('Papua')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Maluku')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('ProvinceBarChart memanggil onSelect saat bar diklik', async () => {
    const onSelect = vi.fn();
    render(<ProvinceBarChart data={CONTOH} onSelect={onSelect} />);

    await userEvent.click(screen.getByText('Papua'));

    expect(onSelect).toHaveBeenCalledWith('Papua');
  });

  it('ProvinceBarChart bar dapat difokuskan & dipicu lewat keyboard (F22)', async () => {
    const onSelect = vi.fn();
    render(<ProvinceBarChart data={CONTOH} onSelect={onSelect} />);

    // Bar interaktif harus bisa difokuskan keyboard (tabIndex) dan punya
    // role/nama yang terbaca screen reader.
    const bar = screen.getByRole('button', { name: /Papua/ });

    expect(bar).toHaveAttribute('tabindex', '0');

    await userEvent.tab();
    await userEvent.keyboard('{Enter}');

    expect(onSelect).toHaveBeenCalledWith('Papua');
  });

  it('ProvinceBarChart memicu onSelect lewat tombol Space (F22)', async () => {
    const onSelect = vi.fn();
    render(<ProvinceBarChart data={CONTOH} onSelect={onSelect} />);

    screen.getByRole('button', { name: /Maluku/ }).focus();
    await userEvent.keyboard(' ');

    expect(onSelect).toHaveBeenCalledWith('Maluku');
  });

  it('ProvinceBarChart menampilkan state kosong bila data kosong (F10)', () => {
    render(<ProvinceBarChart data={[]} />);

    expect(screen.getByText('Tidak ada data untuk ditampilkan')).toBeInTheDocument();
  });

  it('StatusDonutChart merender legenda berlabel status', () => {
    render(
      <StatusDonutChart
        data={[
          { label: 'Aktif', value: 6, color: '#2FA4E7' },
          { label: 'Wisuda', value: 2, color: '#73A839' },
        ]}
      />,
    );

    expect(screen.getByText('Aktif')).toBeInTheDocument();
    expect(screen.getByText('Wisuda')).toBeInTheDocument();
  });

  it('TrendLineChart merender label bulan', () => {
    render(<TrendLineChart data={[{ label: 'Jan 24', value: 3, color: '#2FA4E7' }]} />);

    expect(screen.getByText('Jan 24')).toBeInTheDocument();
  });
  it('TrendLineChart menyebarkan sumbu-X menyebar pada 3 titik (F28)', () => {
    const { container } = render(
      <TrendLineChart
        data={[
          { label: 'Jan 24', value: 3, color: '#2FA4E7' },
          { label: 'Feb 24', value: 5, color: '#2FA4E7' },
          { label: 'Mar 24', value: 2, color: '#2FA4E7' },
        ]}
      />,
    );

    const cx = Array.from(container.querySelectorAll('circle')).map((c) =>
      Number(c.getAttribute('cx')),
    );

    expect(cx).toHaveLength(3);
    // Titik harus tersebar horizontal, bukan menumpuk di tengah.
    expect(cx[1]).toBeGreaterThan(cx[0] as number);
    expect(cx[2]).toBeGreaterThan(cx[1] as number);
  });

  it('TrendLineChart meletakkan titik tunggal di tengah plot (F28)', () => {
    const { container } = render(
      <TrendLineChart data={[{ label: 'Jan 24', value: 3, color: '#2FA4E7' }]} />,
    );

    const cx = Number(container.querySelector('circle')?.getAttribute('cx'));
    const svg = container.querySelector('svg');
    const viewBox = svg?.getAttribute('viewBox') ?? '';

    const lebar = Number(viewBox.split(' ')[2]);

    expect(lebar).toBe(960);
    // Titik tunggal berada di tengah area plot (mulai dari margin kiri 44).
    expect(Math.abs(cx - (44 + (960 - 44 - 16) / 2))).toBeLessThan(2);
  });

  it('TrendLineChart membuat garis grid sumbu-Y (F28)', () => {
    const { container } = render(
      <TrendLineChart
        data={[
          { label: 'Jan 24', value: 3, color: '#2FA4E7' },
          { label: 'Feb 24', value: 5, color: '#2FA4E7' },
        ]}
      />,
    );

    const grid = container.querySelectorAll('[data-testid="grid-line"]');

    // 4 interval + 1 garis dasar = 5 garis.
    expect(grid.length).toBeGreaterThanOrEqual(5);
  });

  it('TrendLineChart memakai viewBox selebar 960 (F28)', () => {
    const { container } = render(
      <TrendLineChart data={[{ label: 'Jan 24', value: 3, color: '#2FA4E7' }]} />,
    );

    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 960 260');
  });

  it('TrendLineChart menandai kondisi hanya satu titik (F28)', () => {
    const { container } = render(
      <TrendLineChart data={[{ label: 'Jan 24', value: 3, color: '#2FA4E7' }]} />,
    );

    expect(container.querySelector('[data-testid="tren-single-point"]')).not.toBeNull();
  });

  it('buildYAxis menghasilkan label 0..maks (F28)', () => {
    const hasil = buildYAxis(100);

    expect(hasil).toHaveLength(5);
    expect(hasil[0]?.nilai).toBe(0);
    expect(hasil[4]?.nilai).toBe(100);
  });

  it('buildYAxis aman untuk data kosong (F28)', () => {
    const hasil = buildYAxis(0);

    expect(hasil).toHaveLength(5);
    expect(hasil[0]?.nilai).toBe(0);
  });
  it('ProvinceBarChart memakai viewBox lebar agar tak membesar di kartu penuh (F33)', () => {
    // R15: kartu "Biaya vs Realisasi" selebar 1143px, tapi viewBox 320
    // → teks di-scale ~3.5× (label jadi raksasa) & nilai terpotong kanan.
    const { container } = render(<ProvinceBarChart data={CONTOH} />);

    const viewBox = container.querySelector('svg')?.getAttribute('viewBox') ?? '';
    const lebar = Number(viewBox.split(' ')[2]);

    // ViewBox harus cukup lebar supaya skala di kartu penuh tetap wajar.
    expect(lebar).toBeGreaterThanOrEqual(900);
  });

  it('ProvinceBarChart menyisakan ruang nilai di kanan (F33)', () => {
    const { container } = render(<ProvinceBarChart data={CONTOH} />);

    const texts = Array.from(container.querySelectorAll('text'));
    const nilai = texts.find((t) => t.textContent === '10');

    // Nilai berada di dalam viewBox (tak terpotong).
    expect(nilai).toBeDefined();

    const viewBox = container.querySelector('svg')?.getAttribute('viewBox') ?? '';
    const lebar = Number(viewBox.split(' ')[2]);
    const x = Number(nilai?.getAttribute('x'));

    expect(x).toBeLessThan(lebar);
  });
  it('ProvinceBarChart menyisakan ruang label nilai di kanan bar (F33)', () => {
    // Bar tak boleh memakai seluruh lebar plot — kalau iya, label nilai
    // tertimpa bar & terpotong tepi kartu.
    const { container } = render(<ProvinceBarChart data={CONTOH} />);

    const svg = container.querySelector('svg');
    const viewBox = svg?.getAttribute('viewBox') ?? '';
    const lebar = Number(viewBox.split(' ')[2]);

    const bar = container.querySelector('rect');
    const barX = Number(bar?.getAttribute('x'));
    const barW = Number(bar?.getAttribute('width'));

    const nilai = Array.from(container.querySelectorAll('text')).find(
      (t) => t.textContent === '10',
    );
    const nilaiX = Number(nilai?.getAttribute('x'));

    // Label nilai harus berada DI LUAR area bar, tapi masih di dalam viewBox.
    expect(nilaiX).toBeGreaterThan(barX + barW);
    expect(nilaiX).toBeLessThan(lebar);
  });
});
