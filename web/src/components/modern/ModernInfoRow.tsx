import { Box, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';

/**
 * Baris label–nilai modern R12 — dipakai di dalam kartu section pada
 * drawer profil beasiswa.
 *
 * Menggantikan layout `dl/dt/dd` legacy: nilai null/kosong tetap ditampilkan
 * sebagai "—" supaya baris tidak terlihat "kosong" (menyembunyikan
 * field membuat pengguna mengira data tidak pernah diisi).
 */

/** Props ModernInfoRow. */
export interface ModernInfoRowProps {
  /** Label field. */
  label: string;
  /** Nilai field (string/number/null). */
  value: string | number | null | undefined;
  /** Lebar kolom label (px). */
  labelWidth?: number;
  /** Catatan asal nilai opsional (mis. "dari data beasiswa"). */
  hint?: string | null;
}

/**
 * Format nilai tampilan: null/kosong → "—".
 *
 * @param nilai Nilai mentah.
 */
function tampil(nilai: string | number | null | undefined): string {
  if (nilai === null || nilai === undefined || nilai === '') {
    return '—';
  }
  return String(nilai);
}

/**
 * Baris label–nilai.
 *
 * @param props Props baris.
 */
export function ModernInfoRow({ label, value, labelWidth = 132, hint }: ModernInfoRowProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        // Lebar label dikecilkan di layar sempit supaya kolom nilai tetap
        // punya ruang — grid 2 kolom yang terlalu lebar membuat nilai
        // terpotong di HP.
        gridTemplateColumns: { xs: '104px 1fr', sm: `${labelWidth}px 1fr` },
        gap: '10px',
        alignItems: 'start',
        py: '7px',
        borderBottom: `1px solid ${MODERN.rowDivider}`,
      }}
    >
      <Typography component="dt" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, lineHeight: 1.5 }}>
        {label}
      </Typography>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="dd"
          sx={{ m: 0, fontSize: '0.8125rem', color: MODERN.text, wordBreak: 'break-word', lineHeight: 1.5 }}
        >
          {tampil(value)}
        </Typography>
        {hint ? (
          <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, lineHeight: 1.4 }}>
            {hint}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}
