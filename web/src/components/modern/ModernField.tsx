import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';

/**
 * Field form modern R12 — label di atas input (bukan horizontal seperti
 * legacy `col-sm-4`/`col-sm-8`).
 *
 * Kenapa vertikal: pada layar HP, layout horizontal (label 33% + input 66%)
 * menyisakan ruang input yang terlalu sempit — teks menjadi terpotong dan
 * placeholder tidak terbaca. Label vertikal memberi input lebar penuh.
 *
 * Grid field memakai `repeat(auto-fit, minmax(...))` sehingga jumlah kolom
 * mengikuti lebar KONTAINER (bukan breakpoint viewport) — cards tidak pernah
 * meluber keluar area konten.
 */

/** Props ModernField. */
export interface ModernFieldProps {
  /** Id elemen input (dipakai `htmlFor`). */
  htmlFor: string;
  /** Teks label. */
  label: string;
  /** Field wajib? Tanda bintang merah ditampilkan. */
  required?: boolean;
  /** Isi kolom input. */
  children: ReactNode;
  /** Petunjuk kecil di bawah input. */
  hint?: string;
  /** Grid span — jumlah kolom yang dipakai field ini. */
  span?: 1 | 2;
}

/**
 * Field form dengan label vertikal.
 *
 * @param props Props field.
 */
export function ModernField({ htmlFor, label, required = false, children, hint, span = 1 }: ModernFieldProps) {
  return (
    <Box sx={{ gridColumn: { xs: 'span 1', sm: `span ${span}` }, minWidth: 0 }}>
      <Typography
        component="label"
        htmlFor={htmlFor}
        sx={{
          display: 'block',
          mb: '5px',
          fontSize: '0.75rem',
          fontWeight: 600,
          color: MODERN.textMuted,
          letterSpacing: '0.01em',
        }}
      >
        {label}
        {required ? (
          <span className="required-mark text-danger" style={{ color: MODERN.danger }}>
            {' '}
            *
          </span>
        ) : null}
      </Typography>

      {children}

      {hint ? (
        <Typography component="p" sx={{ mt: '4px', fontSize: '0.6875rem', color: MODERN.textMuted }}>
          {hint}
        </Typography>
      ) : null}
    </Box>
  );
}
