import { describe, it, expect } from 'vitest';
import {
  normalizeProvinceName,
  matchProvince,
  lonLatToVector3,
  computeProvinceCenters,
  toRings,
  type GeoGeometry,
} from './geo';

/** Kontrak normalisasi nama provinsi & proyeksi koordinat. */
describe('geo', () => {
  it('normalisasi nama provinsi: uppercase + spasi berlebih', () => {
    expect(normalizeProvinceName('Jawa Barat')).toBe('JAWA BARAT');
    expect(normalizeProvinceName('  jawa   barat ')).toBe('JAWA BARAT');
    expect(normalizeProvinceName('DKI Jakarta')).toBe('DKI JAKARTA');
  });

  it('matchProvince mencocokkan nama DB dengan nama geojson (F12)', () => {
    const namaGeo = ['Jawa Barat', 'Papua', 'Maluku'];

    expect(matchProvince('Jawa Barat', namaGeo)).toBe('Jawa Barat');
    expect(matchProvince('jawa barat', namaGeo)).toBe('Jawa Barat');
  });

  it('matchProvince mengembalikan null bila tak ada pasangan (F12, F13)', () => {
    expect(matchProvince('Provinsi Fiktif', ['Jawa Barat'])).toBeNull();
  });

  it('proyeksi lon/lat ke vektor 3D berada di permukaan bola', () => {
    const [x, y, z] = lonLatToVector3(120, -5, 1);

    const panjang = Math.sqrt(x * x + y * y + z * z);
    expect(panjang).toBeCloseTo(1, 6);
  });

  it('proyeksi titik ekuator menghasilkan y = 0', () => {
    const [, y] = lonLatToVector3(100, 0, 1);

    expect(y).toBeCloseTo(0, 6);
  });

  it('computeProvinceCenters menghitung titik tengah tiap provinsi', () => {
    const centers = computeProvinceCenters([
      {
        name: 'Jawa Barat',
        slug: 'indonesia-jawa-barat',
        rings: [[[[107, -7], [109, -7], [109, -6], [107, -6]]]],
      },
    ]);

    expect(centers['JAWA BARAT']).toBeDefined();
    expect(centers['JAWA BARAT'][0]).toBeCloseTo(108, 6);
    expect(centers['JAWA BARAT'][1]).toBeCloseTo(-6.5, 6);
  });

  it('computeProvinceCenters mengabaikan provinsi tanpa titik', () => {
    const centers = computeProvinceCenters([
      { name: 'Kosong', slug: 'kosong', rings: [] },
    ]);

    expect(centers).toEqual({});
  });

  it('toRings menormalkan MultiPolygon ke daftar ring', () => {
    const rings = toRings({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [140, -4],
            [141, -4],
            [141, -3],
          ],
        ],
      ],
    });

    expect(rings).toHaveLength(1);
    expect(rings?.[0]).toHaveLength(1);
    expect(rings?.[0]?.[0]).toHaveLength(3);
  });

  it('toRings menormalkan Polygon ke daftar ring', () => {
    const rings = toRings({
      type: 'Polygon',
      coordinates: [
        [
          [107, -7],
          [109, -7],
        ],
      ],
    });

    expect(rings).toHaveLength(1);
    expect(rings?.[0]).toHaveLength(1);
  });

  it('toRings menolak geometri tak dikenal (bukan cast) (F21)', () => {
    // Geometri tak dikenal harus DITOLAK di sumbernya, bukan dipaksa lewat
    // cast — kalau tidak, payload rusak jadi error geometri jauh dari akarnya.
    //
    // `as GeoGeometry` dipakai HANYA di test ini: tujuannya membuktikan
    // type guard bekerja saat runtime untuk tipe yang tak dimodelkan
    // (mis. GeoJSON valid tapi di luar cakupan modul ini).
    const tipeLain = { type: 'Point', coordinates: [] } as unknown as GeoGeometry;

    expect(toRings(undefined)).toBeNull();
    expect(toRings(tipeLain)).toBeNull();
    expect(toRings({ type: 'MultiPolygon', coordinates: [] })).toBeNull();
    expect(toRings({ type: 'Polygon', coordinates: [] })).toBeNull();
  });
});
