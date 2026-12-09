import { describe, expect, it } from 'vitest';
import {
  bangunGelembung,
  bangunGraticule,
  bangunPeta,
  kunciProvinsi,
  namaProvinsiBersih,
  parseGeoProvinsi,
  proyeksiTitik,
} from './sebaranPeta';

const PAPUA = {
  name: 'Papua',
  slug: 'indonesia-papua',
  rings: [
    [
      [
        [130, -9],
        [141, -9],
        [141, -2],
        [130, -2],
        [130, -9],
      ],
    ],
  ],
};

const MALUKU = {
  name: 'Maluku',
  slug: 'indonesia-maluku',
  rings: [
    [
      [
        [125, -8],
        [131, -8],
        [131, -5],
        [125, -5],
        [125, -8],
      ],
    ],
  ],
};

describe('nama provinsi', () => {
  it('membuang prefiks "Provinsi " dan spasi berlebih', () => {
    expect(namaProvinsiBersih('  Provinsi   Papua Tengah ')).toBe('Papua Tengah');
    expect(kunciProvinsi('Provinsi Papua Tengah')).toBe('PAPUA TENGAH');
    expect(kunciProvinsi('papua selatan')).toBe('PAPUA SELATAN');
  });

  it('tidak memotong nama yang memang bukan prefiks', () => {
    expect(namaProvinsiBersih('Papua')).toBe('Papua');
    expect(namaProvinsiBersih('Papua Barat Daya')).toBe('Papua Barat Daya');
  });
});

describe('bangunPeta', () => {
  it('memproyeksikan semua provinsi ke dalam kanvas', () => {
    const peta = bangunPeta([PAPUA, MALUKU]);

    expect(peta.provinsi).toHaveLength(2);
    expect(peta.viewBox.startsWith('0 0 1000 ')).toBe(true);
    expect(peta.tinggi).toBeGreaterThan(100);

    for (const provinsi of peta.provinsi) {
      expect(provinsi.d.startsWith('M')).toBe(true);
      expect(provinsi.d.endsWith('Z')).toBe(true);
      expect(provinsi.cx).toBeGreaterThanOrEqual(0);
      expect(provinsi.cx).toBeLessThanOrEqual(1000);
      expect(provinsi.cy).toBeGreaterThanOrEqual(0);
      expect(provinsi.cy).toBeLessThanOrEqual(peta.tinggi);
    }
  });

  it('memakai titik pusat tambahan untuk provinsi tanpa polygon', () => {
    const peta = bangunPeta([PAPUA], { 'PAPUA SELATAN': [139.4, -7.6] });
    const [x, y] = proyeksiTitik(peta, 139.4, -7.6);

    expect(Number.isFinite(x)).toBe(true);
    expect(Number.isFinite(y)).toBe(true);
    expect(y).toBeGreaterThan(0);
  });
});

describe('bangunGelembung', () => {
  it('memberi gelembung berskala akar pada provinsi berdata', () => {
    const peta = bangunPeta([PAPUA, MALUKU]);
    const gelembung = bangunGelembung(
      [
        { provinsi: 'Provinsi Papua', total: 40 },
        { provinsi: 'Maluku', total: 10 },
      ],
      peta,
    );

    expect(gelembung).toHaveLength(2);
    expect(gelembung[0].kunci).toBe('PAPUA');
    expect(gelembung[0].r).toBeGreaterThan(gelembung[1].r);
    expect(gelembung[0].berpolygon).toBe(true);
    expect(gelembung[0].nama).toBe('Papua');
  });

  it('tetap menampilkan provinsi pemekaran lewat titik manual', () => {
    const peta = bangunPeta([PAPUA, MALUKU]);
    const gelembung = bangunGelembung(
      [
        { provinsi: 'Provinsi Papua Selatan', total: 5 },
        { provinsi: 'Provinsi Entah', total: 3 },
      ],
      peta,
    );

    expect(gelembung.map((item) => item.kunci)).toEqual(['PAPUA SELATAN']);
    expect(gelembung[0].berpolygon).toBe(false);
  });

  it('mendorong gelembung yang bertumpuk agar tidak saling menutup', () => {
    const peta = bangunPeta([PAPUA, MALUKU]);
    const gelembung = bangunGelembung(
      [
        { provinsi: 'Provinsi Papua Tengah', total: 14 },
        { provinsi: 'Provinsi Papua Pegunungan', total: 12 },
      ],
      peta,
    );

    expect(gelembung).toHaveLength(2);
    const [a, b] = gelembung;
    const jarak = Math.hypot(b.cx - a.cx, b.cy - a.cy);
    expect(jarak).toBeGreaterThanOrEqual(a.r + b.r - 0.5);
  });
});

describe('parseGeoProvinsi', () => {
  it('melewati fitur tanpa nama atau geometri tak dikenal', () => {
    const hasil = parseGeoProvinsi({
      features: [
        { properties: { name: 'Papua' }, geometry: { type: 'Polygon', coordinates: PAPUA.rings } },
        { properties: {}, geometry: { type: 'Polygon', coordinates: [] } },
        { properties: { name: 'Rusak' }, geometry: { type: 'Point', coordinates: [1, 2] } },
      ],
    });

    expect(hasil).toHaveLength(1);
    expect(hasil[0].name).toBe('Papua');
  });

  it('mengembalikan array kosong untuk payload rusak', () => {
    expect(parseGeoProvinsi(null)).toEqual([]);
    expect(parseGeoProvinsi({ features: 'bukan array' })).toEqual([]);
  });
});

describe('kunciProvinsi', () => {
  it('menyamakan ejaan resmi dengan nama pendek pada asset peta', () => {
    expect(kunciProvinsi('Provinsi DKI Jakarta')).toBe(kunciProvinsi('Jakarta Raya'));
    expect(kunciProvinsi('Daerah Istimewa Yogyakarta')).toBe(kunciProvinsi('Yogyakarta'));
    expect(kunciProvinsi('Kepulauan Bangka Belitung')).toBe(kunciProvinsi('Bangka-Belitung'));
  });

  it('membuang prefiks dan merapikan spasi', () => {
    expect(namaProvinsiBersih('  Provinsi   Papua   Tengah ')).toBe('Papua Tengah');
    expect(kunciProvinsi('provinsi papua selatan')).toBe('PAPUA SELATAN');
  });
});

describe('bangunGraticule', () => {
  it('membuat garis lintang dan bujur di dalam kanvas peta', () => {
    const peta = bangunPeta([PAPUA, MALUKU]);
    const garis = bangunGraticule(peta);

    expect(garis.length).toBeGreaterThan(0);
    for (const satu of garis) {
      expect(satu.x1).toBeGreaterThanOrEqual(0);
      expect(satu.x2).toBeLessThanOrEqual(peta.lebar);
      expect(satu.y1).toBeGreaterThanOrEqual(0);
      expect(satu.y2).toBeLessThanOrEqual(peta.tinggi);
    }
  });

  it('menandai ekuator sebagai garis tegas', () => {
    const kalimantan = {
      name: 'Kalimantan',
      slug: 'indonesia-kalimantan',
      rings: [
        [
          [
            [109, -4],
            [119, -4],
            [119, 4],
            [109, 4],
            [109, -4],
          ],
        ],
      ],
    };
    const peta = bangunPeta([kalimantan]);
    const [, ekuatorY] = proyeksiTitik(peta, peta.proyeksi.minLon, 0);
    const ekuator = bangunGraticule(peta).filter((garis) => garis.tegas);

    expect(ekuator).toHaveLength(1);
    expect(ekuator[0].y1).toBeCloseTo(ekuatorY, 6);
  });

  it('menghasilkan garis kosong untuk jarak tidak valid', () => {
    const peta = bangunPeta([PAPUA, MALUKU]);
    expect(bangunGraticule(peta, 0)).toEqual([]);
    expect(bangunGraticule(peta, -5)).toEqual([]);
  });
});
