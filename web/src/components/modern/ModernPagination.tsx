import { Box, IconButton, MenuItem, TextField, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';

/**
 * Paginasi tabel modern R11 — info rentang baris, tombol halaman,
 * dan pemilih baris-per-halaman. Menggantikan `LegacyPagination`
 * hanya di dalam halaman redesign.
 */

/** Props ModernPagination. */
export interface ModernPaginationProps {
  /** Halaman aktif (1-based). */
  page: number;
  /** Jumlah baris per halaman. */
  limit: number;
  /** Jumlah total baris. */
  total: number;
  /** Ubah halaman. */
  onPageChange: (page: number) => void;
  /** Ubah baris per halaman. */
  onLimitChange: (limit: number) => void;
  /** Opsi baris per halaman. */
  limitOptions?: number[];
  /** Kata benda untuk ringkasan, mis. `siswa` → "dari 97 siswa". */
  itemLabel?: string;
}

/**
 * Paginasi tabel modern.
 *
 * @param props Props ModernPagination.
 */
export function ModernPagination({
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
  limitOptions = [10, 25, 50, 100],
  itemLabel = '',
}: ModernPaginationProps) {
  const pages = Math.max(1, Math.ceil(total / limit));
  const dari = total === 0 ? 0 : (page - 1) * limit + 1;
  const sampai = Math.min(page * limit, total);
  const opsi = limitOptions.includes(limit) ? limitOptions : [limit, ...limitOptions];

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '12px',
        px: '16px',
        py: '10px',
        borderTop: `1px solid ${MODERN.border}`,
        background: MODERN.surface,
      }}
    >
      <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
        Menampilkan {dari}–{sampai} dari {total}
        {itemLabel ? ` ${itemLabel}` : ''}
      </Typography>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', ml: 'auto' }}>
        <TextField
          select
          size="small"
          label="Baris"
          value={limit}
          onChange={(event) => onLimitChange(Number(event.target.value))}
          sx={{ minWidth: 96 }}
        >
          {opsi.map((value) => (
            <MenuItem key={value} value={value}>
              {value}
            </MenuItem>
          ))}
        </TextField>

        <IconButton
          size="small"
          aria-label="Halaman sebelumnya"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          sx={{ border: `1px solid ${MODERN.border}`, borderRadius: '6px' }}
        >
          <span className="material-icons" style={{ fontSize: 18 }}>
            chevron_left
          </span>
        </IconButton>

        <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
          Halaman {page} dari {pages}
        </Typography>

        <IconButton
          size="small"
          aria-label="Halaman berikutnya"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
          sx={{ border: `1px solid ${MODERN.border}`, borderRadius: '6px' }}
        >
          <span className="material-icons" style={{ fontSize: 18 }}>
            chevron_right
          </span>
        </IconButton>
      </Box>
    </Box>
  );
}
