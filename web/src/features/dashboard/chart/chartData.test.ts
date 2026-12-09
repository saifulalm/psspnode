import { describe, it, expect } from 'vitest';
import {
  buildProvinceChart,
  buildDonutChart,
  buildTrendChart,
  buildCostChart,
  colorScale,
  formatRupiah,
  formatRupiahRingkas,
  formatIpk,
} from './chartData';

/**
 * Kontrak perhitungan chart — semua fungsi di sini PURE (tanpa DOM/React),
 * jadi bisa diuji tanpa WebGL.
 */
describe('chartData', () => {
  it('mengurutkan sebaran provinsi descending by nilai', () => {
    const hasil = buildProvinceChart([
      { provinsi: 'Maluku', total: 3 },
      { provinsi: 'Papua', total: 10 },
      { provinsi: 'Jawa Barat', total: 5 },
    ]);

    expect(hasil.map((d) => d.label)).toEqual(['Papua', 'Jawa Barat', 'Maluku']);
    expect(hasil.map((d) => d.value)).toEqual([10, 5, 3]);
  });

  it('menghasilkan array kosong bila data kosong (F10)', () => {
    expect(buildProvinceChart([])).toEqual([]);
    expect(buildDonutChart([])).toEqual([]);
    expect(buildTrendChart([])).toEqual([]);
  });

  it('skala warna tidak menghasilkan NaN saat nilai 0 atau max 0 (F11)', () => {
    expect(colorScale(0, 0)).toBe('#2FA4E7');
    expect(colorScale(5, 0)).toBe('#2FA4E7');
    expect(colorScale(0, 10)).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(colorScale(10, 10)).toMatch(/^#[0-9a-fA-F]{6}$/);
    // Tidak boleh NaN di teks warna.
    expect(colorScale(3, 10)).not.toContain('NaN');
  });

  it('format rupiah memakai pemisah ribuan titik', () => {
    expect(formatRupiah(135000000)).toBe('Rp 135.000.000');
    expect(formatRupiah(0)).toBe('Rp 0');
  });

  it('format rupiah ringkas memakai satuan jt/M/rb', () => {
    expect(formatRupiahRingkas(259000000)).toBe('Rp 259 jt');
    expect(formatRupiahRingkas(1500000000)).toBe('Rp 1,5 M');
    expect(formatRupiahRingkas(50000)).toBe('Rp 50 rb');
    // Di bawah 1.000 → format penuh.
    expect(formatRupiahRingkas(500)).toBe('Rp 500');
  });

  it('format IPK menampilkan dash bila null', () => {
    expect(formatIpk(null)).toBe('-');
    expect(formatIpk(3.42)).toBe('3.42');
  });

  it('tren bulanan mengubah label YYYY-MM menjadi bulan Bahasa Indonesia', () => {
    const hasil = buildTrendChart([
      { bulan: '2024-01', total: 2 },
      { bulan: '2024-05', total: 5 },
    ]);

    expect(hasil.map((d) => d.label)).toEqual(['Jan 24', 'Mei 24']);
    expect(hasil.map((d) => d.value)).toEqual([2, 5]);
  });

  it('chart biaya membandingkan biaya dan realisasi', () => {
    const hasil = buildCostChart(100000000, 80000000);

    expect(hasil).toHaveLength(2);
    expect(hasil[0].label).toBe('Biaya');
    expect(hasil[0].value).toBe(100000000);
    expect(hasil[1].label).toBe('Realisasi');
    expect(hasil[1].value).toBe(80000000);
  });

  it('donut mempertahankan warna berbeda per segmen', () => {
    const hasil = buildDonutChart([
      { status_siswa: 'Aktif', total: 6 },
      { status_siswa: 'Wisuda', total: 2 },
    ]);

    expect(hasil).toHaveLength(2);
    expect(hasil[0].color).not.toBe(hasil[1].color);
  });
});
