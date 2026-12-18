import { FormControl, InputLabel, MenuItem, Select, Stack, TextField, Button } from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { ModernCard } from '../../components/modern/ModernCard';
import { JENIS_CHART, type JenisChart, type SkemaDataset } from './reportData';

/**
 * Toolbar Report Center (R29) — dataset, jenis chart, limit, jalankan.
 *
 * Penyusunan dimensi/metrik/filter kini dilakukan di panel desain
 * (`PanelField` + `ShelfZona`), bukan lagi lewat deretan dropdown. Toolbar
 * ini hanya memegang pilihan tingkat laporan.
 */

/** Label jenis chart per bahasa. */
const CHART_ID: Record<JenisChart, string> = {
  bar3d: 'Bar 3D',
  waktu4d: '4D Waktu',
  bar: 'Bar',
  line: 'Garis',
  area: 'Area',
  donut: 'Donut',
  treemap: 'Treemap',
  funnel: 'Funnel',
  heatmap: 'Heatmap',
  peta: 'Peta',
};

/** Label jenis chart Bahasa Inggris. */
const CHART_EN: Record<JenisChart, string> = {
  bar3d: '3D Bar',
  waktu4d: '4D Time',
  bar: 'Bar',
  line: 'Line',
  area: 'Area',
  donut: 'Donut',
  treemap: 'Treemap',
  funnel: 'Funnel',
  heatmap: 'Heatmap',
  peta: 'Map',
};

/** Props PanelBuilder. */
export interface PanelBuilderProps {
  skema: SkemaDataset[];
  dataset: string;
  chart: JenisChart;
  limit: number;
  memuat: boolean;
  onGantiDataset: (kunci: string) => void;
  onGantiChart: (chart: JenisChart) => void;
  onGantiLimit: (limit: number) => void;
  onJalankan: () => void;
}

/**
 * Toolbar laporan.
 *
 * @param props Props komponen.
 */
export function PanelBuilder(props: PanelBuilderProps) {
  const { bahasa, t } = useI18n();
  const skemaAktif = props.skema.find((item) => item.kunci === props.dataset) ?? null;

  return (
    <ModernCard title={t('laporan.builder.judul')}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        alignItems={{ xs: 'stretch', sm: 'center' }}
      >
        <FormControl size="small" sx={{ minWidth: 190, flex: { sm: 2 } }}>
          <InputLabel>{t('laporan.builder.dataset')}</InputLabel>
          <Select
            label={t('laporan.builder.dataset')}
            value={props.dataset}
            onChange={(event) => props.onGantiDataset(event.target.value)}
          >
            {props.skema.map((item) => (
              <MenuItem key={item.kunci} value={item.kunci}>
                {bahasa === 'en' ? item.labelEn : item.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 148, flex: { sm: 1 } }}>
          <InputLabel>{t('laporan.builder.chart')}</InputLabel>
          <Select
            label={t('laporan.builder.chart')}
            value={props.chart}
            onChange={(event) => props.onGantiChart(event.target.value as JenisChart)}
          >
            {JENIS_CHART.map((jenis) => (
              <MenuItem key={jenis} value={jenis}>
                {bahasa === 'en' ? CHART_EN[jenis] : CHART_ID[jenis]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <TextField
          size="small"
          type="number"
          label={t('laporan.builder.limit')}
          value={props.limit}
          onChange={(event) =>
            props.onGantiLimit(Math.min(500, Math.max(1, Number(event.target.value) || 50)))
          }
          sx={{ width: { xs: '100%', sm: 104 } }}
        />

        <Button
          variant="contained"
          disabled={props.memuat || !skemaAktif}
          onClick={props.onJalankan}
          sx={{ flexShrink: 0 }}
        >
          {t('laporan.builder.jalankan')}
        </Button>
      </Stack>
    </ModernCard>
  );
}
