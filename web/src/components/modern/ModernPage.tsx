import type { ReactNode } from 'react';
import { Box, ThemeProvider } from '@mui/material';
import { MODERN, MODERN_FONT_FAMILY, MODERN_SPACING } from '../../theme/modernTokens';
import { modernTheme } from '../../theme/modernTheme';
import { ModernAnimations } from './ModernAnimations';

/**
 * Wrapper halaman modern R11.
 *
 * Menerapkan ThemeProvider bersarang (theme modern) + kanvas abu terang +
 * font stack modern HANYA untuk isi halaman ini, sehingga shell legacy
 * (navbar/sidebar) dan halaman paritas lain tidak ikut berubah.
 */

/** Props ModernPage. */
export interface ModernPageProps {
  /** Konten halaman. */
  children: ReactNode;
}

/**
 * Bungkus satu halaman hasil redesign dengan theme modern.
 *
 * @param props Props ModernPage.
 */
export function ModernPage({ children }: ModernPageProps) {
  return (
    <ThemeProvider theme={modernTheme}>
      {/* Keyframe animasi didaftarkan sekali di sini, sehingga seluruh
          komponen modern (kartu, stepper, drawer) memakai nama keyframe
          yang sama tanpa perlu CSS file terpisah. */}
      <ModernAnimations />
      <Box
        data-testid="modern-page"
        sx={{
          minHeight: '100%',
          background: MODERN.canvas,
          fontFamily: MODERN_FONT_FAMILY,
          color: MODERN.text,
          p: { xs: '12px', sm: `${MODERN_SPACING.page}px` },
          boxSizing: 'border-box',
          // Hormati preferensi pengguna yang memilih minim animasi.
          '@media (prefers-reduced-motion: reduce)': {
            '& *, & *::before, & *::after': {
              animationDuration: '0.01ms !important',
              animationIterationCount: '1 !important',
              transitionDuration: '0.01ms !important',
              scrollBehavior: 'auto !important',
            },
          },
        }}
      >
        {children}
      </Box>
    </ThemeProvider>
  );
}
