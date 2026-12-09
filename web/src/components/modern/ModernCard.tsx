import type { ReactNode } from 'react';
import { Box, Card, CardContent, Typography } from '@mui/material';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Kartu panel modern R11 — permukaan putih, border tipis `#E5E8EC`,
 * radius 8, bayangan halus. Header kartu berjudul + aksi opsional.
 */

/** Props ModernCard. */
export interface ModernCardProps {
  /** Judul kartu (opsional). */
  title?: string;
  /** Teks sekunder di bawah judul (opsional). */
  subtitle?: string;
  /** Konten aksi di baris judul (opsional). */
  action?: ReactNode;
  /** Isi kartu. */
  children: ReactNode;
  /** Tinggi isi mengisi kartu (untuk kartu dalam satu baris grid). */
  fullHeight?: boolean;
}

/**
 * Kartu panel modern.
 *
 * @param props Props ModernCard.
 */
export function ModernCard({ title, subtitle, action, children, fullHeight = false }: ModernCardProps) {
  return (
    <Card
      sx={{
        // Gaya eksplisit supaya kartu tetap konsisten walau dirender
        // di luar ThemeProvider (mis. test terisolasi).
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        height: fullHeight ? '100%' : undefined,
        display: fullHeight ? 'flex' : undefined,
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {title ? (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '8px',
            px: '16px',
            pt: '14px',
            pb: '10px',
            borderBottom: `1px solid ${MODERN.rowDivider}`,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="h6"
              component="h2"
              sx={{ fontSize: '0.9375rem', fontWeight: 600, color: MODERN.text }}
            >
              {title}
            </Typography>
            {subtitle ? (
              <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                {subtitle}
              </Typography>
            ) : null}
          </Box>
          {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
        </Box>
      ) : null}

      <CardContent
        sx={{
          p: '16px',
          '&:last-child': { pb: '16px' },
          flexGrow: 1,
          display: fullHeight ? 'flex' : undefined,
          flexDirection: fullHeight ? 'column' : undefined,
        }}
      >
        {children}
      </CardContent>
    </Card>
  );
}
