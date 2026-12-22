import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../../theme/modernTokens';

/**
 * Komponen dasar halaman dashboard demografi.
 *
 * Semua komponen di file ini PURE presentational — tanpa jaringan, tanpa
 * state. Halaman `DashboardAnalisisPage` yang menyusunnya.
 */

/**
 * Panel kartu putih dengan judul + catatan.
 *
 * @param judul   Judul panel.
 * @param catatan Kalimat penjelas di bawah judul.
 * @param aksi    Kontrol di sisi kanan (mis. tombol unduh).
 * @param children Isi panel.
 */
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
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        boxShadow: MODERN_SHADOW.sm,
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
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: '-0.01em',
              color: MODERN.text,
            }}
          >
            {judul}
          </Typography>
          {catatan ? (
            <Typography sx={{ fontSize: 13, color: MODERN.textMuted, mt: '4px' }}>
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

/**
 * Kartu KPI — angka besar + label + catatan satuan.
 *
 * @param label  Nama metrik.
 * @param nilai  Angka utama (sudah diformat).
 * @param catatan Penjelasan satuan/caveat di bawah angka.
 */
export function KartuKpi({
  label,
  nilai,
  catatan,
  aksen = MODERN.primary,
  ikon,
  onClick,
}: {
  label: string;
  nilai: string;
  catatan?: string;
  aksen?: string;
  ikon?: ReactNode;
  /** Drill-down: klik kartu menggulir ke panel rinciannya. */
  onClick?: () => void;
}) {
  return (
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={onClick ? `${label} · ${nilai}` : undefined}
      sx={{
        all: onClick ? 'unset' : undefined,
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        p: '16px',
        minWidth: 0,
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'box-shadow 160ms ease, border-color 160ms ease',
        '&:hover': onClick
          ? {
              borderColor: aksen,
              boxShadow: MODERN_SHADOW.md,
            }
          : undefined,
        '&:focus-visible': onClick
          ? { outline: `2px solid ${aksen}`, outlineOffset: 2 }
          : undefined,
      }}
    >
      {ikon ? (
        <Box
          sx={{
            width: '36px',
            height: '36px',
            borderRadius: `${MODERN_RADIUS.control}px`,
            background: `${aksen}14`,
            color: aksen,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
            '& svg': { fontSize: 20 },
          }}
        >
          {ikon}
        </Box>
      ) : null}
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: 12.5,
            color: MODERN.textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            fontWeight: 600,
          }}
        >
          {label}
        </Typography>
        <Typography
          sx={{
            fontSize: 26,
            fontWeight: 700,
            color: MODERN.text,
            lineHeight: 1.15,
            mt: '2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {nilai}
        </Typography>
        {catatan ? (
          <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted, mt: '2px' }}>
            {catatan}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}

/**
 * Baris sebaran (label + bar + angka) yang bisa diklik.
 *
 * @param label  Nama kategori.
 * @param total  Jumlah pada kategori.
 * @param porsi  Persentase (0–100).
 */
export function BarisSebaran({
  label,
  total,
  porsi,
  onClick,
  aktif,
  warna = MODERN.primary,
}: {
  label: string;
  total: number;
  porsi: number;
  onClick?: () => void;
  aktif?: boolean;
  warna?: string;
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
        gridTemplateColumns: 'minmax(0, 1fr) 64px',
        alignItems: 'center',
        gap: '12px',
        width: '100%',
        cursor: onClick ? 'pointer' : 'default',
        borderRadius: `${MODERN_RADIUS.control}px`,
        px: '8px',
        py: '6px',
        transition: 'background-color 140ms ease',
        '&:hover': onClick ? { bgcolor: MODERN.hover } : undefined,
        ...(aktif ? { bgcolor: MODERN.primaryLight } : {}),
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: 13,
            color: MODERN.text,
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
            background: MODERN.surfaceMuted,
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              width: `${lebarPersen}%`,
              height: '100%',
              borderRadius: '999px',
              background: warna,
              transition: 'width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </Box>
      </Box>
      <Box sx={{ textAlign: 'right' }}>
        <Typography
          sx={{ fontSize: 13, fontWeight: 600, color: MODERN.text, fontVariantNumeric: 'tabular-nums' }}
        >
          {total}
        </Typography>
        <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted, fontVariantNumeric: 'tabular-nums' }}>
          {porsi}%
        </Typography>
      </Box>
    </Box>
  );
}

/**
 * Legenda ringkas: kotak warna + label + nilai.
 */
export function ItemLegenda({
  warna,
  label,
  nilai,
  onClick,
  aktif,
}: {
  warna: string;
  label: string;
  nilai?: string;
  onClick?: () => void;
  aktif?: boolean;
}) {
  return (
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={onClick ? `${label} · ${nilai ?? ''}` : undefined}
      aria-pressed={onClick ? Boolean(aktif) : undefined}
      sx={{
        all: onClick ? 'unset' : undefined,
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        minWidth: 0,
        width: onClick ? '100%' : undefined,
        cursor: onClick ? 'pointer' : 'default',
        borderRadius: `${MODERN_RADIUS.control}px`,
        px: onClick ? '6px' : 0,
        py: onClick ? '4px' : 0,
        transition: 'background-color 140ms ease',
        '&:hover': onClick ? { bgcolor: MODERN.hover } : undefined,
        ...(aktif ? { bgcolor: MODERN.primaryLight } : {}),
      }}
    >
      <Box
        sx={{
          width: 10,
          height: 10,
          borderRadius: '3px',
          background: warna,
          flexShrink: 0,
        }}
      />
      <Typography
        sx={{
          fontSize: 13,
          color: MODERN.text,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
        title={label}
      >
        {label}
      </Typography>
      {nilai ? (
        <Typography
          sx={{
            fontSize: 13,
            fontWeight: 600,
            color: MODERN.text,
            fontVariantNumeric: 'tabular-nums',
            ml: 'auto',
          }}
        >
          {nilai}
        </Typography>
      ) : null}
    </Box>
  );
}
