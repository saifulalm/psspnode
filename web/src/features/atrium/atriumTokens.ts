/**
 * Token panggung 3D "Atrium Virtual" — dipakai `CampusScene`, `FacultyAtrium`,
 * dan poster SVG-nya.
 *
 * Arah desain "Peta Tenang": satu-satunya bidang gelap di halaman adalah
 * panggung maket — teal dalam (#0E3A42), bukan hitam — dengan model kertas
 * hangat dan garis aksen teal terang. Kertas halaman, teks, dan panel memakai
 * `theme/petaTenang.ts`; token di sini hanya untuk isi panggung.
 */

/** Palet panggung. */
export const ATRIUM = {
  /** Kanvas panggung. */
  stage: '#0E3A42',
  /** Permukaan panel di atas panggung. */
  surface: '#124750',
  /** Permukaan terangkat (kartu terpilih). */
  surfaceRaised: '#16515B',
  /** Garis tipis. */
  border: 'rgba(243, 237, 224, 0.16)',
  /** Garis lebih tegas (fokus, pemisah bagian). */
  borderStrong: 'rgba(243, 237, 224, 0.30)',
  /** Teks utama di atas panggung. */
  text: '#F3EDE0',
  /** Teks sekunder di atas panggung. */
  muted: '#B7CDCF',
  /** Teks tersier / label kecil. */
  faint: '#8FAEB2',
  /** Aksen tunggal di atas panggung. */
  accent: '#7FD1DE',
  /** Aksen lembut untuk latar chip. */
  accentSoft: 'rgba(127, 209, 222, 0.14)',
  /** Aksen garis (grafik, fokus). */
  accentLine: 'rgba(127, 209, 222, 0.42)',
  /** Warna model 3D (dipakai three.js) — maket kertas. */
  modelBase: '#E4D9C4',
  modelRoof: '#CDBEA2',
  modelLawn: '#CBD8C6',
} as const;

/** Radius (dua nilai). */
export const ATRIUM_RADIUS = {
  /** Panel & kartu. */
  card: 12,
  /** Kontrol (tombol, input, chip). */
  control: 8,
} as const;

/** Skala jarak 4/8px. */
export const ATRIUM_SPACE = {
  xs: '4px',
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '40px',
  xxl: '64px',
} as const;

/** Font display (sans — paritas dengan kanvas kertas). */
export const ATRIUM_DISPLAY_FONT =
  "'Inter Tight', 'Segoe UI Variable Display', 'Segoe UI', system-ui, -apple-system, sans-serif";

/** Font teks (sama dengan sistem modern aplikasi). */
export const ATRIUM_TEXT_FONT =
  "'Inter', 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/** Bayangan panggung (satu level, dipakai kartu di atas panggung). */
export const ATRIUM_SHADOW = '0 20px 48px rgba(14, 58, 66, 0.28)';
