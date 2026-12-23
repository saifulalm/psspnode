import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_ANIM, MODERN_GRADIENT, MODERN_MOTION, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Kartu statistik modern R12 — dipakai pada header profil beasiswa &
 * ringkasan langkah wizard.
 *
 * Berbeda dari `StatCards` (dashboard): kartu ini meantuk SATU metrik
 * dengan ikon, nilai besar, dan label — serta efek "angkat" saat hover.
 */

/** Props ModernStatCard. */
export interface ModernStatCardProps {
  /** Label metrik (mis. "IPK", "Status Beasiswa"). */
  label: string;
  /** Nilai metrik (sudah diformat string). */
  value: string;
  /** Ikon Material (nama ligature). */
  icon: string;
  /** Teks kecil di bawah nilai. */
  caption?: ReactNode;
  /** Warna aksen (ikon + nilai). */
  accent?: string;
  /** Latar gradasi kartu. */
  background?: string;
  /**
   * Bila diisi, kartu menjadi tombol (dipakai sebagai filter cepat).
   * Tanpa prop ini kartu tetap murni presentasional — komponen lama aman.
   */
  onClick?: () => void;
  /** Penanda kartu sedang aktif (filter cepat yang sedang menyala). */
  active?: boolean;
}

/**
 * Kartu statistik dengan ikon, nilai besar, dan efek hover.
 *
 * @param props Props kartu.
 */
export function ModernStatCard({
  label,
  value,
  icon,
  caption,
  accent = MODERN.primary,
  background = MODERN_GRADIENT.neutralSoft,
  onClick,
  active = false,
}: ModernStatCardProps) {
  return (
    <Box
      data-testid="modern-stat-card"
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? active : undefined}
      sx={{
        background,
        border: `1px solid ${active ? MODERN.primary : MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        boxShadow: active ? MODERN_SHADOW.ring : MODERN_SHADOW.sm,
        p: '14px',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        textAlign: 'left',
        font: 'inherit',
        color: 'inherit',
        cursor: onClick ? 'pointer' : 'default',
        transition: `transform ${MODERN_MOTION.base} ${MODERN_MOTION.ease}, box-shadow ${MODERN_MOTION.base} ${MODERN_MOTION.ease}`,
        animation: `${MODERN_ANIM.scaleIn} ${MODERN_MOTION.slow} ${MODERN_MOTION.easeOut} both`,
        '&:hover': {
          transform: 'translateY(-3px)',
          boxShadow: MODERN_SHADOW.lift,
        },
        '&:focus-visible': {
          outline: `2px solid ${MODERN.primary}`,
          outlineOffset: 2,
        },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
        <Box
          sx={{
            width: 30,
            height: 30,
            borderRadius: '8px',
            background: MODERN.surface,
            color: accent,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: MODERN_SHADOW.sm,
          }}
        >
          <span className="material-icons" aria-hidden="true" style={{ fontSize: 17 }}>
            {icon}
          </span>
        </Box>
        <Typography
          component="span"
          sx={{ fontSize: '0.75rem', color: MODERN.textMuted, minWidth: 0 }}
          title={label}
        >
          {label}
        </Typography>
      </Box>

      <Typography
        component="p"
        sx={{
          margin: 0,
          fontSize: '1.25rem',
          fontWeight: 700,
          color: MODERN.text,
          letterSpacing: '-0.01em',
          lineHeight: 1.2,
          wordBreak: 'break-word',
        }}
      >
        {value}
      </Typography>

      {caption ? (
        <Typography component="span" sx={{ fontSize: '12px', color: MODERN.textMuted }}>
          {caption}
        </Typography>
      ) : null}
    </Box>
  );
}
