/**
 * Token visual legacy PSSP.
 *
 * Seluruh nilai di sini adalah hasil **pengukuran** terhadap aplikasi legacy
 * PHP/Bootstrap (bukan tebakan dari bacaan CSS). Lihat spec
 * `docs/superpowers/specs/2026-11-19-pssp-visual-parity-design.md` §4.
 *
 * Warna mengikuti Bootstrap 4 **Cerulean** — legacy memuat
 * `assets/css/bootstrap-theme-celurean.css`.
 */

/** Palet warna legacy. */
export const LEGACY = {
  /** Primary Cerulean BS4. */
  primary: '#2FA4E7',
  /** Primary gelap (hover/active). */
  primaryDark: '#1d9ce5',
  /** Primary terang (bagian atas gradien). */
  primaryLight: '#54b4eb',
  /** Primary hover link. */
  primaryHover: '#157ab5',
  /** Secondary BS4. */
  secondary: '#e9ecef',
  /** Success BS4. */
  success: '#73A839',
  /** Info BS4. */
  info: '#033C73',
  /** Warning BS4. */
  warning: '#DD5600',
  /** Danger BS4. */
  danger: '#C71C22',
  /** Light BS4. */
  light: '#f8f9fa',
  /** Dark BS4. */
  dark: '#343a40',
  /** Warna teks paragraf. */
  bodyText: '#495057',
  /** Warna teks redup. */
  bodyTextMuted: '#868e96',
  /** Warna border. */
  border: '#dee2e6',
  /** Warna permukaan kartu/panel. */
  surface: '#ffffff',
} as const;

/** Gradien legacy — Bootstrap 4 memakai gradien pada tombol dan header tabel. */
export const LEGACY_GRADIENT = {
  /** Navbar + sidebar legacy. */
  dark: 'linear-gradient(#04519b, #033C73 60%, #02325f)',
  /** `.bg-primary` — header tabel & tombol primary. */
  primary: 'linear-gradient(#54b4eb, #2FA4E7 60%, #1d9ce5)',
  /** `.bg-light` — block header halaman. */
  light: 'linear-gradient(white, #e9ecef 60%, #e3e7eb)',
  /** `.bg-secondary`. */
  secondary: 'linear-gradient(white, #e9ecef 60%, #dde2e6)',
  /** `.bg-success`. */
  success: 'linear-gradient(#88c149, #73A839 60%, #699934)',
  /** `.bg-danger`. */
  danger: 'linear-gradient(#e12b31, #C71C22 60%, #b5191f)',
  /** `.bg-dark` polos. */
  darkFlat: 'linear-gradient(#464e57, #343a40 60%, #2b3035)',
} as const;

/** Ukuran terukur legacy (px). */
export const LEGACY_SIZE = {
  /** Tinggi navbar atas. */
  navbarHeight: 59,
  /** Lebar sidebar terbuka. */
  sidebarWidth: 250,
  /** Lebar sidebar collapsed. */
  sidebarCollapsed: 80,
  /** Top sidebar (sama dengan tinggi navbar). */
  sidebarTop: 59,
  /** Radius sudut standar. */
  radius: 4,
  /** Radius sudut besar. */
  radiusLg: 4.8,
  /** Tinggi input. */
  inputHeight: 38,
  /** Padding sel tabel. */
  tableCellPadding: 4.8,
  /** Jumlah baris per halaman default (`MAX_RECORD_COUNT`). */
  recordLimit: 100,
} as const;

/**
 * Stack font legacy.
 *
 * **Tanpa** `Inter` — font itu tidak pernah di-load oleh legacy sehingga
 * Compositor jatuh ke system font. Memakai `Inter` di sini akan menghasilkan
 * tampilan berbeda dari legacy.
 */
export const LEGACY_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"';

/** Bayangan kecil BS4. */
export const LEGACY_SHADOW_SM = '0 .125rem .25rem rgba(0,0,0,.075)';

/** Bayangan besar BS4. */
export const LEGACY_SHADOW = '0 .5rem 1rem rgba(0,0,0,.15)';

/** Cincin fokus primary. */
export const LEGACY_FOCUS_RING = '0 0 0 .2rem rgba(47,164,231,.25)';
