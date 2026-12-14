/**
 * Resolver nama kabupaten/kota: dari nama DB ke titik di asset peta.
 *
 * Asset `web/public/geo/kabupaten-titik.json` berisi 507 titik dengan nama
 * baku ("Jayapura", "Kota Jayapura", "Kota Ambon"). Data DB memakai awalan
 * `Kabupaten`/`Kota` (dan beberapa tanpa awalan), jadi nama tak selalu
 * sama persis.
 *
 * Setelah awalan dibuang ada 26 KOLISI (mis. `Jayapura` → `Jayapura` DAN
 * `Kota Jayapura`; `Ambon` → `Kota Ambon`). Karena itu resolver memakai
 * urutan aturan berikut, dan tiap aturan WAJIB "tunggal" — kalau tak
 * tunggal, `Kabupaten Jayapura` bisa resolve ke `Kota Jayapura` dan bubble
 * melompat ke koordinat yang salah.
 *
 * Modul ini PURE (tanpa jaringan, tanpa DOM) supaya bisa diuji langsung.
 */

/** Satu titik koordinat di asset peta. */
export interface TitikKabkota {
  /** Nama baku dari asset (tanpa awalan, kecuali "Kota X"). */
  nama: string;
  /** Provinsi pemilik dari asset. */
  provinsi: string;
  lon: number;
  lat: number;
}

/**
 * Alias proved: singkatan DB → nama baku asset.
 *
 * Hanya berisi pasangan yang terbukti menunjuk wilayah sama (diverifikasi
 * terhadap isi asset):
 * - "Kep Yapen" = singkatan "Kepulauan Yapen"
 * - "Peg Bintang" = singkatan "Pegunungan Bintang"
 */
const ALIAS_KABKOTA: Record<string, string> = {
  'kep yapen': 'Kepulauan Yapen',
  'peg bintang': 'Pegunungan Bintang',
};

/**
 * Normalisasi nama DB → kunci perbandingan (huruf kecil, spasi rapat).
 */
function kunci(nama: string): string {
  return nama.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Buang awalan jenis wilayah.
 *
 * "Kabupaten Biak Numfor" → "Biak Numfor"; "Kota Ambon" → "Ambon".
 * Nilai polos ("Jayapura") tetap polos.
 */
function buangAwalan(nama: string): string {
  return nama.replace(/^(kabupaten|kota)\s+/i, '').trim();
}

/**
 * Cari titik asset untuk satu nama kabupaten/kota dari database.
 *
 * @param nama    Nama dari DB, mis. "Kabupaten Jayapura" / "Kota Jayapura".
 * @param asset   Titik-titik dari `kabupaten-titik.json`.
 * @returns Titik yang cocok, atau null bila tak ada pasangan.
 */
export function cariTitikKabkota(
  nama: string,
  asset: TitikKabkota[],
): TitikKabkota | null {
  const mentah = nama.replace(/\s+/g, ' ').trim();
  if (!mentah) return null;

  // Persis sama dengan nama asset (mis. "Kota Jayapura").
  const persis = asset.find((t) => kunci(t.nama) === kunci(mentah));
  if (persis) return persis;

  // Buang awalan, lalu cocok persis (mis. "Kabupaten Keerom" → "Keerom").
  const polos = buangAwalan(mentah);
  const persisPolos = asset.find((t) => kunci(t.nama) === kunci(polos));
  if (persisPolos) return persisPolos;

  // Alias terbukti (mis. "Kabupaten Kep Yapen" → "Kepulauan Yapen").
  const alias = ALIAS_KABKOTA[kunci(polos)];
  if (alias) {
    const titikAlias = asset.find((t) => kunci(t.nama) === kunci(alias));
    if (titikAlias) return titikAlias;
  }

  // Cocok TUNGGAL setelah awalan dibuang. Wajib "tunggal" — kalau ada dua,
  // nama itu ambigu dan lebih baik tak ada bubble daripada bubble salah.
  const kandidat = asset.filter((t) => kunci(t.nama) === kunci(polos));
  if (kandidat.length === 1) return kandidat[0];

  // Tanpa pasangan ⇒ tak ada bubble (nilai tetap tampil di ranking list).
  return null;
}

/**
 * Bangun peta koordinat untuk sekumpulan nama dari DB.
 *
 * @param daftar Nama-nama dari DB (sudah terkunci ke nilai kanonik).
 * @param asset Titik-titik dari `kabupaten-titik.json`.
 * @returns Map nama DB → titik, hanya untuk yang punya pasangan.
 */
export function petaTitikKabkota(
  daftar: string[],
  asset: TitikKabkota[],
): Map<string, TitikKabkota> {
  const hasil = new Map<string, TitikKabkota>();
  for (const nama of daftar) {
    const titik = cariTitikKabkota(nama, asset);
    if (titik) hasil.set(nama, titik);
  }
  return hasil;
}

/**
 * Skala ukuran bubble dari nilai relatif.
 *
 * Radius grows dengan akar nilai supaya area bulatan proporsional terhadap
 * jumlah — bukan radiusnya (yang bikin jumlah kecil tampak jauh lebih besar).
 *
 * @param nilai   Nilai pada titik.
 * @param maks    Nilai tertinggi pada peta.
 * @param minR    Radius minimum (px).
 * @param maksR   Radius maksimum (px).
 */
export function radiusBubble(
  nilai: number,
  maks: number,
  minR = 3,
  maksR = 22,
): number {
  if (!Number.isFinite(nilai) || nilai <= 0) return minR;
  if (!Number.isFinite(maks) || maks <= 0) return minR;
  const rasio = Math.sqrt(Math.min(1, nilai / maks));
  return minR + rasio * (maksR - minR);
}
