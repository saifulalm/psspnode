import { Box } from '@mui/material';
import { LEGACY } from '../../../theme/legacyTokens';
import type { ChartDatum } from './chartData';

/**
 * Donut chart sebaran per status — SVG murni.
 *
 * Busur digambar sebagai path SVG (arc), bukan library chart.
 */

/** Props StatusDonutChart. */
export interface StatusDonutChartProps {
  /** Data yang sudah dihitung lewat `buildDonutChart`. */
  data: ChartDatum[];
}

/** Radius luar donut. */
const RADIAS = 54;
/** Radius dalam donut (lubang). */
const RADIAS_TENGAH = 30;
/** Titik pusat donut di dalam viewBox 140×140. */
const PUSAT = 70;

/**
 * Donut chart sebaran per status.
 *
 * @param props Props komponen.
 */
export function StatusDonutChart({ data }: StatusDonutChartProps) {
  if (data.length === 0) {
    return (
      <Box sx={{ p: 2, textAlign: 'center', color: LEGACY.bodyTextMuted }}>
        Tidak ada data untuk ditampilkan
      </Box>
    );
  }

  const total = data.reduce((s, d) => s + d.value, 0);

  // Busur digambar sebagai path: M x1,y1 A rx,ry 0 largeArc,1 x2,y2
  let sudutMulai = -Math.PI / 2;
  const busur = data.map((d) => {
    const proporsi = total > 0 ? d.value / total : 0;
    const sudutAkhir = sudutMulai + proporsi * Math.PI * 2;
    const x1 = PUSAT + RADIAS * Math.cos(sudutMulai);
    const y1 = PUSAT + RADIAS * Math.sin(sudutMulai);
    const x2 = PUSAT + RADIAS * Math.cos(sudutAkhir);
    const y2 = PUSAT + RADIAS * Math.sin(sudutAkhir);
    const besarArc = proporsi > 0.5 ? 1 : 0;
    const path = `M ${x1} ${y1} A ${RADIAS} ${RADIAS} 0 ${besarArc} 1 ${x2} ${y2}`;
    sudutMulai = sudutAkhir;

    return { label: d.label, value: d.value, color: d.color, path };
  });

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
      <svg
        role="img"
        aria-label="Sebaran beasiswa per status siswa"
        width="140"
        height="140"
      >
        {busur.map((b) => (
          <path
            key={b.label}
            d={b.path}
            fill="none"
            stroke={b.color}
            strokeWidth={RADIAS - RADIAS_TENGAH}
          />
        ))}
      </svg>
      <Box>
        {busur.map((b) => (
          <Box key={b.label} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: b.color,
                display: 'inline-block',
              }}
            />
            {/* Label & nilai dipisah ke elemen sendiri supaya label status
                bisa dicari lewat Accessible query (mis. `getByText('Aktif')`). */}
            <span style={{ fontSize: '0.875rem', color: LEGACY.bodyText }}>{b.label}</span>
            <span style={{ fontSize: '0.875rem', color: LEGACY.bodyTextMuted }}>{b.value}</span>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
