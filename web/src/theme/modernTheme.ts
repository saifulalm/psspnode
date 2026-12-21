import { createTheme, type Theme } from '@mui/material/styles';
import {
  MODERN,
  MODERN_FONT_FAMILY,
  MODERN_RADIUS,
  MODERN_SHADOW,
} from './modernTokens';

/**
 * Theme MUI v7 modern (R11) — TERPISAH dari `theme/index.ts` (legacy).
 *
 * Dipakai lewat `<ThemeProvider theme={buildModernTheme()}>` yang hanya
 * membungkus isi halaman Dashboard & Profil Beasiswa, sehingga halaman
 * paritas legacy lain tidak ikut berubah.
 *
 * @param mode Mode tema — hanya `light` yang dipakai pada ronde ini.
 */
export function buildModernTheme(mode: 'light' | 'dark' = 'light'): Theme {
  return createTheme({
    palette: {
      mode,
      primary: {
        main: MODERN.primary,
        dark: MODERN.primaryDark,
        light: MODERN.primaryLight,
        contrastText: '#FFFFFF',
      },
      secondary: { main: '#475569' },
      error: { main: MODERN.danger },
      success: { main: MODERN.success },
      warning: { main: MODERN.warning },
      info: { main: MODERN.info },
      background: {
        default: MODERN.canvas,
        paper: MODERN.surface,
      },
      text: {
        primary: MODERN.text,
        secondary: MODERN.textMuted,
      },
      divider: MODERN.border,
    },
    shape: {
      borderRadius: MODERN_RADIUS.card,
    },
    typography: {
      fontFamily: MODERN_FONT_FAMILY,
      h4: { fontSize: '1.25rem', fontWeight: 600, color: MODERN.text, lineHeight: 1.3 },
      h5: { fontSize: '1.125rem', fontWeight: 600, color: MODERN.text, lineHeight: 1.3 },
      h6: { fontSize: '1rem', fontWeight: 600, color: MODERN.text, lineHeight: 1.4 },
      body1: { fontSize: '0.9375rem', lineHeight: 1.5, color: MODERN.text },
      body2: { fontSize: '0.875rem', lineHeight: 1.5, color: MODERN.textTable },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: MODERN_RADIUS.control,
            textTransform: 'none',
            fontWeight: 600,
            // legacy menambah textShadow — modern tidak.
            textShadow: 'none',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            boxShadow: MODERN_SHADOW.sm,
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: MODERN_RADIUS.card,
            border: `1px solid ${MODERN.border}`,
            boxShadow: MODERN_SHADOW.sm,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: MODERN_RADIUS.control,
            background: MODERN.surface,
          },
          // Label MUI `size="small"` menyusut ke 0.75rem (11.25px) — di bawah
          // ambang baca 12px. Naikkan ke 12px supaya label tetap terbaca.
          notchedOutline: {
            '& legend': { fontSize: '0.75rem' },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            '&.MuiInputLabel-sizeSmall': { fontSize: '0.75rem' },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: MODERN_RADIUS.chip,
            fontWeight: 500,
          },
        },
      },
    },
  });
}

/** Theme modern yang dibungkus `ModernPage`. */
export const modernTheme = buildModernTheme();

export { MODERN, MODERN_FONT_FAMILY };
