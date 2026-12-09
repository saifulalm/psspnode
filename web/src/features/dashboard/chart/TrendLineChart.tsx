import { Box } from '@mui/material';
import { LEGACY } from '../../../theme/legacyTokens';
import { buildYAxis, type ChartDatum } from './chartData';

/**
 * Line chart tren bulanan — SVG murni.
 *
 * R15: sebelumnya viewBox 320×140 dengan titik terkumpul di tengah — di
 * kartu selebar 853px hasilnya 90% ruang kosong. Sekarang viewBox
 * 960×260 (rasio kartu lebar penuh), sumbu-X menyebar merata, sumbu-Y
 * punya garis grid + label, dan kondisi "cuma satu bulan ada data"
 * ditandai eksplisit.
 *
 * Titik data diberi label bulan Bahasa Indonesia (dihitung di `chartData`).
 */

/** Props TrendLineChart. */
export interface TrendLineChartProps {
  /** Data yang sudah dihitung lewat `buildTrendChart`. */
  data: ChartDatum[];
}

/** Lebar area gambar SVG. */
const LEBAR = 960;
/** Tinggi area gambar SVG. */
const TINGGI = 260;
/** Ruang kiri untuk label sumbu-Y. */
const MARGIN_KIRI = 44;
/** Ruang kanan. */
const MARGIN_KANAN = 16;
/** Ruang atas. */
const MARGIN_ATAS = 16;
/** Ruang bawah untuk label bulan. */
const MARGIN_Bawah = 30;

/**
 * Line chart tren bulanan.
 *
 * @param props Props komponen.
 */
export function TrendLineChart({ data }: TrendLineChartProps) {
  if (data.length === 0) {
    return (
      <Box sx={{ p: 2, textAlign: 'center', color: LEGACY.bodyTextMuted }}>
        Tidak ada data untuk ditampilkan
      </Box>
    );
  }

  const maks = data.reduce((m, d) => Math.max(m, d.value), 0);
  const lebarPlot = LEBAR - MARGIN_KIRI - MARGIN_KANAN;
  const tinggiPlot = TINGGI - MARGIN_ATAS - MARGIN_Bawah;

  // Sumbu-Y: garis grid + label. `buildYAxis` mengembalikan indeks baris
  // (0 = paling atas); konversi ke piksel dilakukan di sini.
  const grid = buildYAxis(maks);

  // Posisi titik: sumbu-X menyebar merata; satu titik diletakkan di
  // tengah plot (tak ada garis yang bisa digambar).
  const titik = data.map((d, index) => {
    const x =
      data.length === 1
        ? MARGIN_KIRI + lebarPlot / 2
        : MARGIN_KIRI + (index / (data.length - 1)) * lebarPlot;
    const y =
      maks > 0 ? MARGIN_ATAS + (1 - d.value / maks) * tinggiPlot : MARGIN_ATAS + tinggiPlot;

    return { ...d, x, y };
  });

  const garis = titik.map((t) => `${t.x},${t.y}`).join(' ');

  // Label bulan digambar tiap N titik agar tak tumpang tindih saat data
  // banyak; titik & nilai tetap digambar semua.
  const langkahLabel =
    data.length > 1 ? Math.max(1, Math.ceil(data.length / Math.floor(lebarPlot / 64))) : 1;

  return (
    <Box>
      <svg
        role="img"
        aria-label={`Tren bulanan beasiswa, ${data.length} bulan, nilai tertinggi ${maks}`}
        width="100%"
        viewBox={`0 0 ${LEBAR} ${TINGGI}`}
        style={{ display: 'block', overflow: 'visible' }}
      >
        {/* Garis grid + label sumbu-Y. */}
        {grid.map((g) => {
          // `g.y` = indeks baris dari atas (0 = nilai terbesar).
          const y = MARGIN_ATAS + (g.y / (grid.length - 1)) * tinggiPlot;

          return (
            <g key={`grid-${g.y}`}>
              <line
                data-testid="grid-line"
                x1={MARGIN_KIRI}
                x2={LEBAR - MARGIN_KANAN}
                y1={y}
                y2={y}
                stroke={LEGACY.border}
                strokeWidth={1}
                strokeDasharray={g.y === grid.length - 1 ? undefined : '3 3'}
              />
              <text
                x={MARGIN_KIRI - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={11}
                fill={LEGACY.bodyTextMuted}
              >
                {g.nilai}
              </text>
            </g>
          );
        })}

        {/* Sumbu-Y. */}
        <line
          x1={MARGIN_KIRI}
          x2={MARGIN_KIRI}
          y1={MARGIN_ATAS}
          y2={MARGIN_ATAS + tinggiPlot}
          stroke={LEGACY.bodyTextMuted}
          strokeWidth={1}
        />

        <polyline
          points={garis}
          fill="none"
          stroke={LEGACY.primary}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {titik.map((t, index) => (
          <g key={t.label}>
            <circle cx={t.x} cy={t.y} r={4} fill={t.color} />
            <text
              x={t.x}
              y={t.y - 8}
              textAnchor="middle"
              fontSize={11}
              fill={LEGACY.bodyTextMuted}
            >
              {t.value}
            </text>
            {index % langkahLabel === 0 ? (
              <text
                x={t.x}
                y={TINGGI - 8}
                textAnchor="middle"
                fontSize={11}
                fill={LEGACY.bodyTextMuted}
              >
                {t.label}
              </text>
            ) : null}
          </g>
        ))}

        {/* Hanya satu titik → tak ada garis untuk dibaca; beri tahu
            pembaca bahwa grafik ini belum bermakna. */}
        {data.length === 1 ? (
          <text
            data-testid="tren-single-point"
            x={MARGIN_KIRI + lebarPlot / 2}
            y={MARGIN_ATAS + tinggiPlot / 2}
            textAnchor="middle"
            fontSize={13}
            fill={LEGACY.bodyTextMuted}
          >
            Hanya 1 bulan ada data
          </text>
        ) : null}
      </svg>
    </Box>
  );
}
