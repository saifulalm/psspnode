import { describe, it, expect } from 'vitest';
import { perbaikiOrientasiRing, perbaikiFitur } from './geoPerbaikan';

/**
 * Kontrak perbaikan orientasi ring GeoJSON (R25).
 *
 * REGRESI YANG DIKUNCI
 * --------------------
 * Asset `indonesia-provinsi.json` punya 32 fitur dengan ring luar berorientasi
 * positif, tapi 6 fitur (Papua &friends) berorientasi negatif. `d3-geo`
 * membaca ring berlawanan arah sebagai "lubang" — sehingga ke-6 fitur itu
 * digambar sebagai komplemen bola bumi, bukan provinsi.
 *
 * Gejala di browser: peta menampilkan hanya Papua; Sumatra/Jawa terpotong
 * keluar viewport; bubble kab/kota menumpuk di tengah peta yang salah.
 */

/**
 * Luas bertanda satu ring — dipakai test untuk memeriksa arah.
 */
function luas(ring: number[][]): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    a += (x2 - x1) * (y2 + y1);
  }
  return a;
}

describe('perbaikiOrientasiRing', () => {
  it('membalik ring luar clockwise menjadi counterclockwise', () => {
    // Ring bujur sangkar, arah clockwise (luas bertanda negatif menurut
    // fungsi `luas` di atas).
    const clockwise = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ];
    const hasil = perbaikiOrientasiRing({ type: 'Polygon', coordinates: [clockwise] });
    const ring = hasil.coordinates[0] as number[][];

    // Luas bertanda harus jadi positif.
    expect(luas(ring)).toBeGreaterThan(0);
  });

  it('membalik ring dalam (lubang) agar tetap berlawanan arah dengan ring luar', () => {
    const luar = [
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0],
      [0, 0],
    ];
    // Lubang dengan arah yang sama seperti ring luar — salah, harus dibalik.
    const lubang = [
      [2, 2],
      [2, 4],
      [4, 4],
      [4, 2],
      [2, 2],
    ];
    const hasil = perbaikiOrientasiRing({
      type: 'Polygon',
      coordinates: [luar, lubang],
    });

    // Ring luar positif, lubang negatif — inilah yang dibaca d3-geo
    // sebagai "lubang".
    expect(luas(hasil.coordinates[0] as number[][])).toBeGreaterThan(0);
    expect(luas(hasil.coordinates[1] as number[][])).toBeLessThan(0);
  });

  it('mempertahankan MultiPolygon dan membalik tiap poligon', () => {
    const poligon = [
      [
        [0, 0],
        [0, 4],
        [4, 4],
        [4, 0],
        [0, 0],
      ],
    ];
    const hasil = perbaikiOrientasiRing({
      type: 'MultiPolygon',
      coordinates: [poligon, poligon],
    });

    expect(hasil.type).toBe('MultiPolygon');
    expect(hasil.coordinates.length).toBe(2);
    for (const poly of hasil.coordinates) {
      expect(luas(poly[0] as number[][])).toBeGreaterThan(0);
    }
  });

  it('tidak mengubah ring yang sudah benar', () => {
    const benar = [
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0],
      [0, 0],
    ];
    const hasil = perbaikiOrientasiRing({ type: 'Polygon', coordinates: [benar] });
    expect(hasil.coordinates[0]).toEqual(benar);
  });
});

describe('perbaikiFitur', () => {
  it('mempertahankan properti lain fitur', () => {
    const fitur = {
      type: 'Feature' as const,
      properties: { name: 'Papua' },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [0, 0],
            [0, 4],
            [4, 4],
            [4, 0],
            [0, 0],
          ],
        ],
      },
    };
    const hasil = perbaikiFitur(fitur);
    expect(hasil.properties).toEqual({ name: 'Papua' });
    expect(hasil.type).toBe('Feature');
  });
});
