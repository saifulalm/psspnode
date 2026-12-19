import { FormControl, InputLabel, MenuItem, Select, Stack, TextField, Button } from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { ModernCard } from '../../components/modern/ModernCard';
import type { SkemaDataset } from './reportData';

/**
 * Toolbar Report Center (R30) — dataset, limit, jalankan.
 *
 * Penyusunan dimensi/metrik/filter dilakukan di panel desain
 * (`PanelField` + `ShelfZona`). Pemilihan jenis chart dipindah ke
 * switcher ikon di panel presentasi — lebih cepat dan tak duplikat.
 */

/** Props PanelBuilder. */
export interface PanelBuilderProps {
  skema: SkemaDataset[];
  dataset: string;
  limit: number;
  memuat: boolean;
  onGantiDataset: (kunci: string) => void;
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
