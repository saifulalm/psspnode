import { PETA_MAP_RAMP } from '../../../theme/petaTenang';
import { lonLatToVector3, normalizeProvinceName } from './geo';

/**
 * Pembentukan marker 3D per provinsi — modul PURE.
 *
 * Menghitung posisi, tinggi, dan warna marker dari data agregat. Tidak
 * mengimpor three.js: hasilnya berupa array tuple biasa yang siap dipakai
 * layer render.
 */

/** Satu marker provinsi pada globe. */
export interface ProvinceMarker {
  /** Nama provinsi (sesuai sumber data). */
  nama: string;
  /** Posisi 3D marker pada permukaan bola. */
  position: [number, number, number];
  /** Tinggi marker (skala relatif terhadap nilai). */
  tinggi: number;
  /** Warna marker (hex). */
  warna: string;
  /** Nilai asli (jumlah siswa). */
  nilai: number;
}

/**
 * Warna pilar di atas panggung kertas.
 *
 * Tiga langkah teal dari rampa peta (`PETA_MAP_RAMP`) — langkah paling pucat
 * (#EDE7D8) sengaja dilewati karena akan tenggelam di atas daratan kertas.
 * Rampa yang sama dipakai peta datar Sebaran Siswa, jadi satu provinsi
 * berwarna sama di globe, peta, dan legenda.
 */
const PILAR_RAMP = [PETA_MAP_RAMP[2], PETA_MAP_RAMP[3], PETA_MAP_RAMP[4]] as const;

/** Pilih warna pilar untuk satu rasio 0..1. */
export function warnaPilar(rasio: number): string {
  if (!Number.isFinite(rasio) || rasio <= 0) return PILAR_RAMP[0];
  const idx = Math.min(PILAR_RAMP.length - 1, Math.floor(rasio * PILAR_RAMP.length));
  return PILAR_RAMP[idx];
}

/**
 * Bangun marker 3D untuk setiap provinsi yang punya titik tengah geografis.
 *
 * `centers` memetakan nama provinsi dalam **huruf kapital** → koordinat
 * [lon, lat]. Provinsi tanpa pasangan **tidak** membuat marker (tapi datanya
 * tetap tampil di chart 2D dan tabel — lihat spec F12).
 *
 * @param data Agregasi per provinsi.
 * @param centers Peta nama provinsi (huruf kapital) ke [lon, lat].
 * @param radius Radius bola.
 */
export function buildMarkers(
  data: { provinsi: string; total: number }[],
  centers: Record<string, [number, number]>,
  radius: number,
): ProvinceMarker[] {
  const maks = data.reduce((m, r) => Math.max(m, r.total), 0);

  const markers: ProvinceMarker[] = [];

  for (const row of data) {
    const kunci = normalizeProvinceName(row.provinsi);
    const center = centers[kunci];
    // Tidak ada titik tengah → tidak ada marker (data tetap tampil di chart 2D).
    if (!center) continue;

    const [lon, lat] = center;
    const rasio = maks > 0 ? row.total / maks : 0;

    markers.push({
      nama: row.provinsi,
      position: lonLatToVector3(lon, lat, radius),
      tinggi: radius * (0.02 + 0.06 * rasio),
      warna: warnaPilar(rasio),
      nilai: row.total,
    });
  }

  return markers;
}
