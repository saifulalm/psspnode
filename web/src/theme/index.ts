import { createTheme, type Theme } from '@mui/material/styles';
import {
  LEGACY,
  LEGACY_FONT_FAMILY,
  LEGACY_SHADOW_SM,
  LEGACY_SIZE,
} from './legacyTokens';

/**
 * Theme MUI v7 yang dibangun dari token legacy.
 *
 * Seluruh nilai diambil dari `legacyTokens.ts` — hasil pengukuran terhadap
 * aplikasi legacy PHP/Bootstrap (Cerulean BS4), bukan pilihan desain baru.
 */

/**
 * Buat theme MUI v7 (light + dark).
 *
 * @param mode Mode tema: `light` atau `dark`.
 */
export function buildTheme(mode: 'light' | 'dark' = 'light'): Theme {
  return createTheme({
    palette: {
      mode,
      primary: {
        main: LEGACY.primary,
        dark: LEGACY.primaryDark,
        light: LEGACY.primaryLight,
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: LEGACY.secondary,
      },
      error: {
        main: LEGACY.danger,
      },
      success: {
        main: LEGACY.success,
      },
      warning: {
        main: LEGACY.warning,
      },
      info: {
        main: LEGACY.info,
      },
      background: {
        default: mode === 'light' ? LEGACY.surface : '#101418',
        paper: mode === 'light' ? LEGACY.surface : '#171C22',
      },
      text: {
        primary: LEGACY.bodyText,
        secondary: LEGACY.bodyTextMuted,
      },
      divider: LEGACY.border,
    },
    shape: {
      borderRadius: LEGACY_SIZE.radius,
    },
    typography: {
      fontFamily: LEGACY_FONT_FAMILY,
      h1: { fontSize: '2.5rem', fontWeight: 500, color: LEGACY.primary, lineHeight: 1.2 },
      h2: { fontSize: '2rem', fontWeight: 500, color: LEGACY.primary, lineHeight: 1.2 },
      h3: { fontSize: '1.75rem', fontWeight: 500, color: LEGACY.primary, lineHeight: 1.2 },
      h4: { fontSize: '1.5rem', fontWeight: 500, color: LEGACY.primary, lineHeight: 1.2 },
      h5: { fontSize: '1.25rem', fontWeight: 500, color: LEGACY.primary, lineHeight: 1.2 },
      h6: { fontSize: '1rem', fontWeight: 500, color: LEGACY.primary, lineHeight: 1.2 },
      body1: { fontSize: '1rem', lineHeight: 1.5, color: LEGACY.bodyText },
      body2: { fontSize: '0.875rem', lineHeight: 1.5, color: LEGACY.bodyText },
      button: { textTransform: 'none', fontWeight: 400 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: LEGACY_SIZE.radius,
            textTransform: 'none',
            fontWeight: 400,
            textShadow: '0 1px 0 rgba(0,0,0,.05)',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            boxShadow: mode === 'light' ? LEGACY_SHADOW_SM : '0 1px 2px rgba(0, 0, 0, 0.40)',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { borderRadius: LEGACY_SIZE.radius },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: { borderRadius: LEGACY_SIZE.radius },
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
      MuiTableCell: {
        styleOverrides: {
          root: {
            border: `1px solid ${LEGACY.border}`,
          },
        },
      },
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            color: LEGACY.bodyText,
            fontSize: '1rem',
            lineHeight: 1.5,
          },
        },
      },
    },
  });
}

/** Theme light yang dipakai aplikasi. */
export const theme = buildTheme('light');

/** Theme dark yang dipakai ketika pengguna menyalakan mode gelap. */
export const darkTheme = buildTheme('dark');
