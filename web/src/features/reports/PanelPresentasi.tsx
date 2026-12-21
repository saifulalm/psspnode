import { useMemo, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { ModernCard } from '../../components/modern/ModernCard';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import type { JenisChart, HasilPivot } from './reportData';
import { TabelPivot } from './TabelPivot';
import { Chart2D } from './chart/Chart2D';
import { Chart3DBar } from './chart/Chart3DBar';
import { ChartWaktu4D } from './chart/ChartWaktu4D';
import { ChartHeatmap } from './chart/ChartHeatmap';
import { ChartPeta, type ModePeta } from './chart/ChartPeta';
import { StripRingkasan } from './chart/chartKit';
import {
  JENIS_CHART_UI,
  gayaTombolSegment,
  PlaceholderChart,
} from './chart/chartUi';

/**
 * Workspace presentasi Report Center (R30).
 *
 * Satu kartu dengan dua tab — **Visualisasi** dan **Tabel** — plus
 * switcher cepat jenis chart (ikon). Ini replaces dua kartu terpisah
 * (hasil pivot + chart) supaya layar tak penuh duplikat.
 *
 * Prinsip:
 * - **Client tak menghitung ulang metrik.** Semua angka dari server;
 *   strip ringkasan hanya membandingkan nilai yang sudah tampil.
 * - Pindah tab/jenis chart tak memicu query ulang.
 */

/** Tab presentasi. */
type TabPresentasi = 'chart' | 'tabel';

/** Props PanelPresentasi. */
export interface PanelPresentasiProps {
  /** Hasil pivot dari server (null = belum ada). */
  hasil: HasilPivot | null;
  /** Sedang memuat. */
  memuat: boolean;
  /** Jenis chart aktif. */
  chart: JenisChart;
  /** Ganti jenis chart. */
  onGantiChart: (chart: JenisChart) => void;
  /** Pemformat angka. */
  format: (nilai: number) => string;
  /** Label metrik utama. */
  labelMetrik: string;
  /** Label dimensi baris pertama. */
  labelDimensi: string;
  /** Data chart 2D/3D. */
  dataChart: { label: string; nilai: number }[];
  /** Data peta. */
  dataPeta: { label: string; nilai: number }[];
  /** Mode peta (choropleth/bubble). */
  modePeta: ModePeta;
}

/**
 * Kartu presentasi — ringkasan, switcher chart, dan area visual.
 *
 * @param props Props komponen.
 */
export function PanelPresentasi(props: PanelPresentasiProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<TabPresentasi>('chart');

  const { hasil, memuat, chart, format, labelMetrik, labelDimensi } = props;

  /** Total metrik utama yang sedang ditampilkan. */
  const totalTampil = useMemo(
    () => props.dataChart.reduce((acc, item) => acc + item.nilai, 0),
    [props.dataChart],
  );

  /** Ada data untuk ditampilkan? */
  const adaData = Boolean(hasil && hasil.baris.length > 0);

  return (
    <ModernCard
      title={t('laporan.chart.judul')}
      subtitle={
        adaData && hasil
          ? t('laporan.hasil.meta', {
              total: format(hasil.total),
              baris: format(hasil.meta.barisTersaring),
              waktu: `${hasil.meta.took} ms`,
            })
          : t('laporan.hasil.kosong')
      }
      action={
        <Stack direction="row" spacing={0.5} alignItems="center">
          <Box
            component="button"
            type="button"
            onClick={() => setTab('chart')}
            aria-pressed={tab === 'chart'}
            sx={gayaTombolSegment(tab === 'chart')}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 15 }}>
              insert_chart
            </span>
            {t('laporan.presentasi.tab.chart')}
          </Box>
          <Box
            component="button"
            type="button"
            onClick={() => setTab('tabel')}
            aria-pressed={tab === 'tabel'}
            sx={gayaTombolSegment(tab === 'tabel')}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 15 }}>
              table_chart
            </span>
            {t('laporan.presentasi.tab.tabel')}
          </Box>
        </Stack>
      }
    >
      {tab === 'tabel' ? (
        adaData && hasil ? (
          <TabelPivot
            hasil={hasil}
            format={format}
            labelDimensi={labelDimensi}
            labelMetrik={labelMetrik}
          />
        ) : (
          <Typography sx={{ fontSize: 13, color: MODERN.textMuted }}>
            {t('laporan.hasil.takAdaData')}
          </Typography>
        )
      ) : (
        <>
          {/* Strip ringkasan — kategori teratas & porsi terhadap total
              yang sedang ditampilkan. */}
          {adaData ? (
            <StripRingkasan
              data={props.dataChart}
              format={format}
              labelKategori={t('laporan.presentasi.kpi.teratas')}
              labelNilai={labelMetrik}
              labelPorsi={t('laporan.presentasi.kpi.porsi')}
            />
          ) : null}

          {/* Switcher cepat jenis chart — ikon, tooltip, aria-pressed. */}
          {adaData ? (
            <Box
              sx={{
                display: 'flex',
                gap: '6px',
                flexWrap: 'wrap',
                mb: '10px',
              }}
              role="group"
              aria-label={t('laporan.presentasi.switcher')}
            >
              {JENIS_CHART_UI.map((item) => (
                <Box
                  key={item.jenis}
                  component="button"
                  type="button"
                  onClick={() => props.onGantiChart(item.jenis)}
                  aria-label={t(item.kunci)}
                  aria-pressed={chart === item.jenis}
                  title={t(item.kunci)}
                  data-testid={`ganti-chart-${item.jenis}`}
                  sx={{
                    width: 34,
                    height: 34,
                    display: 'grid',
                    placeItems: 'center',
                    border: `1px solid ${
                      chart === item.jenis ? MODERN.primary : MODERN.border
                    }`,
                    borderRadius: `${MODERN_RADIUS.control}px`,
                    background:
                      chart === item.jenis ? MODERN.primaryLight : MODERN.surface,
                    color: chart === item.jenis ? MODERN.primary : MODERN.textMuted,
                    cursor: 'pointer',
                    transition:
                      'background 140ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms',
                    '&:hover': {
                      background:
                        chart === item.jenis ? MODERN.primaryLight : MODERN.hover,
                      borderColor: MODERN.primary,
                      color: MODERN.primary,
                    },
                    '&:focus-visible': {
                      outline: `2px solid ${MODERN.primary}`,
                      outlineOffset: 1,
                    },
                  }}
                >
                  <span
                    className="material-icons"
                    aria-hidden="true"
                    style={{ fontSize: 18 }}
                  >
                    {item.ikon}
                  </span>
                </Box>
              ))}
            </Box>
          ) : null}

          {/* Area visual. */}
          {memuat ? (
            <PlaceholderChart
              judul={t('laporan.presentasi.memuat')}
              pesan=""
              memuat
            />
          ) : adaData ? (
            chart === 'bar3d' ? (
              <Chart3DBar data={props.dataChart} format={format} />
            ) : chart === 'waktu4d' ? (
              <ChartWaktu4D hasil={hasil!} format={format} />
            ) : chart === 'heatmap' ? (
              <ChartHeatmap hasil={hasil!} format={format} />
            ) : chart === 'peta' ? (
              <ChartPeta
                data={props.dataPeta}
                mode={props.modePeta}
                format={format}
                kosong={t('laporan.chart.kosong')}
              />
            ) : (
              <Chart2D
                data={props.dataChart}
                jenis={chart}
                format={format}
                labelSumbu={labelMetrik}
              />
            )
          ) : (
            <PlaceholderChart
              judul={t('laporan.presentasi.kosong')}
              pesan={t('laporan.hasil.takAdaData')}
            />
          )}

          {/* Catatan total — assists pembaca bahwa angka di chart adalah
              bagian dari total pivot. */}
          {adaData && totalTampil > 0 ? (
            <Typography
              sx={{ mt: '8px', fontSize: 12, color: MODERN.textMuted }}
            >
              {t('laporan.presentasi.catatanTotal', {
                total: format(totalTampil),
                baris: format(hasil?.meta.barisTersaring ?? 0),
              })}
            </Typography>
          ) : null}
        </>
      )}
    </ModernCard>
  );
}
