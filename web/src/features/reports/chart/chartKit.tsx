import { useMemo, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../../theme/modernTokens';

/**
 * Kit bersama untuk seluruh chart Report Center (R30).
 *
 * Semua chart (recharts, three.js, CSS) memakai palet, tipografi sumbu,
 * bentuk tooltip, dan legenda skala dari sini — supaya Report Center
 * terasa sebagai satu produk, bukan kumpulan widget yang ditempel.
 *
 * Prinsip:
 * - **Angka tak pernah dihitung ulang.** Helper di modul ini hanya
 *   membandingkan atau merapikan nilai yang sudah datang dari server
 *   (mis. porsi terhadap total *yang sedang ditampilkan*), bukan
 *   menghitung metrik pivot.
 * - Warna & tipografi memakai `modernTokens` — satu sumber kebenaran.
 */

/** Palet kategorikal — urutan warna stabil antar chart. */
export const PALET_CHART = [
  MODERN.primary,
  MODERN.teal,
  MODERN.violet,
  MODERN.warning,
  MODERN.success,
  MODERN.info,
  '#DB2777',
  '#9333EA',
  '#059669',
  '#EA580C',
  '#0891B2',
  '#4F46E5',
] as const;

/**
 * Warna kategorikal untuk indeks tertentu (dileparkan palet bila habis).
 *
 * @param index Indeks kategori.
 */
export function warnaKategori(index: number): string {
  return PALET_CHART[index % PALET_CHART.length];
}

/**
 * Gaya sumbu & grid — dipakai seluruh chart recharts.
 *
 * Garis sumbu dihilangkan; hanya garis bantu horizontal yang tampil,
 * linewidth tipis. Tick label 11px warna muted.
 */
export const GAYA_SUMBU = {
  stroke: MODERN.textMuted,
  fontSize: 11,
  tickLine: false,
  axisLine: false,
  tick: { fill: MODERN.textMuted },
} as const;

/** Garis bantu (grid) horizontal saja — vertikal menambah kesibukan. */
export const GAYA_GRID = {
  strokeDasharray: '3 3',
  stroke: MODERN.border,
  vertical: false,
} as const;

/** Isi tooltip (payload recharts). */
export interface ItemTooltip {
  name?: string | number;
  /** Nilai bisa array (recharts mengizinkan seri multi-dimensi). */
  value?: unknown;
  color?: string;
}

/** Props tooltip kustom. */
export interface PropsTooltipChart {
  active?: boolean;
  payload?: readonly ItemTooltip[];
  label?: string | number;
  /** Pemformat angka. */
  format: (nilai: number) => string;
  /** Label metrik (dipakai sebagai nama seri). */
  labelSeri?: string;
  /** Total yang ditampilkan — untuk menghitung porsi presentasi. */
  total?: number;
  /** Label untuk baris porsi (mis. "dari total"). */
  labelPorsi?: string;
}

/**
 * Tooltip modern — kartu putih dengan bayangan, bukan kotak gelap.
 *
 * Menampilkan label kategori, nilai metrik, dan porsi terhadap total
 * yang sedang ditampilkan.
 *
 * @param props Props tooltip.
 */
export function TooltipChart(props: PropsTooltipChart) {
  const { active, payload, label, format, labelSeri, total, labelPorsi } = props;
  if (!active || !payload || payload.length === 0) return null;

  const item = payload[0];
  const angka = Number(item.value ?? 0);
  const teksLabel = label !== undefined && label !== '' ? String(label) : String(item.name ?? '');
  const persen = total && total > 0 ? (angka / total) * 100 : null;

  return (
    <Box
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.control}px`,
        boxShadow: MODERN_SHADOW.md,
        px: '10px',
        py: '7px',
        minWidth: 132,
        maxWidth: 260,
      }}
    >
      <Typography
        component="p"
        sx={{
          fontSize: 11.5,
          fontWeight: 600,
          color: MODERN.text,
          lineHeight: 1.35,
          mb: '2px',
          wordBreak: 'break-word',
        }}
      >
        {teksLabel}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
        <Box
          aria-hidden="true"
          sx={{
            width: 8,
            height: 8,
            borderRadius: '2px',
            background: item.color ?? MODERN.primary,
            flexShrink: 0,
          }}
        />
        <Typography
          component="span"
          sx={{
            fontSize: 13,
            fontWeight: 700,
            color: MODERN.text,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {format(angka)}
        </Typography>
        {labelSeri ? (
          <Typography component="span" sx={{ fontSize: 11, color: MODERN.textMuted }}>
            {labelSeri}
          </Typography>
        ) : null}
      </Box>
      {persen !== null ? (
        <Typography
          component="p"
          sx={{ fontSize: 10.5, color: MODERN.textMuted, mt: '2px' }}
        >
          {`${persen.toFixed(1)}% ${labelPorsi ?? 'dari total'}`}
        </Typography>
      ) : null}
    </Box>
  );
}

/**
 * Legenda skala warna untuk heatmap & peta.
 *
 * Menampilkan gradien dari nilai terendah ke tertinggi beserta label
 * angka — supaya pembaca tahu arti warna, bukan menebak.
 *
 * @param props Props legenda.
 */
export function LegendaSkala({
  minimum,
  maximum,
  warna,
  label,
  format,
}: {
  minimum: number;
  maximum: number;
  /** Fungsi memetakan nilai → warna. */
  warna: (nilai: number) => string;
  label: string;
  format: (nilai: number) => string;
}) {
  const langkah = useMemo(() => {
    const total = maximum - minimum;
    if (total <= 0) return [minimum, maximum];
    return Array.from({ length: 5 }, (_, index) => minimum + (total * index) / 4);
  }, [minimum, maximum]);

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
      <Typography
        component="span"
        sx={{ fontSize: 10.5, color: MODERN.textMuted, whiteSpace: 'nowrap' }}
      >
        {label}
      </Typography>
      <Box
        aria-hidden="true"
        sx={{
          display: 'flex',
          height: 8,
          width: 108,
          borderRadius: `${MODERN_RADIUS.chip}px`,
          overflow: 'hidden',
          border: `1px solid ${MODERN.border}`,
          flexShrink: 0,
        }}
      >
        {langkah.map((nilai, index) => (
          <Box key={index} sx={{ flex: 1, background: warna(nilai) }} />
        ))}
      </Box>
      <Typography
        component="span"
        sx={{
          fontSize: 10.5,
          color: MODERN.textMuted,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        }}
      >
        {`${format(minimum)} → ${format(maximum)}`}
      </Typography>
    </Box>
  );
}

/**
 * Cangkang chart — latar, border, dan tinggi standar.
 *
 * @param props Props cangkang.
 */
export function CangkangChart({
  children,
  tinggi = 320,
  minimal = false,
}: {
  children: ReactNode;
  tinggi?: number;
  /** Tanpa latar (untuk peta yang sudah punya latar sendiri). */
  minimal?: boolean;
}) {
  return (
    <Box
      sx={{
        position: 'relative',
        height: tinggi,
        background: minimal ? 'transparent' : MODERN.surfaceMuted,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        overflow: 'hidden',
      }}
    >
      {children}
    </Box>
  );
}

/**
 * Strip ringkasan di atas chart — kategori teratas, nilainya, dan porsi.
 *
 * Data diambil dari payload server apa adanya; tidak ada metrik baru
 * yang dihitung. Porsi = nilai / total *yang sedang ditampilkan*.
 *
 * @param props Props strip.
 */
export function StripRingkasan({
  data,
  format,
  labelKategori,
  labelNilai,
  labelPorsi,
}: {
  /** Data kategori (label + nilai). */
  data: { label: string; nilai: number }[];
  format: (nilai: number) => string;
  labelKategori: string;
  labelNilai: string;
  labelPorsi: string;
}) {
  const ringkas = useMemo(() => {
    if (data.length === 0) return null;
    const total = data.reduce((acc, item) => acc + item.nilai, 0);
    const teratas = data.reduce((terbaik, item) =>
      item.nilai > terbaik.nilai ? item : terbaik,
    );
    return {
      total,
      teratas,
      porsi: total > 0 ? (teratas.nilai / total) * 100 : 0,
    };
  }, [data]);

  if (!ringkas) return null;

  const sel = [
    {
      label: labelKategori,
      nilai: ringkas.teratas.label,
      warna: MODERN.text,
      tabular: false,
    },
    {
      label: labelNilai,
      nilai: format(ringkas.teratas.nilai),
      warna: MODERN.text,
      tabular: true,
    },
    {
      label: labelPorsi,
      nilai: `${ringkas.porsi.toFixed(1)}%`,
      warna: MODERN.primary,
      tabular: true,
    },
  ];

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'stretch',
        gap: '10px',
        flexWrap: 'wrap',
        mb: '10px',
      }}
    >
      {sel.map((item) => (
        <Box
          key={item.label}
          sx={{
            flex: item.tabular ? '0 1 132px' : '1 1 180px',
            minWidth: 0,
            background: MODERN.surfaceMuted,
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN_RADIUS.control}px`,
            px: '10px',
            py: '7px',
          }}
        >
          <Typography
            component="p"
            sx={{ fontSize: 10.5, color: MODERN.textMuted, mb: '1px' }}
          >
            {item.label}
          </Typography>
          <Typography
            component="p"
            sx={{
              fontSize: 13,
              fontWeight: 700,
              color: item.warna,
              lineHeight: 1.3,
              fontVariantNumeric: item.tabular ? 'tabular-nums' : 'normal',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={item.nilai}
          >
            {item.nilai}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
