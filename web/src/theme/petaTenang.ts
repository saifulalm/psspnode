/**
 * Token desain "Peta Tenang" — dipakai halaman Sebaran Siswa per Provinsi,
 * Profil Universitas, dan Katalog Jurusan.
 *
 * Arah: kanvas kertas hangat (#FBF9F4), satu aksen teal-gelap (#0E7490),
 * tipografi sans yang tenang, radius 12px, garis rambut hangat. Panggung 3D
 * tetap ada tetapi diturunkan nadanya: maket kertas di atas meja, bukan
 * layar gelap. Angka data memakai `fontVariantNumeric: tabular-nums`.
 *
 * Token ini sengaja terpisah dari `modernTokens.ts` (tabel data) dan
 * `legacyTokens.ts` (shell) agar satu arah desain tidak merembes ke halaman
 * lain yang gerbang paritasnya sudah dikunci.
 */

/** Palet Peta Tenang. */
export const PETA = {
  /** Kanvas halaman — kertas hangat. */
  bg: '#FBF9F4',
  /** Permukaan kartu/panel. */
  surface: '#FFFFFF',
  /** Permukaan sekunder (header tabel, chip netral, rel kanan). */
  surfaceMuted: '#F5F1E7',
  /** Permukaan panggung 3D — teal sangat gelap, bukan hitam. */
  stage: '#0E3A42',
  /** Permukaan panel di atas panggung. */
  stageRaised: '#124750',
  /** Hover baris/kontrol. */
  hover: '#F1ECDF',
  /** Garis rambut. */
  border: '#E5DECD',
  /** Garis lebih tegas (fokus, pemisah bagian). */
  borderStrong: '#CFC5B0',
  /** Teks utama. */
  text: '#1B1A17',
  /** Teks sekunder. */
  muted: '#615C52',
  /** Teks tersier / label kecil di atas kertas. */
  faint: '#6B6557',
  /** Aksen tunggal — teal institusional. */
  accent: '#0E7490',
  /** Aksen gelap (hover/tekan). */
  accentDark: '#0B5A70',
  /** Aksen sangat terang (chip, latar ikon). */
  accentSoft: '#E4F0F2',
  /** Aksen garis (grafik, fokus). */
  accentLine: '#9CC9D2',
  /** Teks di atas panggung gelap. */
  stageText: '#F3EDE0',
  /** Teks sekunder di atas panggung. */
  stageMuted: '#A9C3C6',
  /** Garis di atas panggung. */
  stageBorder: 'rgba(243, 237, 224, 0.16)',
  /** Bidang peta — daratan netral. */
  mapLand: '#E9E2D2',
  /** Bidang peta saat hover. */
  mapLandHover: '#DED4BE',
  /** Garis batas provinsi. */
  mapLine: '#FBF9F4',
  /** Laut — kertas kebiruan sangat pucat, satu tingkat di bawah daratan. */
  mapSea: '#F1EEE2',
  /** Laut di tepi kanvas (gradien). */
  mapSeaTepi: '#E7E0CE',
  /** Garis graticule (lintang/bujur) di atas laut. */
  mapGrid: '#DFD6C2',
  /** Garis ekuator — sedikit lebih tegas dari graticule. */
  mapEquator: '#C9BA9C',
  /** Label gugus pulau (SUMATERA, JAWA, …). */
  mapLabel: '#948B79',
  /** Bayangan daratan di atas laut. */
  mapBayang: 'rgba(27, 26, 23, 0.16)',
  /** Warna model 3D (dipakai three.js). */
  modelBase: '#E4D9C4',
  modelRoof: '#CDBEA2',
  modelLawn: '#CBD8C6',
  /** Status. */
  success: '#15803D',
  successSoft: '#EAF5EC',
  warning: '#B45309',
  warningSoft: '#FBF0DF',
  danger: '#B42318',
  dangerSoft: '#FBEAE7',
} as const;

/** Radius (dua nilai). */
export const PETA_RADIUS = {
  /** Panel & kartu. */
  card: 12,
  /** Kontrol (tombol, input, chip). */
  control: 8,
  /** Pil penuh (chip status). */
  pill: 999,
} as const;

/** Skala jarak 4/8px. */
export const PETA_SPACE = {
  xxs: '4px',
  xs: '8px',
  sm: '12px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  xxl: '48px',
  xxxl: '72px',
} as const;

/** Skala tipografi (lima langkah + kartu angka). */
export const PETA_TYPE = {
  eyebrow: '11px',
  caption: '12px',
  body: '14px',
  lead: '16px',
  title: '20px',
  heading: 'clamp(24px, 2.4vw, 30px)',
  display: 'clamp(32px, 3.6vw, 46px)',
  stat: 'clamp(28px, 2.8vw, 36px)',
} as const;

/** Font display (sans, tracking rapat untuk judul). */
export const PETA_DISPLAY_FONT =
  "'Inter Tight', 'Segoe UI Variable Display', 'Segoe UI', system-ui, -apple-system, sans-serif";

/** Font teks. */
export const PETA_TEXT_FONT =
  "'Inter', 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/** Bayangan — dua level saja. */
export const PETA_SHADOW = {
  /** Kartu di atas kertas. */
  sm: '0 1px 2px rgba(27, 26, 23, 0.05)',
  /** Panel terangkat / dropdown. */
  md: '0 12px 28px rgba(27, 26, 23, 0.10)',
  /** Panggung 3D. */
  stage: '0 20px 48px rgba(14, 58, 66, 0.22)',
} as const;

/** Gerak — 120–240ms umpan balik, 240–400ms tata letak. */
export const PETA_MOTION = {
  fast: '140ms',
  base: '220ms',
  slow: '320ms',
  ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
} as const;

/** Angka tabular untuk semua data numerik. */
export const PETA_NUMERIC = {
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"tnum" 1',
} as const;

/** Rampa peta: 5 langkah dari kosong ke padat. */
export const PETA_MAP_RAMP = ['#EDE7D8', '#D3E3E2', '#A8CCD0', '#5F9FAC', '#0E7490'] as const;

/**
 * Alias nama token lama (`ATRIUM.*`) untuk halaman yang kanvasnya kini kertas.
 *
 * Komponen panggung 3D (`CampusStage`, `FacultyStage`, `CampusScene`,
 * `FacultyAtrium`) tetap memakai `atriumTokens` — di sanalah satu-satunya
 * bidang teal gelap di halaman ini hidup.
 */
export const PETA_PAGE = {
  /** Kanvas halaman (dulu panggung gelap). */
  stage: PETA.bg,
  surface: PETA.surface,
  surfaceRaised: PETA.surfaceMuted,
  border: PETA.border,
  borderStrong: PETA.borderStrong,
  text: PETA.text,
  muted: PETA.muted,
  faint: PETA.faint,
  accent: PETA.accent,
  accentDark: PETA.accentDark,
  accentSoft: PETA.accentSoft,
  accentLine: PETA.accentLine,
} as const;

/** Warna untuk satu nilai kepadatan relatif (0..1). */
export function petaRamp(nilai: number): string {
  if (!Number.isFinite(nilai) || nilai <= 0) return PETA_MAP_RAMP[0];
  const idx = Math.min(PETA_MAP_RAMP.length - 1, 1 + Math.floor(nilai * 3.999));
  return PETA_MAP_RAMP[idx];
}
