import { describe, it, expect } from 'vitest';
import { buildMarkers } from './markers';

/** Kontrak pembentukan marker 3D per provinsi. */
describe('markers', () => {
  // Tipe tuple `[number, number]` dipakai karena parameter `centers`
  //nilainya adalah pasangan (lon, lat) — bukan array bebas.
  const CENTERS: Record<string, [number, number]> = {
    'JAWA BARAT': [107, -7],
    PAPUA: [140, -4],
  };

  it('hanya membuat marker untuk provinsi yang punya pasangan (F13)', () => {
    const hasil = buildMarkers(
      [
        { provinsi: 'Jawa Barat', total: 10 },
        { provinsi: 'Provinsi Fiktif', total: 5 },
      ],
      CENTERS,
      1,
    );

    expect(hasil).toHaveLength(1);
    expect(hasil[0].nama).toBe('Jawa Barat');
  });

  it('tinggi marker mengikuti rasio nilai terhadap maksimum (F11)', () => {
    const hasil = buildMarkers(
      [
        { provinsi: 'Jawa Barat', total: 10 },
        { provinsi: 'Papua', total: 5 },
      ],
      CENTERS,
      1,
    );

    const jawaBarat = hasil.find((m) => m.nama === 'Jawa Barat');
    const papua = hasil.find((m) => m.nama === 'Papua');

    expect(jawaBarat?.tinggi).toBeCloseTo(0.08, 6);
    expect(papua?.tinggi).toBeCloseTo(0.05, 6);
  });

  it('nilai 0 menghasilkan marker valid tanpa NaN (F11)', () => {
    const hasil = buildMarkers([{ provinsi: 'Papua', total: 0 }], CENTERS, 1);

    expect(hasil).toHaveLength(1);
    expect(Number.isFinite(hasil[0].tinggi)).toBe(true);
    expect(hasil[0].warna).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('data kosong menghasilkan array marker kosong', () => {
    expect(buildMarkers([], CENTERS, 1)).toEqual([]);
  });
});
