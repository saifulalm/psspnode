import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';

/**
 * Header halaman modern R11 — pengganti `PageHeader` legacy di dalam
 * halaman redesign. Judul 20/600, subtitle teks sekunder, slot aksi di
 * kanan, breadcrumb teks opsional di bawah.
 */

/** Props ModernPageHeader. */
export interface ModernPageHeaderProps {
  /** Judul halaman. */
  title: string;
  /** Eyebrow kecil di atas judul (huruf kapital, mis. "DATA PESERTA"). */
  eyebrow?: string;
  /** Level heading judul — halaman paritas legacy memakai 4. */
  headingLevel?: 1 | 2 | 3 | 4;
  /** Kalimat pendek penjelas halaman. */
  subtitle?: string;
  /** Konten aksi di sisi kanan (tombol, dsb). */
  actions?: ReactNode;
  /** Breadcrumb / ringkasan tambahan di bawah judul. */
  meta?: ReactNode;
}

/**
 * Header halaman modern.
 *
 * @param props Props ModernPageHeader.
 */
export function ModernPageHeader({
  title,
  eyebrow,
  headingLevel = 1,
  subtitle,
  actions,
  meta,
}: ModernPageHeaderProps) {
  const Heading = `h${headingLevel}` as 'h1';
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '12px',
        mb: '20px',
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        {eyebrow ? (
          <Typography
            component="p"
            sx={{
              mb: '4px',
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '0.09em',
              textTransform: 'uppercase',
              color: MODERN.primary,
            }}
          >
            {eyebrow}
          </Typography>
        ) : null}
        <Typography
          variant="h4"
          component={Heading}
          sx={{ fontSize: '1.25rem', fontWeight: 600, color: MODERN.text, letterSpacing: '-0.01em' }}
        >
          {title}
        </Typography>
        {subtitle ? (
          <Typography
            component="p"
            sx={{ mt: '2px', fontSize: '0.875rem', color: MODERN.textMuted }}
          >
            {subtitle}
          </Typography>
        ) : null}
        {meta ? <Box sx={{ mt: '6px' }}>{meta}</Box> : null}
      </Box>

      {actions ? (
        <Box sx={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {actions}
        </Box>
      ) : null}
    </Box>
  );
}
