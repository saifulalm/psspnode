/**
 * Token desain modern R11.
 *
 * TERPISAH dari `legacyTokens.ts` — legacy tetap dipakai shell & halaman
 * paritas (siswa, login, password manager). Token ini hanya dipakai di dalam
 * dua halaman hasil redesign: Dashboard & Profil Beasiswa.
 *
 * Acuan visual: design system modern ala Stripe/Linear light — permukaan
 * putih, kanvas abu sangat terang, bayangan halus, radius 8px, biru
 * institusional sebagai aksen.
 */

/** Radius sudut. */
export const MODERN_RADIUS = {
  /** Kartu & panel. */
  card: 10,
  /** Kontrol (input, tombol). */
  control: 8,
  /** Chip / badge. */
  chip: 999,
  /** Panel besar (header profil, kartu wizard). */
  panel: 14,
  /** Avatar / lingkaran. */
  circle: 999,
  /** Pill penuh — dipakai untuk tab filter status (R13). */
  pill: 9999,
} as const;

/** Palet warna modern. */
export const MODERN = {
  /** Kanvas halaman (abu terang). */
  canvas: '#F5F7F9',
  /** Permukaan kartu/panel. */
  surface: '#FFFFFF',
  /** Permukaan sekunder (header tabel, chip netral). */
  surfaceMuted: '#F8FAFC',
  /** Hover baris/ kontrol. */
  hover: '#F1F5F9',
  /** Border tipis. */
  border: '#E5E8EC',
  /** Pemisah baris tabel (lebih tipis dari border kartu). */
  rowDivider: '#EEF2F6',
  /** Teks utama. */
  text: '#0F1720',
  /** Teks sekunder. */
  textMuted: '#64748B',
  /** Teks tabel (lebih gelap dari muted agar padat tetap terbaca). */
  textTable: '#334155',
  /** Primer biru institusional. */
  primary: '#1D4ED8',
  /** Primer gelap (hover). */
  primaryDark: '#1E40AF',
  /** Primer sangat terang (chip/latar ikon). */
  primaryLight: '#EFF4FF',
  /** Sukses. */
  success: '#16A34A',
  successLight: '#F0FDF4',
  /** Bahaya. */
  danger: '#DC2626',
  dangerLight: '#FEF2F2',
  /** Peringatan. */
  warning: '#D97706',
  warningLight: '#FFFBEB',
  /** Info. */
  info: '#0284C7',
  infoLight: '#F0F9FF',
  /** Teal — jenjang Associate Degree, seirama aksen "Peta Tenang". */
  teal: '#0E7490',
  tealLight: '#ECFEFF',
  /** Violet — jenjang doktoral (S3). */
  violet: '#7C3AED',
  violetLight: '#F5F3FF',
  /** Radius sudut (referensi tunggal). */
  radius: MODERN_RADIUS,
} as const;

/** Bayangan. */
export const MODERN_SHADOW = {
  /** Bayangan kartu standar. */
  sm: '0 1px 2px rgba(15, 23, 42, 0.06)',
  /** Bayangan kartu terangkat / dropdown. */
  md: '0 4px 12px rgba(15, 23, 42, 0.08)',
  /** Bayangan overlay (drawer/modal). */
  lg: '0 12px 32px rgba(15, 23, 42, 0.14)',
  /** Bayangan kartu terangkat saat hover (efek "angkat"). */
  lift: '0 10px 24px rgba(15, 23, 42, 0.10)',
  /**
   * Bayangan **ring** gaya Cal.com (R13).
   *
   * Border sebagai bayangan — `0 0 0 1px` — supaya permukaan terasa
   * "terangkat" tanpa garis yang keras. Dipakai pada kartu yang butuh
   * tampilan understated.
   */
  ring: '0 0 0 1px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.04)',
} as const;

/**
 * Gradasi dekoratif R12.
 *
 * Dipakai pada header kartu profil & kartu statistik supaya permukaan
 * terasa hidup tanpa harus menurunkan kontras teks (teks tetap
 * `MODERN.text` di atas `MODERN.primaryLight`).
 */
export const MODERN_GRADIENT = {
  /** Gradasi biru lembut — header panel utama. */
  primarySoft: 'linear-gradient(135deg, #EFF6FF 0%, #E0EDFF 55%, #F5F9FF 100%)',
  /** Gradasi hijau lembut — kartu statistik positif. */
  successSoft: 'linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)',
  /** Gradasi amber lembut — kartu peringatan/evaluasi. */
  warningSoft: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)',
  /** Gradasi netral — latar kartu data. */
  neutralSoft: 'linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%)',
  /**
   * Gradasi putih→abu sangat halus (R13).
   *
   * Untuk header drawer & panel yang butuh "kertas" — jauh lebih halus
   * daripada `primarySoft`, jadi konten di dalamnya tetap jadi fokus.
   */
  paperSoft: 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)',
} as const;

/**
 * Token animasi R12.
 *
 * Durasi & easing dikecilkan agar gerak terasa "instan" dan tidak mengganggu
 * pengguna yang sering mengisi form. Semua durasi di bawah 400ms.
 */
export const MODERN_MOTION = {
  /** Durasi transisi cepat (hover, fokus). */
  fast: '140ms',
  /** Durasi transisi standar (kartu, panel). */
  base: '220ms',
  /** Durasi transisi lambat (lintas wizard). */
  slow: '320ms',
  /** Kurva easing standar — masuk lebih cepat, keluar halus. */
  ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Kurva easing untuk masuk (muncul dari bawah). */
  easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
} as const;

/**
 * Keyframe animasi R12 (CSS).
 *
 * Didefinisikan sebagai string `name` + `keyframes` supaya bisa dipakai
 * dari `sx` MUI lewat `animation: `${MODERN_ANIM.fadeUp} 320ms ...``.
 * Nama keyframe didaftarkan sekali lewat `GlobalStyles` pada
 * `ModernPage` sehingga tidak perlu CSS file terpisah.
 */
export const MODERN_ANIM = {
  /** Nama keyframe "muncul dari bawah". */
  fadeUp: 'psspFadeUp',
  /** Nama keyframe "muncul dari kiri". */
  fadeIn: 'psspFadeIn',
  /** Nama keyframe "muncul skala kecil → penuh". */
  scaleIn: 'psspScaleIn',
} as const;

/** Jarak (spacing) dalam px. */
export const MODERN_SPACING = {
  /** Gap di dalam kartu. */
  card: 16,
  /** Gap antar kartu. */
  section: 20,
  /** Padding kanvas halaman. */
  page: 24,
} as const;

/**
 * Font stack modern.
 *
 * Sengaja TIDAK dipasang di `index.html` — font halaman legacy termukur
 * dalam gerbang paritas. Stack ini hanya berlaku di dalam wrapper
 * `ModernPage` (ThemeProvider bersarang).
 */
export const MODERN_FONT_FAMILY =
  "'Inter', 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/** Alias agar impor tunggal cukup: `MODERN.card` dst. */
export const MODERN_SIZE = MODERN_RADIUS;
