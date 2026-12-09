/**
 * Utilitas geografi untuk globe 3D — modul PURE (tanpa React/three/DOM).
 *
 * Asset GeoJSON dimuat lewat URL statis (`/geo/indonesia-provinsi.json`),
 * bukan di-bundle, supaya bundle JS tetap ramping.
 */

/** Lokasi asset GeoJSON provinsi Indonesia (static asset di `web/public/geo/`). */
export const PROVINSI_GEOJSON_URL = '/geo/indonesia-provinsi.json';

/** Satu provinsi dari GeoJSON — `rings` = polygon → ring → [lon, lat]. */
export interface GeoProvince {
  /** Nama provinsi (huruf kapital, spasi tunggal). */
  name: string;
  /** Slug URL, mis. `indonesia-jawa-barat`. */
  slug: string;
  /** Ring geometri: array polygon, tiap polygon = array ring. */
  rings: number[][][][];
}

/**
 * Bentuk geometri GeoJSON yang dipakai modul ini.
 *
 * `Polygon` → array ring → [lon, lat]
 * `MultiPolygon` → array polygon → array ring → [lon, lat]
 */
export type GeoGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

/** Bentuk feature GeoJSON yang dipakai modul ini. */
export interface GeoFeature {
  /** Metadata feature. */
  properties?: { name?: string; slug?: string };
  /** Geometri feature. */
  geometry?: GeoGeometry;
}

/**
 * Ubah geometri GeoJSON menjadi daftar ring seragam (`polygon → ring → [lon,lat]`).
 *
 * Fungsi ini sekaligus jadi **type guard**: geometri dengan bentuk tak
 * dikenal ditolak (dikembalikan `null`), bukan dipaksa lewat cast. Dengan
 * begitu payload rusak ketahuan di sumbernya, bukan muncul sebagai error
 * geometri jauh dari akarnya.
 *
 * @param geometri Geometri dari GeoJSON.
 * @returns Daftar ring, atau `null` bila bentuknya tak dikenali.
 */
export function toRings(geometri: GeoGeometry | undefined): number[][][][] | null {
  if (!geometri || !Array.isArray(geometri.coordinates)) return null;

  if (geometri.type === 'MultiPolygon') {
    // MultiPolygon: polygon[] → ring[] → [lon, lat]
    const polygons = geometri.coordinates;
    if (!Array.isArray(polygons) || polygons.length === 0) return null;

    return polygons.map((polygon) => (Array.isArray(polygon) ? polygon : []));
  }

  if (geometri.type === 'Polygon') {
    // Polygon: ring[] → [lon, lat]
    const rings = geometri.coordinates;
    if (!Array.isArray(rings) || rings.length === 0) return null;

    return [rings.map((ring) => (Array.isArray(ring) ? ring : []))];
  }

  // Tipe geometri lain (mis. 'Point', 'LineString') tak punya bentuk ring.
  return null;
}

/**
 * Normalisasi nama provinsi agar perbandingan konsisten.
 *
 * Mengubah ke huruf kapital, memangkas spasi berlebih, dan membuang spasi/
 * tanda hubung di ujung. `"  jawa   barat "` → `"JAWA BARAT"`.
 *
 * @param nama Nama mentah dari database atau geojson.
 */
export function normalizeProvinceName(nama: string): string {
  return nama
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\s-]+$/, '')
    .toUpperCase();
}

/**
 * Cari pasangan nama DB dengan nama geojson.
 *
 * Pencocokan bersifat case-insensitive dan mengabaikan spasi berlebih, agar
 * `"Papua"` di database cocok dengan `"Papua"` di geojson meski beda format.
 *
 * @param namaDb Nama provinsi dari database.
 * @param namaGeo Daftar nama provinsi dari geojson.
 * @returns Nama geojson yang cocok, atau `null`.
 */
export function matchProvince(namaDb: string, namaGeo: string[]): string | null {
  const target = normalizeProvinceName(namaDb);

  for (const nama of namaGeo) {
    if (normalizeProvinceName(nama) === target) return nama;
  }

  return null;
}

/**
 * Proyeksi koordinat lon/lat ke posisi kartesian pada permukaan bola.
 *
 * @param lon Longitude (derajat, -180..180).
 * @param lat Latitude (derajat, -90..90).
 * @param radius Radius bola.
 */
export function lonLatToVector3(
  lon: number,
  lat: number,
  radius: number,
): [number, number, number] {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;

  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);

  return [x, y, z];
}

/**
 * Hitung titik tengah (lon, lat) tiap provinsi dari titik-titik ringnya.
 *
 * Titik tengah geometri jauh lebih stabil secara visual daripada titik
 * pertama pada ring — dipakai sebagai posisi marker di globe.
 *
 * @param provinces Outline provinsi dari GeoJSON.
 * @returns Peta nama provinsi (huruf kapital) ke [lon, lat].
 */
export function computeProvinceCenters(
  provinces: GeoProvince[],
): Record<string, [number, number]> {
  const hasil: Record<string, [number, number]> = {};

  for (const provinsi of provinces) {
    let jumlahLon = 0;
    let jumlahLat = 0;
    let jumlahTitik = 0;

    for (const polygon of provinsi.rings) {
      for (const ring of polygon) {
        for (const titik of ring) {
          jumlahLon += titik[0];
          jumlahLat += titik[1];
          jumlahTitik += 1;
        }
      }
    }

    if (jumlahTitik > 0) {
      hasil[normalizeProvinceName(provinsi.name)] = [
        jumlahLon / jumlahTitik,
        jumlahLat / jumlahTitik,
      ];
    }
  }

  return hasil;
}
