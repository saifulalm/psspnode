import { useMemo, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import {
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  ListItemText,
  Menu,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import type { KunciTerjemah } from '../../i18n/kamus';
import { ModernCard } from '../../components/modern/ModernCard';
import {
  MODERN,
  MODERN_MOTION,
  MODERN_RADIUS,
  MODERN_SHADOW,
} from '../../theme/modernTokens';
import {
  AGREGAT_EN,
  AGREGAT_ID,
  cocokCariField,
  FIELD_BARIS,
  kelompokField,
  labelFieldRelasi,
  MAKS_ZONA,
  OP_EN,
  OP_ID,
  operatorTersedia,
  zonaDizinkan,
  type Agregat,
  type FieldReport,
  type FilterReport,
  type MetrikReport,
  type ModeKelompokField,
  type OpFilter,
  type SkemaDataset,
  type ZonaField,
} from './reportData';

/**
 * Panel desain laporan (R29) — alur ala Zoho Analytics.
 *
 * Dua komponen:
 * 1. `PanelField` — daftar field dengan pencarian + pengelompokan. Field bisa
 *    **diseret** ke zona, atau **diklik** untuk memilih zona lewat menu
 *    (jalur aksesibilitas & sentuh).
 * 2. `ShelfZona` — area drop Baris / Kolom / Nilai / Filter. Tiap zona
 *    menampilkan isinya sebagai chip yang bisa dihapus, plus konfigurasi
 *    agregasi (zona Nilai) dan operator/nilai (zona Filter).
 *
 * Komponen ini TIDAK menghitung metrik — hanya menyusun payload untuk server.
 */

/** MIME type internal untuk drag field. */
const MIME_FIELD = 'application/x-pssp-field';

/** Kunci label zona. */
const LABEL_ZONA: Record<ZonaField, KunciTerjemah> = {
  baris: 'laporan.desain.zona.baris',
  kolom: 'laporan.desain.zona.kolom',
  nilai: 'laporan.desain.zona.nilai',
  filter: 'laporan.desain.zona.filter',
};

/** Kunci badge singkat zona (dipakai di daftar field). */
const SINGKAT_ZONA: Record<ZonaField, KunciTerjemah> = {
  baris: 'laporan.desain.singkat.baris',
  kolom: 'laporan.desain.singkat.kolom',
  nilai: 'laporan.desain.singkat.nilai',
  filter: 'laporan.desain.singkat.filter',
};

/** Kunci label klasifikasi (mode kelompok "Jenis"). */
const LABEL_KLASIFIKASI: Record<string, KunciTerjemah> = {
  dimensi: 'laporan.desain.klasifikasi.dimensi',
  metrik: 'laporan.desain.klasifikasi.metrik',
  filter: 'laporan.desain.klasifikasi.filter',
};

/** Pembungkus `t()` agar cocok dengan signature helper label (kunci: string). */
const pakaiTerjemah =
  (t: (kunci: KunciTerjemah) => string) => (kunci: string) =>
    t(kunci as KunciTerjemah);

/** Gaya dasar tombol field (dipakai berulang). */
const GAYA_TOMBOL_FIELD = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  width: '100%',
  textAlign: 'left',
  p: '5px 7px',
  border: `1px solid ${MODERN.border}`,
  borderRadius: `${MODERN_RADIUS.control}px`,
  background: MODERN.surface,
  color: MODERN.textTable,
  font: 'inherit',
  // Label panjang dipangkas dengan ellipsis; `title` menyediakan teks penuh.
  overflow: 'hidden',
  transition: `background ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}, border-color ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
} as const;

/** Props PanelField. */
export interface PanelFieldProps {
  skema: SkemaDataset | null;
  /** Zona yang sudah penuh (tidak boleh ditambah lagi). */
  zonaPenuh: ZonaField[];
  /** Zona mana saja yang sedang memakai sebuah field. */
  terpakai: (alamat: string) => ZonaField[];
  /** Tambah field ke zona. */
  onTambah: (alamat: string, zona: ZonaField) => void;
}

/**
 * Daftar field dengan pencarian, pengelompokan, dan tiga jalur tambah:
 * seret, klik (menu), atau tombol Enter pada tombol field.
 *
 * @param props Props komponen.
 */
export function PanelField(props: PanelFieldProps) {
  const { bahasa, t } = useI18n();
  const [kata, setKata] = useState('');
  const [mode, setMode] = useState<ModeKelompokField>('tabel');
  /** Field yang menunya sedang terbuka. */
  const [menu, setMenu] = useState<{ field: FieldReport; el: HTMLElement } | null>(null);

  /** Label field sesuai bahasa + anotasi tabel sumber. */
  const label = (field: FieldReport) =>
    labelFieldRelasi(field, bahasa, pakaiTerjemah(t));

  /** Field yang boleh ditambahkan ke minimal satu zona. */
  const tersaring = useMemo(() => {
    const semua = [...(props.skema?.dimensi ?? []), ...(props.skema?.metrik ?? [])];
    return semua.filter((field) => {
      if (zonaDizinkan(field).length === 0) return false;
      const terjemah = labelFieldRelasi(field, bahasa, pakaiTerjemah(t));
      return cocokCariField(field, kata, terjemah);
    });
    // `label` ikut berubah saat bahasa/kamus berganti — keduanya dependensi.
  }, [props.skema, kata, bahasa, t]);

  /** Kelompok siap render. */
  const kelompok = useMemo(
    () =>
      kelompokField(tersaring, mode, bahasa, (kunci) =>
        t(kunci in LABEL_KLASIFIKASI ? LABEL_KLASIFIKASI[kunci] : 'laporan.desain.takCocok'),
      ),
    [tersaring, mode, bahasa, t],
  );

  /** Zona tujuan yang masih boleh menerima field ini. */
  const zonaTujuan = (field: FieldReport): ZonaField[] => {
    const sudah = props.terpakai(field.alamat);
    return zonaDizinkan(field).filter(
      (zona) => !props.zonaPenuh.includes(zona) && !sudah.includes(zona),
    );
  };

  return (
    <ModernCard
      title={t('laporan.desain.judul')}
      subtitle={t('laporan.desain.subjudul')}
      action={
        <ToggleButtonGroup
          size="small"
          exclusive
          value={mode}
          onChange={(_event, nilai: ModeKelompokField | null) => {
            if (nilai) setMode(nilai);
          }}
          aria-label={t('laporan.desain.kelompokAria')}
          sx={{
            '& .MuiToggleButton-root': {
              fontSize: '0.6875rem',
              px: '8px',
              py: '2px',
              textTransform: 'none',
              borderColor: MODERN.border,
              color: MODERN.textMuted,
              '&.Mui-selected': {
                background: MODERN.primaryLight,
                color: MODERN.primary,
                borderColor: MODERN.primary,
              },
            },
          }}
        >
          <ToggleButton value="tabel">{t('laporan.desain.kelompokTabel')}</ToggleButton>
          <ToggleButton value="klasifikasi">
            {t('laporan.desain.kelompokJenis')}
          </ToggleButton>
        </ToggleButtonGroup>
      }
    >
      <Stack spacing={1.5}>
        <TextField
          size="small"
          fullWidth
          value={kata}
          onChange={(event) => setKata(event.target.value)}
          placeholder={t('laporan.desain.cari')}
          slotProps={{
            htmlInput: { 'aria-label': t('laporan.desain.cari') },
            input: { sx: { fontSize: 12.5 } },
          }}
        />

        {kelompok.length === 0 ? (
          <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
            {t('laporan.desain.takCocok')}
          </Typography>
        ) : (
          <Box
            data-testid="daftar-field"
            sx={{
              maxHeight: 420,
              overflowY: 'auto',
              pr: '2px',
              '&::-webkit-scrollbar': { width: 6 },
              '&::-webkit-scrollbar-thumb': {
                background: MODERN.border,
                borderRadius: 3,
              },
            }}
          >
            {kelompok.map((grup) => (
              <Box key={grup.kunci} sx={{ mb: '10px' }}>
                <Typography
                  component="h3"
                  sx={{
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: MODERN.textMuted,
                    mb: '4px',
                  }}
                >
                  {grup.label}
                </Typography>

                <Stack spacing={0.25}>
                  {grup.fields.map((field) => {
                    const dipakai = props.terpakai(field.alamat);
                    const boleh = zonaTujuan(field);
                    const mati = boleh.length === 0;
                    return (
                      <Box
                        key={field.alamat}
                        component="button"
                        type="button"
                        draggable={!mati}
                        disabled={mati}
                        data-testid={`field-${field.alamat}`}
                        aria-label={t('laporan.desain.tambahKe', { field: label(field) })}
                        onDragStart={(event: DragEvent<HTMLElement>) => {
                          event.dataTransfer.setData(MIME_FIELD, field.alamat);
                          event.dataTransfer.setData('text/plain', field.alamat);
                          event.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={(event: MouseEvent<HTMLElement>) => {
                          if (mati) return;
                          setMenu({ field, el: event.currentTarget });
                        }}
                        sx={{
                          ...GAYA_TOMBOL_FIELD,
                          cursor: mati ? 'not-allowed' : 'grab',
                          opacity: mati ? 0.55 : 1,
                          '&:hover': {
                            background: mati ? MODERN.surface : MODERN.hover,
                            borderColor: mati ? MODERN.border : MODERN.primary,
                          },
                          '&:focus-visible': {
                            outline: `2px solid ${MODERN.primary}`,
                            outlineOffset: 1,
                          },
                        }}
                      >
                        <Box
                          component="span"
                          aria-hidden="true"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            color: MODERN.textMuted,
                            flexShrink: 0,
                          }}
                        >
                          <span className="material-icons" style={{ fontSize: 12 }}>
                            drag_indicator
                          </span>
                        </Box>
                        <Box
                          component="span"
                          sx={{
                            fontSize: 12.5,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            flex: 1,
                          }}
                          title={label(field)}
                        >
                          {label(field)}
                        </Box>
                        {dipakai.map((zona) => (
                          <Box
                            key={zona}
                            component="span"
                            title={t('laporan.desain.pakai', {
                              zona: t(LABEL_ZONA[zona]),
                            })}
                            sx={{
                              flexShrink: 0,
                              fontSize: 9.5,
                              fontWeight: 700,
                              lineHeight: '15px',
                              minWidth: 16,
                              textAlign: 'center',
                              px: '4px',
                              borderRadius: `${MODERN_RADIUS.chip}px`,
                              background: MODERN.primaryLight,
                              color: MODERN.primary,
                            }}
                          >
                            {t(SINGKAT_ZONA[zona])}
                          </Box>
                        ))}
                      </Box>
                    );
                  })}
                </Stack>
              </Box>
            ))}
          </Box>
        )}
      </Stack>

      <Menu
        open={menu !== null}
        anchorEl={menu?.el ?? null}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        {menu
          ? zonaTujuan(menu.field).map((zona) => (
              <MenuItem
                key={zona}
                onClick={() => {
                  props.onTambah(menu.field.alamat, zona);
                  setMenu(null);
                }}
              >
                <ListItemText
                  primary={t('laporan.desain.tambahKeZona', {
                    zona: t(LABEL_ZONA[zona]),
                  })}
                  slotProps={{ primary: { sx: { fontSize: 13 } } }}
                />
              </MenuItem>
            ))
          : null}
      </Menu>
    </ModernCard>
  );
}

/** Props ShelfZona. */
export interface ShelfZonaProps {
  skema: SkemaDataset | null;
  dimensi: string[];
  kolom: string[];
  metrik: MetrikReport[];
  filter: FilterReport[];
  /** Terima field yang dijatuhkan pada sebuah zona. */
  onJatuhkan: (alamat: string, zona: ZonaField) => void;
  onGantiDimensi: (dimensi: string[]) => void;
  onGantiKolom: (kolom: string[]) => void;
  onGantiMetrik: (metrik: MetrikReport[]) => void;
  onGantiFilter: (filter: FilterReport[]) => void;
  /** Ambil nilai unik sebuah field untuk dropdown filter. */
  onMuatNilai: (field: string) => Promise<string[]>;
}

/**
 * Shelf empat zona (Baris / Kolom / Nilai / Filter) sebagai area drop.
 *
 * @param props Props komponen.
 */
export function ShelfZona(props: ShelfZonaProps) {
  const { bahasa, t } = useI18n();
  /** Zona yang sedang disorot drop. */
  const [sorot, setSorot] = useState<ZonaField | null>(null);
  /** Nilai unik per field (cache) untuk dropdown filter. */
  const [nilaiFilter, setNilaiFilter] = useState<Record<string, string[]>>({});

  /** Metadata field berdasarkan alamat. */
  const metaField = (alamat: string): FieldReport | undefined =>
    [
      ...(props.skema?.dimensi ?? []),
      ...(props.skema?.metrik ?? []),
      ...(props.skema?.filter ?? []),
    ].find((item) => item.alamat === alamat);

  /** Label field sesuai bahasa. */
  const label = (alamat: string) => {
    // Field sintetis jumlah baris tak punya metadata ⇒ pakai label>i18n.
    if (alamat === FIELD_BARIS) return t('laporan.builder.jumlahBaris');
    const field = metaField(alamat);
    return field ? labelFieldRelasi(field, bahasa, pakaiTerjemah(t)) : alamat;
  };

  /** Jumlah isi tiap zona. */
  const isi: Record<ZonaField, number> = {
    baris: props.dimensi.length,
    kolom: props.kolom.length,
    nilai: props.metrik.length,
    filter: props.filter.length,
  };

  /** Muat nilai unik sekali per field. */
  const muatNilai = async (alamat: string) => {
    if (nilaiFilter[alamat]) return;
    try {
      const nilai = await props.onMuatNilai(alamat);
      setNilaiFilter((sekarang) => ({ ...sekarang, [alamat]: nilai }));
    } catch {
      // Gagal memuat ⇒ filter tetap bisa diisi manual sebagai teks.
    }
  };

  /** Handler drop bersama untuk semua zona. */
  const jatuhkan = (zona: ZonaField) => (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setSorot(null);
    const alamat =
      event.dataTransfer.getData(MIME_FIELD) ||
      event.dataTransfer.getData('text/plain');
    if (!alamat) return;
    props.onJatuhkan(alamat, zona);
  };

  /** Chip satu field dengan tombol hapus. */
  const chip = (alamat: string, onHapus: () => void) => (
    <Chip
      key={alamat}
      size="small"
      label={label(alamat)}
      onDelete={onHapus}
      sx={{
        maxWidth: '100%',
        // Chip boleh turun baris, tapi tidak boleh dihimpit sampai label terpotong.
        flex: '0 1 auto',
        minWidth: 0,
        height: 24,
        borderRadius: `${MODERN_RADIUS.chip}px`,
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        color: MODERN.textTable,
        '& .MuiChip-label': {
          fontSize: 11.5,
          px: '7px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        },
        '& .MuiChip-deleteIcon': { fontSize: 14, mr: '3px' },
      }}
    />
  );

  /** Kartu satu zona (area drop + daftar isi). */
  const zonaKotak = (zona: ZonaField, isiZona: ReactNode) => {
    const penuh = isi[zona] >= MAKS_ZONA[zona];
    const aktif = sorot === zona;
    return (
      <Box
        key={zona}
        data-testid={`zona-${zona}`}
        onDragOver={(event: DragEvent<HTMLElement>) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          if (!penuh) setSorot(zona);
        }}
        onDragLeave={() =>
          setSorot((sekarang) => (sekarang === zona ? null : sekarang))
        }
        onDrop={jatuhkan(zona)}
        sx={{
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          p: '10px',
          borderRadius: `${MODERN_RADIUS.card}px`,
          border: `1px ${aktif ? 'solid' : 'dashed'} ${
            aktif ? MODERN.primary : MODERN.border
          }`,
          background: aktif ? MODERN.primaryLight : MODERN.surfaceMuted,
          boxShadow: aktif ? MODERN_SHADOW.md : 'none',
          transition: `border-color ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}, background ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
          }}
        >
          <Typography
            component="h3"
            sx={{
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: aktif ? MODERN.primary : MODERN.textMuted,
            }}
          >
            {t(LABEL_ZONA[zona])}
          </Typography>
          <Typography
            component="span"
            sx={{ fontSize: 10.5, color: MODERN.textMuted, flexShrink: 0 }}
          >
            {isi[zona]}/{MAKS_ZONA[zona]}
          </Typography>
        </Box>

        {isiZona}

        {isi[zona] === 0 ? (
          <Typography
            sx={{ fontSize: 11.5, color: MODERN.textMuted, fontStyle: 'italic' }}
          >
            {t('laporan.desain.zonaKosong')}
          </Typography>
        ) : null}
      </Box>
    );
  };

  return (
    <Box
      data-testid="shelf-zona"
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, minmax(0, 1fr))',
          lg: 'repeat(4, minmax(0, 1fr))',
        },
        gap: '10px',
      }}
    >
      {/* ── Baris ──────────────────────────────────────────────────────── */}
      {zonaKotak(
        'baris',
        props.dimensi.length > 0 ? (
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
            {props.dimensi.map((alamat) =>
              chip(alamat, () =>
                props.onGantiDimensi(
                  props.dimensi.filter((item) => item !== alamat),
                ),
              ),
            )}
          </Stack>
        ) : null,
      )}

      {/* ── Kolom (maks 1 sesuai batas server) ─────────────────────────── */}
      {zonaKotak(
        'kolom',
        props.kolom.length > 0 ? (
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
            {props.kolom.map((alamat) => chip(alamat, () => props.onGantiKolom([])))}
          </Stack>
        ) : null,
      )}

      {/* ── Nilai (metrik + agregasi) ──────────────────────────────────── */}
      {zonaKotak(
        'nilai',
        props.metrik.length > 0 ? (
          <Stack spacing={0.75}>
            {props.metrik.map((item, index) => {
              const opsi = metaField(item.field)?.agregat ?? (['count'] as Agregat[]);
              return (
                <Box
                  key={`${item.field}-${index}`}
                  sx={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                    <Box
                      sx={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 11.5,
                        color: MODERN.textTable,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={label(item.field)}
                    >
                      {label(item.field)}
                    </Box>
                    {props.metrik.length > 1 ? (
                      <Tooltip title={t('laporan.builder.hapusMetrik')}>
                        <IconButton
                          size="small"
                          aria-label={t('laporan.builder.hapusMetrik')}
                          onClick={() =>
                            props.onGantiMetrik(
                              props.metrik.filter((_, i) => i !== index),
                            )
                          }
                          sx={{ flexShrink: 0, p: '2px' }}
                        >
                          <Box component="span" aria-hidden="true" sx={{ fontSize: 14 }}>
                            ×
                          </Box>
                        </IconButton>
                      </Tooltip>
                    ) : null}
                  </Box>
                  <FormControl size="small" sx={{ width: '100%' }}>
                    <Select
                      value={item.agregat}
                      onChange={(event) =>
                        props.onGantiMetrik(
                          props.metrik.map((m, i) =>
                            i === index
                              ? { ...m, agregat: event.target.value as Agregat }
                              : m,
                          ),
                        )
                      }
                      aria-label={t('laporan.builder.agregat')}
                      sx={{
                        fontSize: 11,
                        '& .MuiSelect-select': { py: '3px', pr: '26px !important' },
                      }}
                    >
                      {opsi.map((agregat) => (
                        <MenuItem key={agregat} value={agregat} sx={{ fontSize: 12 }}>
                          {bahasa === 'en' ? AGREGAT_EN[agregat] : AGREGAT_ID[agregat]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Box>
              );
            })}
          </Stack>
        ) : null,
      )}

      {/* ── Filter (operator + nilai) ──────────────────────────────────── */}
      {zonaKotak(
        'filter',
        props.filter.length > 0 ? (
          <Stack spacing={0.75}>
            {props.filter.map((item, index) => {
              const meta = metaField(item.field);
              const opsiOp = meta ? operatorTersedia(meta) : (['eq'] as OpFilter[]);
              const opsiNilai = nilaiFilter[item.field] ?? [];
              const butuhNilai = item.op !== 'isNull' && item.op !== 'notNull';
              const ubah = (perubahan: Partial<FilterReport>) =>
                props.onGantiFilter(
                  props.filter.map((f, i) =>
                    i === index ? { ...f, ...perubahan } : f,
                  ),
                );
              return (
                <Box
                  key={`${item.field}-${index}`}
                  sx={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      minWidth: 0,
                    }}
                  >
                    <Box
                      sx={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 11.5,
                        color: MODERN.textTable,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={label(item.field)}
                    >
                      {label(item.field)}
                    </Box>
                    <IconButton
                      size="small"
                      aria-label={t('laporan.builder.hapusFilter')}
                      onClick={() =>
                        props.onGantiFilter(
                          props.filter.filter((_, i) => i !== index),
                        )
                      }
                      sx={{ flexShrink: 0, p: '2px' }}
                    >
                      <Box component="span" aria-hidden="true" sx={{ fontSize: 14 }}>
                        ×
                      </Box>
                    </IconButton>
                  </Box>
                  <Box sx={{ display: 'flex', gap: '4px', minWidth: 0 }}>
                    <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
                      <Select
                        value={item.op}
                        onChange={(event) =>
                          ubah({ op: event.target.value as OpFilter })
                        }
                        aria-label={t('laporan.builder.operator')}
                        sx={{
                          fontSize: 11,
                          '& .MuiSelect-select': { py: '3px', pr: '26px !important' },
                        }}
                      >
                        {opsiOp.map((op) => (
                          <MenuItem key={op} value={op} sx={{ fontSize: 12 }}>
                            {bahasa === 'en' ? OP_EN[op] : OP_ID[op]}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    {butuhNilai ? (
                      <TextField
                        size="small"
                        sx={{ flex: 1, minWidth: 0 }}
                        value={String(item.value ?? '')}
                        onChange={(event) => ubah({ value: event.target.value })}
                        select={opsiNilai.length > 0}
                        onFocus={() => void muatNilai(item.field)}
                        slotProps={{
                          htmlInput: { 'aria-label': t('laporan.builder.nilai') },
                          input: { sx: { fontSize: 11.5 } },
                        }}
                      >
                        {opsiNilai.map((nilai) => (
                          <MenuItem key={nilai} value={nilai} sx={{ fontSize: 12 }}>
                            {nilai}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : null}
                  </Box>
                </Box>
              );
            })}
          </Stack>
        ) : null,
      )}
    </Box>
  );
}

/**
 * Tombol kecil "Tambah filter" untuk membuka jalur manual ketika zona
 * filter masih kosong.
 */
export function TombolTambahFilter({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  return (
    <Button
      size="small"
      onClick={onClick}
      disabled={disabled}
      sx={{ fontSize: 11.5, textTransform: 'none' }}
    >
      {t('laporan.builder.tambahFilter')}
    </Button>
  );
}
