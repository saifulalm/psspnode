import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { LEGACY, LEGACY_GRADIENT } from '../theme/legacyTokens';

/**
 * Header halaman legacy.
 *
 * Replika block `div.bg-light.p-3.mb-3` pada
 * `app/views/partials/siswa/list.php`: judul `h4.record-title` di kiri,
 * input pencarian di kanan. Legacy **tidak** punya baris deskripsi.
 */

/** Props PageHeader. */
export interface PageHeaderProps {
  /** Judul halaman, mis. "Siswa". */
  title: string;
  /** Konten aksi di sisi kanan block header (mis. input search). */
  children?: ReactNode;
  /** Breadcrumb di bawah judul (opsional). */
  breadcrumbs?: ReactNode;
}

/**
 * Header halaman.
 *
 * @param props Props PageHeader.
 */
export function PageHeader({ title, children, breadcrumbs }: PageHeaderProps) {
  return (
    <Box
      className="bg-light p-3 mb-3"
      sx={{
        background: LEGACY_GRADIENT.light,
        px: '16px',
        py: '16px',
        mb: '16px',
        borderRadius: 0,
      }}
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
        <Typography
          variant="h4"
          component="h4"
          className="record-title"
          sx={{ flexGrow: 1, fontWeight: 500, color: LEGACY.primary, fontSize: '1.5rem' }}
        >
          {title}
        </Typography>
        {children ? (
          <Box sx={{ display: 'flex', gap: '8px', alignItems: 'center' }}>{children}</Box>
        ) : null}
      </Box>
      {breadcrumbs ? <Box sx={{ mt: '8px' }}>{breadcrumbs}</Box> : null}
    </Box>
  );
}
