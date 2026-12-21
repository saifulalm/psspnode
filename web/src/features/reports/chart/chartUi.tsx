import { Box, CircularProgress, Typography } from '@mui/material';
import type { KunciTerjemah } from '../../../i18n/kamus';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import type { JenisChart } from '../reportData';

/**
 * Daftar jenis chart beserta ikon Material & kunci terjemahan.
 *
 * Dipakai switcher cepat di panel presentasi — ikon Material sudah
 * terpasang di repo, jadi tak perlu dependency ikon baru.
 */
export const JENIS_CHART_UI: {
  jenis: JenisChart;
  ikon: string;
  kunci: KunciTerjemah;
}[] = [
  /* Ikon dipilih HANYA dari nama yang ada di font `MaterialIcons-Regular`
     (Material Icons v1.011, 2016). Nama Material Symbols (`bar_chart`,
     `area_chart`, `grid_view`, `filter_alt`, `view_in_ar`,
     `insert_chart_outlined`) TIDAK ada di font ini dan dirender sebagai
     teks biasa. */
  { jenis: 'bar3d', ikon: '3d_rotation', kunci: 'laporan.chart.jenis.bar3d' },
  { jenis: 'waktu4d', ikon: 'schedule', kunci: 'laporan.chart.jenis.waktu4d' },
  { jenis: 'bar', ikon: 'insert_chart', kunci: 'laporan.chart.jenis.bar' },
  { jenis: 'line', ikon: 'show_chart', kunci: 'laporan.chart.jenis.line' },
  { jenis: 'area', ikon: 'multiline_chart', kunci: 'laporan.chart.jenis.area' },
  { jenis: 'donut', ikon: 'donut_large', kunci: 'laporan.chart.jenis.donut' },
  { jenis: 'treemap', ikon: 'view_module', kunci: 'laporan.chart.jenis.treemap' },
  { jenis: 'funnel', ikon: 'filter_list', kunci: 'laporan.chart.jenis.funnel' },
  { jenis: 'heatmap', ikon: 'grid_on', kunci: 'laporan.chart.jenis.heatmap' },
  { jenis: 'peta', ikon: 'map', kunci: 'laporan.chart.jenis.peta' },
];

/**
 * Gaya tombol segmented (dipakai switcher Tabel/Chart).
 *
 * @param aktif Apakah tombol sedang aktif.
 */
export function gayaTombolSegment(aktif: boolean) {
  return {
    display: 'inline-flex' as const,
    alignItems: 'center' as const,
    gap: '6px' as const,
    height: 30,
    px: '10px',
    border: `1px solid ${aktif ? MODERN.primary : MODERN.border}`,
    borderRadius: `${MODERN_RADIUS.control}px`,
    background: aktif ? MODERN.primaryLight : MODERN.surface,
    color: aktif ? MODERN.primary : MODERN.textMuted,
    fontSize: 12,
    fontWeight: aktif ? 700 : 500,
    cursor: 'pointer',
    transition: 'background 140ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms',
    '&:hover': { background: aktif ? MODERN.primaryLight : MODERN.hover },
    '&:focus-visible': {
      outline: `2px solid ${MODERN.primary}`,
      outlineOffset: 1,
    },
  };
}

/**
 * Placeholder chart yang elegan — dipakai saat memuat atau data kosong.
 *
 * @param props Props placeholder.
 */
export function PlaceholderChart({
  judul,
  pesan,
  memuat = false,
}: {
  judul: string;
  pesan: string;
  /** Tampilkan spinner alih-alih pesan. */
  memuat?: boolean;
}) {
  return (
    <Box
      sx={{
        height: 320,
        display: 'grid',
        placeItems: 'center',
        background: MODERN.surfaceMuted,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        textAlign: 'center',
        px: 3,
      }}
    >
      <Box>
        {memuat ? (
          <CircularProgress size={26} sx={{ display: 'block', mx: 'auto', mb: '10px' }} />
        ) : (
          <span
            className="material-icons"
            aria-hidden="true"
            style={{
              fontSize: 30,
              color: MODERN.textMuted,
              display: 'block',
              marginBottom: '6px',
            }}
          >
            insert_chart
          </span>
        )}
        <Typography
          sx={{ fontSize: 12.5, fontWeight: 600, color: MODERN.text, mb: '2px' }}
        >
          {judul}
        </Typography>
        {!memuat && pesan ? (
          <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
            {pesan}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}
