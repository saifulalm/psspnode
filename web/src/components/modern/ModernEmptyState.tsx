import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Empty state modern (R13).
 *
 * Tampilan "belum ada data" yang informatif — bukan sekadar teks di
 * tengah tabel. Memberi konteks (apa yang kosong, kenapa, dan apa
 * langkah berikutnya) supaya pengguna tak还以为 datanya hilang.
 */

/** Props ModernEmptyState. */
export interface ModernEmptyStateProps {
  /** Judul — mis. "Belum ada data invoice". */
  title: string;
  /** Penjelasan singkat (opsional). */
  description?: string;
  /** Nama ikon Material (pakai font ligature). */
  icon?: string;
  /** Aksi (tombol) yang_progress offered. */
  action?: ReactNode;
  /** Ukuran tampilan (ringkas di dalam kartu, penuh di tengah halaman). */
  variant?: 'card' | 'page';
}

/**
 * Tampilan data kosong.
 *
 * @param props Props komponen.
 */
export function ModernEmptyState({
  title,
  description,
  icon = 'inbox',
  action,
  variant = 'card',
}: ModernEmptyStateProps) {
  const penuh = variant === 'page';

  return (
    <Box
      data-testid="modern-empty-state"
      role="status"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: '8px',
        padding: penuh ? '48px 24px' : '32px 20px',
        background: MODERN.surface,
        border: penuh ? `1px solid ${MODERN.border}` : 'none',
        borderRadius: penuh ? `${MODERN.radius.card}px` : 0,
        boxShadow: penuh ? MODERN_SHADOW.sm : 'none',
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          width: penuh ? 52 : 42,
          height: penuh ? 52 : 42,
          borderRadius: `${MODERN.radius.circle}px`,
          background: MODERN.surfaceMuted,
          color: MODERN.textMuted,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '2px',
        }}
      >
        {/*
         * PENTING: `display: block` pada span ikon breaks Material Icons —
         * font-nya memakai `inline-flex` + `font-feature-settings: 'liga'`
         * untuk membentuk ligature glyph. Dengan `block`, teks nama ikon
         * dirender penuh ("inbox") dan lebarnya melebar jadi >1em.
         * Karena itu ikon dibungkus Box flex, dan span-nya dibiarkan
         * `inline-flex` (default dari stylesheet).
         */}
        <span className="material-icons" style={{ fontSize: penuh ? 26 : 21 }}>
          {icon}
        </span>
      </Box>

      <Typography
        component="p"
        sx={{ fontSize: '0.9375rem', fontWeight: 600, color: MODERN.text, lineHeight: 1.35 }}
      >
        {title}
      </Typography>

      {description ? (
        <Typography
          component="p"
          sx={{
            fontSize: '0.8125rem',
            color: MODERN.textMuted,
            maxWidth: 420,
            lineHeight: 1.5,
          }}
        >
          {description}
        </Typography>
      ) : null}

      {action ? <Box sx={{ mt: '6px' }}>{action}</Box> : null}
    </Box>
  );
}
