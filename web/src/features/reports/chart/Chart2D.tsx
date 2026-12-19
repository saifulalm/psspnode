import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Funnel,
  FunnelChart,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  type TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';
import { MODERN } from '../../../theme/modernTokens';
import type { JenisChart } from '../reportData';
import {
  CangkangChart,
  GAYA_GRID,
  GAYA_SUMBU,
  TooltipChart,
  warnaKategori,
} from './chartKit';

/**
 * Chart 2D Report Center — recharts.
 *
 * Semua chart memakai METRIK UTAMA saja (satu nilai per kategori), sesuai
 * kontrak spec R26 §6.7. Client tak menghitung ulang metrik — angka
 * datang dari server.
 *
 * R30 — redesign presentasi:
 * - Sumbu & grid konsisten (lihat `chartKit.tsx`).
 * - Tooltip kartu putih + porsi terhadap total yang ditampilkan.
 * - Label sumbu X dipangkas supaya chart padat tetap terbaca.
 * - Bar/Area memakai gradasi halus;Donut menampilkan total di tengah
 *   dengan label; Treemap & Funnel memakai palet bersama.
 *
 * @param data       Data kategori (label + nilai).
 * @param jenis      Jenis chart yang dipilih.
 * @param warna      Warna utama baris/garis.
 * @param format     Pemformat angka.
 * @param tinggi    Tinggi area chart (px).
 * @param labelSumbu Label sumbu Y.
 */
export function Chart2D({
  data,
  jenis,
  warna = MODERN.primary,
  format,
  tinggi = 320,
  labelSumbu,
}: {
  data: { label: string; nilai: number }[];
  jenis: JenisChart;
  warna?: string;
  format: (nilai: number) => string;
  tinggi?: number;
  labelSumbu?: string;
}) {
  /** Total yang sedang ditampilkan — dipakai untuk porsi pada tooltip. */
  const total = useMemo(
    () => data.reduce((acc, item) => acc + item.nilai, 0),
    [data],
  );

  if (data.length === 0) return null;

  /** Margin & gaya sumbu X — label dipangkas supaya tidak bertabrakan. */
  const sumbuX = {
    ...GAYA_SUMBU,
    interval: 0,
    angle: data.some((item) => item.label.length > 10) ? -18 : 0,
    textAnchor: data.some((item) => item.label.length > 10) ? ('end' as const) : ('middle' as const),
    height: data.some((item) => item.label.length > 10) ? 56 : 30,
    tickFormatter: (value: string) =>
      value.length > 16 ? `${value.slice(0, 15)}…` : value,
  };

  /** Isi tooltip recharts → tooltip kartu. */
  const isiTooltip = ({
    active,
    payload,
    label,
  }: TooltipContentProps) => (
    <TooltipChart
      active={active}
      payload={payload}
      label={label}
      format={format}
      labelSeri={labelSumbu}
      total={total}
    />
  );

  // ── Bar / kolom ───────────────────────────────────────────────────────────
  if (jenis === 'bar') {
    return (
      <CangkangChart tinggi={tinggi}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 12, bottom: 4, left: 0 }}>
            <defs>
              <linearGradient id="grad-bar" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={warna} stopOpacity={0.95} />
                <stop offset="100%" stopColor={warna} stopOpacity={0.55} />
              </linearGradient>
            </defs>
            <CartesianGrid {...GAYA_GRID} />
            <XAxis dataKey="label" {...sumbuX} />
            <YAxis {...GAYA_SUMBU} width={52} tickFormatter={(v: number) => format(v)} />
            <Tooltip content={isiTooltip} cursor={{ fill: 'rgba(15,23,42,0.04)' }} />
            <Bar
              dataKey="nilai"
              name={labelSumbu ?? 'nilai'}
              fill="url(#grad-bar)"
              radius={[6, 6, 2, 2]}
              maxBarSize={44}
              animationDuration={520}
            >
              {data.map((item) => (
                <Cell key={item.label} fill="url(#grad-bar)" />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CangkangChart>
    );
  }

  // ── Line ──────────────────────────────────────────────────────────────────
  if (jenis === 'line') {
    return (
      <CangkangChart tinggi={tinggi}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid {...GAYA_GRID} />
            <XAxis dataKey="label" {...sumbuX} />
            <YAxis {...GAYA_SUMBU} width={52} tickFormatter={(v: number) => format(v)} />
            <Tooltip content={isiTooltip} cursor={{ stroke: MODERN.border, strokeWidth: 1 }} />
            <Line
              type="monotone"
              dataKey="nilai"
              name={labelSumbu ?? 'nilai'}
              stroke={warna}
              strokeWidth={2.4}
              dot={{ r: 3.4, fill: warna, stroke: MODERN.surface, strokeWidth: 1.6 }}
              activeDot={{ r: 5.4, fill: warna, stroke: MODERN.surface, strokeWidth: 2 }}
              animationDuration={520}
            />
          </LineChart>
        </ResponsiveContainer>
      </CangkangChart>
    );
  }

  // ── Area ──────────────────────────────────────────────────────────────────
  if (jenis === 'area') {
    return (
      <CangkangChart tinggi={tinggi}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 16, right: 16, bottom: 4, left: 0 }}>
            <defs>
              <linearGradient id="grad-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={warna} stopOpacity={0.42} />
                <stop offset="100%" stopColor={warna} stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid {...GAYA_GRID} />
            <XAxis dataKey="label" {...sumbuX} />
            <YAxis {...GAYA_SUMBU} width={52} tickFormatter={(v: number) => format(v)} />
            <Tooltip content={isiTooltip} cursor={{ stroke: MODERN.border, strokeWidth: 1 }} />
            <Area
              type="monotone"
              dataKey="nilai"
              name={labelSumbu ?? 'nilai'}
              stroke={warna}
              strokeWidth={2.2}
              fill="url(#grad-area)"
              dot={false}
              activeDot={{ r: 4.6, fill: warna, stroke: MODERN.surface, strokeWidth: 2 }}
              animationDuration={520}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CangkangChart>
    );
  }

  // ── Donut ─────────────────────────────────────────────────────────────────
  if (jenis === 'donut') {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'stretch',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <Box
          sx={{
            width: 240,
            height: tinggi,
            flexShrink: 0,
            position: 'relative',
            background: MODERN.surfaceMuted,
            border: `1px solid ${MODERN.border}`,
            borderRadius: '10px',
            overflow: 'hidden',
          }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="nilai"
                nameKey="label"
                innerRadius="58%"
                outerRadius="86%"
                paddingAngle={1.6}
                stroke={MODERN.surface}
                strokeWidth={2}
                animationDuration={520}
              >
                {data.map((item, index) => (
                  <Cell key={item.label} fill={warnaKategori(index)} />
                ))}
              </Pie>
              <Tooltip content={isiTooltip} />
              <Legend verticalAlign="bottom" height={0} content={() => null} />
            </PieChart>
          </ResponsiveContainer>
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              pointerEvents: 'none',
            }}
          >
            <Box sx={{ textAlign: 'center' }}>
              <Typography
                sx={{
                  fontSize: 21,
                  fontWeight: 700,
                  color: MODERN.text,
                  lineHeight: 1.1,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {format(total)}
              </Typography>
              <Typography sx={{ fontSize: 10.5, color: MODERN.textMuted }}>
                {labelSumbu ?? ''}
              </Typography>
            </Box>
          </Box>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            minWidth: 0,
            flex: '1 1 220px',
            maxHeight: tinggi,
            overflowY: 'auto',
            pr: '4px',
          }}
        >
          {data.map((item, index) => (
            <Box
              key={item.label}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                py: '3px',
                borderBottom: `1px solid ${MODERN.rowDivider}`,
              }}
            >
              <Box
                aria-hidden="true"
                sx={{
                  width: 10,
                  height: 10,
                  borderRadius: '3px',
                  background: warnaKategori(index),
                  flexShrink: 0,
                }}
              />
              <Typography
                sx={{
                  fontSize: 12,
                  color: MODERN.text,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={item.label}
              >
                {item.label}
              </Typography>
              <Typography
                sx={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: MODERN.text,
                  ml: 'auto',
                  fontVariantNumeric: 'tabular-nums',
                  flexShrink: 0,
                }}
              >
                {format(item.nilai)}
              </Typography>
              <Typography
                sx={{
                  fontSize: 11,
                  color: MODERN.textMuted,
                  width: 46,
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                  flexShrink: 0,
                }}
              >
                {total > 0 ? `${((item.nilai / total) * 100).toFixed(1)}%` : '—'}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    );
  }

  // ── Treemap ───────────────────────────────────────────────────────────────
  if (jenis === 'treemap') {
    return (
      <CangkangChart tinggi={tinggi}>
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={data}
            dataKey="nilai"
            nameKey="label"
            stroke={MODERN.surface}
            isAnimationActive={false}
            content={({ x, y, width, height, index, name }) => (
              <g>
                <rect
                  x={x + 1}
                  y={y + 1}
                  width={Math.max(0, width - 2)}
                  height={Math.max(0, height - 2)}
                  rx={6}
                  fill={warnaKategori(index ?? 0)}
                  fillOpacity={0.9}
                  stroke={MODERN.surface}
                  strokeWidth={2}
                />
                {width > 74 && height > 34 ? (
                  <>
                    <text
                      x={x + 10}
                      y={y + 20}
                      fill="#fff"
                      fontSize={11.5}
                      fontWeight={600}
                    >
                      {String(name).length > 16
                        ? `${String(name).slice(0, 15)}…`
                        : String(name)}
                    </text>
                    <text
                      x={x + 10}
                      y={y + 36}
                      fill="#fff"
                      fontSize={11}
                      fillOpacity={0.9}
                    >
                      {format(Number(data[index ?? 0]?.nilai ?? 0))}
                    </text>
                  </>
                ) : null}
              </g>
            )}
          >
            {data.map((item, index) => (
              <Cell key={item.label} fill={warnaKategori(index)} />
            ))}
            <Tooltip content={isiTooltip} />
          </Treemap>
        </ResponsiveContainer>
      </CangkangChart>
    );
  }

  // ── Funnel ────────────────────────────────────────────────────────────────
  if (jenis === 'funnel') {
    // Data harus di `Funnel` — `FunnelChart` tak meneruskan `data` ke
    // graphical item (recharts 3). Warna per tahap ikut di data karena
    // `<Cell>` tak dipakai funnel.
    const dataFunnel = data.map((item, index) => ({
      ...item,
      fill: warnaKategori(index),
    }));

    return (
      <CangkangChart tinggi={tinggi}>
        <ResponsiveContainer width="100%" height="100%">
          <FunnelChart margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
            <Tooltip content={isiTooltip} />
            <Funnel
              data={dataFunnel}
              dataKey="nilai"
              nameKey="label"
              isAnimationActive={false}
              fillOpacity={0.92}
            >
              <LabelList
                position="right"
                fill={MODERN.text}
                stroke="none"
                dataKey="label"
                formatter={(value: unknown) => String(value)}
              />
            </Funnel>
          </FunnelChart>
        </ResponsiveContainer>
      </CangkangChart>
    );
  }

  return null;
}
