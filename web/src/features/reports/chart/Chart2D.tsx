import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import {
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
  Area,
  AreaChart,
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

/**
 * Chart 2D Report Center — recharts.
 *
 * Semua chart memakai METRIK UTAMA saja (satu nilai per kategori), sesuai
 * kontrak spec R26 §6.7. Client tak menghitung ulang metrik — angka
 * datang dari server.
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
  tinggi = 300,
  labelSumbu,
}: {
  data: { label: string; nilai: number }[];
  jenis: JenisChart;
  warna?: string;
  format: (nilai: number) => string;
  tinggi?: number;
  labelSumbu?: string;
}) {
  /** Palet untuk multi-warna (donut/treemap). */
  const palet = useMemo(
    () => [
      MODERN.primary,
      MODERN.teal,
      MODERN.violet,
      MODERN.warning,
      MODERN.success,
      MODERN.info,
    ],
    [],
  );

  if (data.length === 0) return null;

  const sumbu = {
    stroke: MODERN.textMuted,
    fontSize: 11,
    tickLine: false,
    axisLine: false,
  };

  const isiTooltip = ({
    active,
    payload,
  }: TooltipContentProps) => {
    if (!active || !payload?.length) return null;
    const item = payload[0];
    return (
      <Box
        sx={{
          background: MODERN.text,
          color: '#fff',
          borderRadius: '6px',
          px: '8px',
          py: '4px',
          fontSize: 12,
        }}
      >
        <strong>{item.name ?? ''}</strong>: {format(Number(item.value ?? 0))}
      </Box>
    );
  };

  // ── Bar / kolom ───────────────────────────────────────────────────────────
  if (jenis === 'bar') {
    return (
      <ResponsiveContainer width="100%" height={tinggi}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={MODERN.border} vertical={false} />
          <XAxis dataKey="label" {...sumbu} interval={0} angle={-20} textAnchor="end" height={60} />
          <YAxis {...sumbu} width={48} />
          <Tooltip content={isiTooltip} />
          <Bar dataKey="nilai" name={labelSumbu ?? 'nilai'} fill={warna} radius={[4, 4, 0, 0]}>
            {data.map((item) => (
              <Cell key={item.label} fill={warna} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  // ── Line ──────────────────────────────────────────────────────────────────
  if (jenis === 'line') {
    return (
      <ResponsiveContainer width="100%" height={tinggi}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={MODERN.border} vertical={false} />
          <XAxis dataKey="label" {...sumbu} interval={0} angle={-20} textAnchor="end" height={60} />
          <YAxis {...sumbu} width={48} />
          <Tooltip content={isiTooltip} />
          <Line
            type="monotone"
            dataKey="nilai"
            name={labelSumbu ?? 'nilai'}
            stroke={warna}
            strokeWidth={2}
            dot={{ r: 3, fill: warna }}
          />
        </LineChart>
      </ResponsiveContainer>
    );
  }

  // ── Area ──────────────────────────────────────────────────────────────────
  if (jenis === 'area') {
    return (
      <ResponsiveContainer width="100%" height={tinggi}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={MODERN.border} vertical={false} />
          <XAxis dataKey="label" {...sumbu} interval={0} angle={-20} textAnchor="end" height={60} />
          <YAxis {...sumbu} width={48} />
          <Tooltip content={isiTooltip} />
          <Area
            type="monotone"
            dataKey="nilai"
            name={labelSumbu ?? 'nilai'}
            stroke={warna}
            fill={`${warna}33`}
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  // ── Donut ─────────────────────────────────────────────────────────────────
  if (jenis === 'donut') {
    const total = data.reduce((acc, item) => acc + item.nilai, 0);
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
        <Box sx={{ width: 200, height: tinggi, flexShrink: 0, position: 'relative' }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="nilai"
                nameKey="label"
                innerRadius={55}
                outerRadius={88}
                paddingAngle={1.5}
                stroke={MODERN.surface}
                strokeWidth={2}
              >
                {data.map((item, index) => (
                  <Cell key={item.label} fill={palet[index % palet.length]} />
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
                sx={{ fontSize: 20, fontWeight: 700, color: MODERN.text, lineHeight: 1 }}
              >
                {format(total)}
              </Typography>
            </Box>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0, flex: 1 }}>
          {data.map((item, index) => (
            <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Box
                sx={{
                  width: 10,
                  height: 10,
                  borderRadius: '3px',
                  background: palet[index % palet.length],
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
                }}
              >
                {format(item.nilai)}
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
      <ResponsiveContainer width="100%" height={tinggi}>
        <Treemap
          data={data}
          dataKey="nilai"
          nameKey="label"
          stroke={MODERN.surface}
          isAnimationActive={false}
        >
          {data.map((item, index) => (
            <Cell key={item.label} fill={palet[index % palet.length]} />
          ))}
          <Tooltip content={isiTooltip} />
        </Treemap>
      </ResponsiveContainer>
    );
  }

  // ── Funnel ────────────────────────────────────────────────────────────────
  if (jenis === 'funnel') {
    return (
      <ResponsiveContainer width="100%" height={tinggi}>
        <FunnelChart>
          <Tooltip content={isiTooltip} />
          <Funnel dataKey="nilai" nameKey="label" isAnimationActive={false}>
            {data.map((item, index) => (
              <Cell key={item.label} fill={palet[index % palet.length]} />
            ))}
            <LabelList position="right" fill={MODERN.text} stroke="none" dataKey="label" />
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    );
  }

  return null;
}
