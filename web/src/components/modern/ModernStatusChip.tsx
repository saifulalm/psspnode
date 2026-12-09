import { Box } from '@mui/material';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';

/**
 * Chip status modern R12.
 *
 * Berbeda dari `StatusBadge` (legacy, class `.badge-*`) yang dipakai untuk
 * paritas visual: chip ini memakai palet modern + bentuk pil, dan aman
 * dipakai berdampingan dengan badge legacy pada halaman yang sama.
 */

/** Warna chip untuk tiap nilai status. */
const PETA: Record<string, { warna: string; latar: string }> = {
  Aktif: { warna: MODERN.success, latar: MODERN.successLight },
  Wisuda: { warna: MODERN.info, latar: MODERN.infoLight },
  'Tidak Aktif': { warna: MODERN.danger, latar: MODERN.dangerLight },
  Arsip: { warna: MODERN.warning, latar: MODERN.warningLight },
  // Status pembayaran (legacy `pembayaran`): 3 nilai persis.
  'Belum Dibayar': { warna: MODERN.danger, latar: MODERN.dangerLight },
  'Siap Dibayar': { warna: MODERN.warning, latar: MODERN.warningLight },
  'Sudah Dibayar': { warna: MODERN.success, latar: MODERN.successLight },
};

/** Props ModernStatusChip. */
export interface ModernStatusChipProps {
  /** Nilai status, mis. "Aktif". */
  value: string | null | undefined;
  /** Label awalan (mis. "Status"). */
  prefix?: string;
}

/**
 * Chip status berbentuk pil.
 *
 * Nilai di luar daftar tetap dirender dengan warna netral — bukan
 * disembunyikan — supaya pengguna tetap tahu ada status yang terisi.
 *
 * @param props Props chip.
 */
export function ModernStatusChip({ value, prefix }: ModernStatusChipProps) {
  if (!value) return null;

  const warna = PETA[value] ?? { warna: MODERN.textMuted, latar: MODERN.surfaceMuted };
  const teks = prefix ? `${prefix}: ${value}` : value;

  return (
    <Box
      component="span"
      data-testid="modern-status-chip"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 10px',
        borderRadius: `${MODERN_RADIUS.chip}px`,
        background: warna.latar,
        color: warna.warna,
        border: `1px solid ${warna.warna}22`,
        fontSize: '0.75rem',
        fontWeight: 600,
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
      }}
    >
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: warna.warna,
          flexShrink: 0,
        }}
      />
      {teks}
    </Box>
  );
}
