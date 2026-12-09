import { Box, Typography } from '@mui/material';
import { LEGACY, LEGACY_SIZE } from '../../../theme/legacyTokens';
import type { ChartDatum } from './chartData';

/**
 * Bar chart horizontal sebaran per provinsi — SVG murni.
 *
 * Tanpa library chart pihak ketiga: bundle tetap ramping dan warna mengikuti
 * token Cerulean legacy.
 */

/** Props ProvinceBarChart. */
export interface ProvinceBarChartProps {
  /** Data yang sudah dihitung lewat `buildProvinceChart`. */
  data: ChartDatum[];
  /** Dipanggil saat bar diklik (untuk drill-down filter). */
  onSelect?: (label: string) => void;
  /**
   * Format nilai sebelum ditampilkan.
   *
   * Default: angka mentah (`String(value)`). Untuk nilai finansial, pakai
   * `formatRupiah` supaya label tetap ringkas ("Rp 259.000.000").
   */
  formatValue?: (value: number) => string;
}

/** Lebar area gambar SVG. */
const LEBAR = 960;
/** Tinggi tiap bar. */
const TINGGI_BAR = 28;
/** Ruang untuk label kiri. */
const LEBAR_LABEL = 110;
/** Ruang untuk nilai di kanan bar. */
const LEBAR_NILAI = 96;

/**
 * Bar chart horizontal sebaran per provinsi.
 *
 * @param props Props komponen.
 */
export function ProvinceBarChart({ data, onSelect, formatValue }: ProvinceBarChartProps) {
  if (data.length === 0) {
    return (
      <Box sx={{ p: 2, textAlign: 'center', color: LEGACY.bodyTextMuted }}>
        <Typography variant="body2">Tidak ada data untuk ditampilkan</Typography>
      </Box>
    );
  }

  const maks = data.reduce((m, d) => Math.max(m, d.value), 0);
  const tinggi = data.length * TINGGI_BAR;
  // Bar berhenti pada 88% lebar plot supaya label nilai di kanan tak
  // tertimpa bar / terpotong tepi kartu.
  const lebarBar = (LEBAR - LEBAR_LABEL - LEBAR_NILAI) * 0.88;

  return (
    <Box>
      <svg
        role="img"
        aria-label="Sebaran siswa per provinsi"
        width="100%"
        viewBox={`0 0 ${LEBAR} ${tinggi}`}
        style={{ display: 'block', overflow: 'visible', maxWidth: '100%' }}
      >
        {data.map((d, index) => {
          const panjangBar = maks > 0 ? (d.value / maks) * lebarBar : 0;
          const y = index * TINGGI_BAR;
          // Bar dengan nilai 0 tetap punya tinggi minimum supaya tetap terlihat
          // sebagai "ada datanya, tapi nol".
          const lebarTampil = panjangBar > 0 ? panjangBar : 2;

          return (
            <g
              key={d.label}
              onClick={onSelect ? () => onSelect(d.label) : undefined}
              // Bar interaktif harus bisa difokuskan & dipicu lewat keyboard
              // (Enter/Space) — `<g>` SVG tak punya perilaku button bawaan.
              role={onSelect ? 'button' : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={
                onSelect ? `${d.label}: ${formatValue ? formatValue(d.value) : d.value}` : undefined
              }
              onKeyDown={
                onSelect
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelect(d.label);
                      }
                    }
                  : undefined
              }
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
            >
              <text
                x={LEBAR_LABEL - 8}
                y={y + TINGGI_BAR / 2 + 4}
                textAnchor="end"
                fontSize="12"
                fill={LEGACY.bodyText}
              >
                {d.label}
              </text>
              <rect
                x={LEBAR_LABEL}
                y={y + 5}
                width={lebarTampil}
                height={TINGGI_BAR - 10}
                fill={d.color}
                rx={LEGACY_SIZE.radius}
              />
              <text
                x={LEBAR_LABEL + panjangBar + 6}
                y={y + TINGGI_BAR / 2 + 4}
                fontSize="12"
                fill={LEGACY.bodyTextMuted}
              >
                {formatValue ? formatValue(d.value) : d.value}
              </text>
            </g>
          );
        })}
      </svg>
    </Box>
  );
}
