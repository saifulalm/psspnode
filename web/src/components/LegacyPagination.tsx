import { Box, Button, MenuItem, Select, TextField } from '@mui/material';
import { LEGACY } from '../theme/legacyTokens';

/**
 * Paginasi legacy.
 *
 * Replika `libs/Pagination.php`:
 * - teks "Records : X of Y" dengan `X = min(page * limit, total)`,
 * - select "Page : N of M" + input "Limit" **hanya** tampil bila
 *   `numofpages > 1`,
 * - tombol first/prev/next/last juga hanya tampil bila `numofpages > 1`,
 * - rentang nomor halaman yang ditampilkan = 5 (`pager_link_range`).
 */

/** Props LegacyPagination. */
export interface LegacyPaginationProps {
  /** Halaman aktif (1-based). */
  page: number;
  /** Jumlah baris per halaman. */
  limit: number;
  /** Total baris di seluruh hasil query. */
  total: number;
  /** Pindah halaman. */
  onPageChange: (page: number) => void;
  /** Ubah jumlah baris per halaman. */
  onLimitChange: (limit: number) => void;
}

/** Jumlah nomor halaman yang terlihat sekaligus (`pager_link_range`). */
const VISIBLE_PAGES = 5;

/**
 * Hitung rentang nomor halaman — algoritma disalin dari `libs/Pagination.php`.
 *
 * @param page Halaman aktif.
 * @param numOfPages Jumlah halaman total.
 */
function hitungRentang(page: number, numOfPages: number): { min: number; max: number } {
  const rangeMin =
    VISIBLE_PAGES % 2 === 0 ? VISIBLE_PAGES / 2 - 1 : (VISIBLE_PAGES - 1) / 2;
  const rangeMax = VISIBLE_PAGES % 2 === 0 ? rangeMin + 1 : rangeMin;

  let pageMin = page - rangeMin;
  let pageMax = page + rangeMax;

  pageMin = pageMin < 1 ? 1 : pageMin;
  pageMax = pageMax < pageMin + VISIBLE_PAGES - 1 ? pageMin + VISIBLE_PAGES - 1 : pageMax;

  if (pageMax > numOfPages) {
    pageMin = pageMin > 1 ? numOfPages - VISIBLE_PAGES + 1 : 1;
    pageMax = numOfPages;
  }
  pageMin = pageMin < 1 ? 1 : pageMin;

  return { min: pageMin, max: pageMax };
}

/**
 * Paginasi gaya legacy.
 *
 * @param props Props LegacyPagination.
 */
export function LegacyPagination({
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
}: LegacyPaginationProps) {
  const numOfPages = Math.ceil(total / limit);
  const recordPosition = Math.min(page * limit, total);
  const { min: pageMin, max: pageMax } = hitungRentang(page, numOfPages);

  /** Ganti nilai limit — hanya bila minimal 1. */
  function ubahLimit(nilai: string) {
    const angka = parseInt(nilai, 10);
    if (!Number.isNaN(angka) && angka >= 1) onLimitChange(angka);
  }

  return (
    <Box
      className="border-top mt-2"
      sx={{
        borderTop: `1px solid ${LEGACY.border}`,
        mt: '8px',
        pt: '16px',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '16px',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
        <small className="text-primary" style={{ color: LEGACY.primary }}>
          Records :{' '}
          <b className="record-position" style={{ fontWeight: 700 }}>
            {recordPosition}
          </b>{' '}
          of{' '}
          <b className="total-records" style={{ fontWeight: 700 }}>
            {total}
          </b>
        </small>

        {numOfPages > 1 ? (
          <>
            <small className="text-primary" style={{ color: LEGACY.primary }}>
              | Page :
            </small>
            <Select
              size="small"
              variant="outlined"
              value={page}
              onChange={(event) => onPageChange(Number(event.target.value))}
              inputProps={{ 'aria-label': 'Page' }}
              sx={{ width: 70, height: 30, fontSize: '0.875rem' }}
            >
              {Array.from({ length: numOfPages }, (_, index) => index + 1).map((nomor) => (
                <MenuItem key={nomor} value={nomor}>
                  {nomor}
                </MenuItem>
              ))}
            </Select>
            <small className="text-primary" style={{ color: LEGACY.primary }}>
              of{' '}
              <b className="total-page" style={{ fontWeight: 700 }}>
                {numOfPages}
              </b>
            </small>

            <small className="text-muted" style={{ color: LEGACY.bodyTextMuted }}>
              | Limit
            </small>
            <TextField
              type="number"
              size="small"
              value={limit}
              onChange={(event) => ubahLimit(event.target.value)}
              inputProps={{ 'aria-label': 'Limit', min: 1, step: 1 }}
              sx={{ width: 80 }}
            />
          </>
        ) : null}
      </Box>

      {numOfPages > 1 ? (
        <Box
          component="ul"
          className="pagination pagination-sm"
          sx={{ display: 'flex', listStyle: 'none', m: 0, p: 0, gap: '4px' }}
        >
          <Box component="li" sx={{ listStyle: 'none' }}>
            <Button
              size="small"
              className="page-link"
              aria-label="Halaman pertama"
              disabled={page === 1}
              onClick={() => onPageChange(1)}
              sx={gayaTombol}
            >
              <span className="material-icons" style={{ fontSize: 15 }}>
                first_page
              </span>
            </Button>
          </Box>

          <Box component="li" sx={{ listStyle: 'none' }}>
            <Button
              size="small"
              className="page-link"
              aria-label="Halaman sebelumnya"
              disabled={page === 1}
              onClick={() => onPageChange(page - 1)}
              sx={gayaTombol}
            >
              <span className="material-icons" style={{ fontSize: 15 }}>
                arrow_back
              </span>
            </Button>
          </Box>

          {Array.from({ length: pageMax - pageMin + 1 }, (_, index) => pageMin + index).map(
            (nomor) => (
              <Box component="li" key={nomor} sx={{ listStyle: 'none' }}>
                <Button
                  size="small"
                  className="page-link"
                  aria-label={String(nomor)}
                  aria-current={nomor === page ? 'page' : undefined}
                  onClick={() => onPageChange(nomor)}
                  sx={{
                    ...gayaTombol,
                    ...(nomor === page
                      ? {
                          background: LEGACY.primary,
                          color: '#fff',
                          borderColor: LEGACY.primary,
                        }
                      : {}),
                  }}
                >
                  {nomor}
                </Button>
              </Box>
            ),
          )}

          <Box component="li" sx={{ listStyle: 'none' }}>
            <Button
              size="small"
              className="page-link"
              aria-label="Halaman berikutnya"
              disabled={page >= numOfPages}
              onClick={() => onPageChange(page + 1)}
              sx={gayaTombol}
            >
              <span className="material-icons" style={{ fontSize: 15 }}>
                arrow_forward
              </span>
            </Button>
          </Box>

          <Box component="li" sx={{ listStyle: 'none' }}>
            <Button
              size="small"
              className="page-link"
              aria-label="Halaman terakhir"
              disabled={page >= numOfPages}
              onClick={() => onPageChange(numOfPages)}
              sx={gayaTombol}
            >
              <span className="material-icons" style={{ fontSize: 15 }}>
                last_page
              </span>
            </Button>
          </Box>
        </Box>
      ) : null}
    </Box>
  );
}

/** Gaya tombol halaman — meniru `.page-link` Bootstrap 4. */
const gayaTombol = {
  minWidth: 32,
  height: 24,
  padding: '2px 6px',
  border: `1px solid ${LEGACY.border}`,
  borderRadius: '3px',
  background: '#fff',
  color: LEGACY.primary,
  fontSize: '0.875rem',
  lineHeight: 1.5,
} as const;
