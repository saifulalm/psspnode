import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { PETA, PETA_DISPLAY_FONT, PETA_NUMERIC, PETA_RADIUS, PETA_SHADOW } from '../../theme/petaTenang';

/**
 * Komponen dasar halaman "lembar provinsi".
 *
 * Semua komponen di file ini PURE presentational — tanpa jaringan, tanpa
 * state. Halaman `LembarProvinsiPage` yang menyusunnya.
 */

/** Kartu kertas dengan garis rambut — dipakai untuk setiap panel. */
export function Panel({
  judul,
  catatan,
  aksi,
  children,
  testId,
}: {
  judul: string;
  catatan?: string;
  aksi?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{
        background: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: PETA_SHADOW.sm,
        p: { xs: 2, md: 2.5 },
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="h2"
            sx={{
              fontFamily: PETA_DISPLAY_FONT,
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: '-0.01em',
              color: PETA.text,
            }}
          >
            {judul}
          </Typography>
          {catatan ? (
            <Typography sx={{ fontSize: 12, color: PETA.muted, mt: '4px' }}>
              {catatan}
            </Typography>
          ) : null}
        </Box>
        {aksi ? <Box sx={{ flexShrink: 0 }}>{aksi}</Box> : null}
      </Box>
      {children}
    </Box>
  );
}

/** Baris sebaran (label + bar + angka) yang bisa diklik. */
export function BarisSebaran({
  label,
  total,
  porsi,
  onClick,
  aktif,
}: {
  label: string;
  total: number;
  porsi: number;
  onClick?: () => void;
  aktif?: boolean;
}) {
  const lebarPersen = Math.max(2, Math.min(100, porsi));

  return (
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={onClick ? `${label} · ${total}` : undefined}
      sx={{
        all: onClick ? 'unset' : undefined,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) 56px',
        alignItems: 'center',
        gap: '12px',
        width: '100%',
        cursor: onClick ? 'pointer' : 'default',
        borderRadius: `${PETA_RADIUS.control}px`,
        px: '8px',
        py: '6px',
        transition: 'background-color 140ms ease',
        '&:hover': onClick ? { bgcolor: PETA.hover } : undefined,
        ...(aktif ? { bgcolor: PETA.accentSoft } : {}),
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: 12.5,
            color: PETA.text,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
          title={label}
        >
          {label}
        </Typography>
        <Box
          sx={{
            mt: '4px',
            height: 6,
            borderRadius: '999px',
            background: PETA.surfaceMuted,
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              width: `${lebarPersen}%`,
              height: '100%',
              borderRadius: '999px',
              background: aktif ? PETA.accent : PETA.accentLine,
              transition: 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </Box>
      </Box>
      <Box sx={{ textAlign: 'right' }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600, color: PETA.text, ...PETA_NUMERIC }}>
          {total}
        </Typography>
        <Typography sx={{ fontSize: 11, color: PETA.faint, ...PETA_NUMERIC }}>{porsi}%</Typography>
      </Box>
    </Box>
  );
}

/** Kartu KPI kecil pada hero provinsi. */
export function KartuKpi({
  label,
  nilai,
  catatan,
}: {
  label: string;
  nilai: string;
  catatan?: string;
}) {
  return (
    <Box
      sx={{
        background: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        p: '12px',
        minWidth: 0,
      }}
    >
      <Typography
        sx={{
          fontSize: 11,
          color: PETA.faint,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          fontWeight: 600,
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          fontSize: 20,
          fontWeight: 700,
          color: PETA.text,
          lineHeight: 1.2,
          mt: '4px',
          ...PETA_NUMERIC,
        }}
      >
        {nilai}
      </Typography>
      {catatan ? (
        <Typography sx={{ fontSize: 11, color: PETA.muted, mt: '2px' }}>{catatan}</Typography>
      ) : null}
    </Box>
  );
}

/** Baris metrik kelengkapan data (label + persen + batang). */
export function BarisKelengkapan({
  label,
  persen,
  terisi,
  total,
}: {
  label: string;
  persen: number;
  terisi: number;
  total: number;
}) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 64px', gap: '12px', alignItems: 'center' }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 12.5, color: PETA.text }}>{label}</Typography>
        <Box
          sx={{
            mt: '4px',
            height: 6,
            borderRadius: '999px',
            background: PETA.surfaceMuted,
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              width: `${Math.max(2, Math.min(100, persen))}%`,
              height: '100%',
              borderRadius: '999px',
              background: persen >= 85 ? PETA.accent : persen >= 60 ? PETA.warning : PETA.danger,
            }}
          />
        </Box>
      </Box>
      <Typography
        sx={{ fontSize: 12.5, color: PETA.muted, textAlign: 'right', ...PETA_NUMERIC }}
        title={`${terisi} dari ${total}`}
      >
        {persen}%
      </Typography>
    </Box>
  );
}
