import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { ModernCard } from '../../components/modern/ModernCard';
import { MODERN } from '../../theme/modernTokens';
import {
  AGREGAT_ID,
  AGREGAT_EN,
  JENIS_CHART,
  labelFieldRelasi,
  OP_EN,
  OP_ID,
  operatorTersedia,
  type Agregat,
  type FieldReport,
  type FilterReport,
  type JenisChart,
  type MetrikReport,
  type OpFilter,
  type SkemaDataset,
} from './reportData';

/**
 * Panel builder report — pilih dataset, dimensi, metrik, filter, chart.
 *
 * Semua pilihan di sini MEMANGATKAN payload ke server; tak ada hitungan
 * metrik di client.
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
  dimensi: string[];
  kolom: string[];
  metrik: MetrikReport[];
  filter: FilterReport[];
  chart: JenisChart;
  limit: number;
  memuat: boolean;
  onGantiDataset: (kunci: string) => void;
  onGantiDimensi: (dimensi: string[]) => void;
  onGantiKolom: (kolom: string[]) => void;
  onGantiMetrik: (metrik: MetrikReport[]) => void;
  onGantiFilter: (filter: FilterReport[]) => void;
  onGantiChart: (chart: JenisChart) => void;
  onGantiLimit: (limit: number) => void;
  onMuatNilai: (
    dataset: string,
    field: string,
  ) => Promise<{ field: string; nilai: string[]; terpotong: boolean }>;
  onJalankan: () => void;
}

/**
 * Panel builder report.
 *
 * @param props Props komponen.
 */
export function PanelBuilder(props: PanelBuilderProps) {
  const { bahasa, t } = useI18n();

  /** Skema dataset aktif. */
  const skemaAktif = useMemo(
    () => props.skema.find((item) => item.kunci === props.dataset) ?? null,
    [props.skema, props.dataset],
  );

  /** Field yang boleh jadi dimensi (dari registry server). */
  const fieldDimensi = skemaAktif?.dimensi ?? [];
  /** Field yang boleh jadi metrik. */
  const fieldMetrik = skemaAktif?.metrik ?? [];
  /** Field yang boleh jadi filter. */
  const fieldFilter = skemaAktif?.filter ?? [];

  /** Nilai unik field yang dipilih untuk filter (dimuat saat dibutuhkan). */
  const [nilaiFilter, setNilaiFilter] = useState<Record<string, string[]>>({});

  /** Label field sesuai bahasa, dengan anotasi sumber tabel relasi. */
  const label = (field: FieldReport) =>
    labelFieldRelasi(field, bahasa, (kunci) => t(kunci as never));

  /** Cari metadata field lewat alamat (identitas API). */
  const cariMeta = (alamat: string, daftar: FieldReport[]) =>
    daftar.find((item) => item.alamat === alamat);

  /** Tambah dimensi baris (maks 2). */
  const tambahDimensi = (field: string) => {
    if (!field) return;
    if (props.dimensi.includes(field)) return;
    if (props.dimensi.length >= 2) return;
    props.onGantiDimensi([...props.dimensi, field]);
  };

  /** Ubah metrik pada indeks tertentu. */
  const ubahMetrik = (index: number, perubahan: Partial<MetrikReport>) => {
    const baru = props.metrik.map((item, i) =>
      i === index ? { ...item, ...perubahan } : item,
    );
    props.onGantiMetrik(baru);
  };

  /** Tambah metrik (maks 4). */
  const tambahMetrik = () => {
    if (props.metrik.length >= 4) return;
    props.onGantiMetrik([
      ...props.metrik,
      { field: fieldMetrik[0]?.alamat ?? '_baris', agregat: 'sum' },
    ]);
  };

  /** Hapus metrik. */
  const hapusMetrik = (index: number) => {
    if (props.metrik.length <= 1) return;
    props.onGantiMetrik(props.metrik.filter((_, i) => i !== index));
  };

  /** Tambah filter. */
  const tambahFilter = () => {
    if (props.filter.length >= 20) return;
    const field = fieldFilter[0];
    if (!field) return;
    props.onGantiFilter([
      ...props.filter,
      { field: field.alamat, op: 'eq', value: '' },
    ]);
  };

  /** Ubah filter pada indeks tertentu. */
  const ubahFilter = (index: number, perubahan: Partial<FilterReport>) => {
    props.onGantiFilter(
      props.filter.map((item, i) => (i === index ? { ...item, ...perubahan } : item)),
    );
  };

  /** Hapus filter. */
  const hapusFilter = (index: number) => {
    props.onGantiFilter(props.filter.filter((_, i) => i !== index));
  };

  /** Muat nilai unik sebuah field untuk dipakai di dropdown filter. */
  const muatNilai = async (field: string) => {
    if (!field || nilaiFilter[field]) return;
    try {
      const hasil = await props.onMuatNilai(props.dataset, field);
      setNilaiFilter((sekarang) => ({ ...sekarang, [field]: hasil.nilai }));
    } catch {
      // Nilai gagal dimuat — filter tetap bisa diisi manual (mode teks).
    }
  };

  return (
    <ModernCard title={t('laporan.builder.judul')}>
      <Stack spacing={2}>
        {/* Dataset */}
        <FormControl fullWidth size="small">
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

        {/* Dimensi baris */}
        <Box>
          <Typography sx={{ fontSize: 12, fontWeight: 600, color: MODERN.text, mb: '6px' }}>
            {t('laporan.builder.dimensi')}
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {props.dimensi.map((field) => {
              const meta = cariMeta(field, fieldDimensi);
              return (
                <Chip
                  key={field}
                  size="small"
                  label={meta ? label(meta) : field}
                  onDelete={() =>
                    props.onGantiDimensi(props.dimensi.filter((item) => item !== field))
                  }
                />
              );
            })}
          </Stack>
          {props.dimensi.length < 2 ? (
            <FormControl fullWidth size="small" sx={{ mt: '8px' }}>
              <InputLabel>{t('laporan.builder.tambahDimensi')}</InputLabel>
              <Select
                label={t('laporan.builder.tambahDimensi')}
                value=""
                onChange={(event) => tambahDimensi(event.target.value)}
              >
                {fieldDimensi
                  .filter((item) => !props.dimensi.includes(item.alamat))
                  .map((item) => (
                    <MenuItem key={item.alamat} value={item.alamat}>
                      {label(item)}
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>
          ) : null}
        </Box>

        {/* Dimensi kolom */}
        <Box>
          <Typography sx={{ fontSize: 12, fontWeight: 600, color: MODERN.text, mb: '6px' }}>
            {t('laporan.builder.kolom')}
          </Typography>
          <FormControl fullWidth size="small">
            <InputLabel>{t('laporan.builder.pilihKolom')}</InputLabel>
            <Select
              label={t('laporan.builder.pilihKolom')}
              value={props.kolom[0] ?? ''}
              onChange={(event) =>
                props.onGantiKolom(event.target.value ? [event.target.value] : [])
              }
            >
              <MenuItem value="">{t('laporan.builder.tanpaKolom')}</MenuItem>
              {fieldDimensi
                .filter((item) => !props.dimensi.includes(item.alamat))
                .map((item) => (
                  <MenuItem key={item.alamat} value={item.alamat}>
                    {label(item)}
                  </MenuItem>
                ))}
            </Select>
          </FormControl>
        </Box>

        {/* Metrik */}
        <Box>
          <Typography sx={{ fontSize: 12, fontWeight: 600, color: MODERN.text, mb: '6px' }}>
            {t('laporan.builder.metrik')}
          </Typography>
          <Stack spacing={1}>
            {props.metrik.map((item, index) => {
              const meta = cariMeta(item.field, fieldMetrik);
              const opsiAgregat =
                meta?.agregat ?? (['count', 'distinct'] as Agregat[]);
              return (
                <Box key={`${item.field}-${index}`} sx={{ display: 'flex', gap: '6px' }}>
                  <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
                    <InputLabel>{t('laporan.builder.pilihMetrik')}</InputLabel>
                    <Select
                      label={t('laporan.builder.pilihMetrik')}
                      value={item.field}
                      onChange={(event) =>
                        ubahMetrik(index, { field: event.target.value })
                      }
                    >
                      <MenuItem value="_baris">{t('laporan.builder.jumlahBaris')}</MenuItem>
                      {fieldMetrik.map((f) => (
                        <MenuItem key={f.alamat} value={f.alamat}>
                          {label(f)}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ width: 118 }}>
                    <InputLabel>{t('laporan.builder.agregat')}</InputLabel>
                    <Select
                      label={t('laporan.builder.agregat')}
                      value={item.agregat}
                      onChange={(event) =>
                        ubahMetrik(index, { agregat: event.target.value as Agregat })
                      }
                    >
                      {opsiAgregat.map((agregat) => (
                        <MenuItem key={agregat} value={agregat}>
                          {bahasa === 'en' ? AGREGAT_EN[agregat] : AGREGAT_ID[agregat]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  {props.metrik.length > 1 ? (
                    <IconButton
                      size="small"
                      aria-label={t('laporan.builder.hapusMetrik')}
                      onClick={() => hapusMetrik(index)}
                    >
                      <span style={{ fontSize: 16 }}>×</span>
                    </IconButton>
                  ) : null}
                </Box>
              );
            })}
          </Stack>
          {props.metrik.length < 4 ? (
            <Button size="small" sx={{ mt: '6px' }} onClick={tambahMetrik}>
              {t('laporan.builder.tambahMetrik')}
            </Button>
          ) : null}
        </Box>

        {/* Filter */}
        <Box>
          <Typography sx={{ fontSize: 12, fontWeight: 600, color: MODERN.text, mb: '6px' }}>
            {t('laporan.builder.filter')}
          </Typography>
          <Stack spacing={1}>
            {props.filter.map((item, index) => {
              const meta = cariMeta(item.field, fieldFilter);
              const opsiOp = meta ? operatorTersedia(meta) : (['eq'] as OpFilter[]);
              const opsiNilai = nilaiFilter[item.field] ?? [];
              const butuhNilai = item.op !== 'isNull' && item.op !== 'notNull';
              return (
                <Box key={`${item.field}-${index}`} sx={{ display: 'flex', gap: '6px' }}>
                  <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
                    <InputLabel>{t('laporan.builder.pilihField')}</InputLabel>
                    <Select
                      label={t('laporan.builder.pilihField')}
                      value={item.field}
                      onChange={(event) => {
                        const fieldBaru = event.target.value;
                        muatNilai(fieldBaru);
                        ubahFilter(index, { field: fieldBaru, value: '' });
                      }}
                    >
                      {fieldFilter.map((f) => (
                        <MenuItem key={f.alamat} value={f.alamat}>
                          {label(f)}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" sx={{ width: 122 }}>
                    <InputLabel>{t('laporan.builder.operator')}</InputLabel>
                    <Select
                      label={t('laporan.builder.operator')}
                      value={item.op}
                      onChange={(event) =>
                        ubahFilter(index, { op: event.target.value as OpFilter })
                      }
                    >
                      {opsiOp.map((op) => (
                        <MenuItem key={op} value={op}>
                          {bahasa === 'en' ? OP_EN[op] : OP_ID[op]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  {butuhNilai ? (
                    <TextField
                      size="small"
                      sx={{ flex: 1, minWidth: 0 }}
                      label={t('laporan.builder.nilai')}
                      value={String(item.value ?? '')}
                      onChange={(event) =>
                        ubahFilter(index, { value: event.target.value })
                      }
                      select={opsiNilai.length > 0}
                      onFocus={() => muatNilai(item.field)}
                    >
                      {opsiNilai.length > 0
                        ? opsiNilai.map((nilai) => (
                            <MenuItem key={nilai} value={nilai}>
                              {nilai}
                            </MenuItem>
                          ))
                        : null}
                    </TextField>
                  ) : null}
                  <IconButton
                    size="small"
                    aria-label={t('laporan.builder.hapusFilter')}
                    onClick={() => hapusFilter(index)}
                  >
                    <span style={{ fontSize: 16 }}>×</span>
                  </IconButton>
                </Box>
              );
            })}
          </Stack>
          <Button size="small" sx={{ mt: '6px' }} onClick={tambahFilter}>
            {t('laporan.builder.tambahFilter')}
          </Button>
        </Box>

        {/* Chart + limit */}
        <Box sx={{ display: 'flex', gap: '8px' }}>
          <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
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
              props.onGantiLimit(
                Math.min(500, Math.max(1, Number(event.target.value) || 50)),
              )
            }
            sx={{ width: 104 }}
          />
        </Box>

        <Button
          variant="contained"
          fullWidth
          disabled={props.memuat || !skemaAktif}
          onClick={props.onJalankan}
        >
          {t('laporan.builder.jalankan')}
        </Button>
      </Stack>
    </ModernCard>
  );
}