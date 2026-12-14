import { useMemo, type MouseEvent } from 'react';
import {
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../../theme/modernTokens';
import type { FilterDemografi, OpsiFilter } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Baris filter terintegrasi — 6 dropdown + tombol aksi.
 *
 * Dimensi geografi BERSARANG (provinsi → kab/kota); dimensi non-geografi
 * (program, tahun, jenjang, negara) independen. Opsi dropdown dihitung
 * server DALAM row-scope tapi TANPA filter dimensi itu sendiri — kalau tidak,
 * memilih satu provinsi akan mengosongkan dropdown provinsi (user terkunci).
 *
 * @param filter     Filter aktif.
 * @param opsi       Opsi dropdown dari server.
 * @param onUbah     Callback saat filter berubah.
 * @param onReset    Callback saat tombol reset ditekan.
 * @param onUnduh    Callback tombol unduh.
 * @param t          Fungsi terjemah.
 * @param adaFilter  Apakah ada filter aktif (menentukan status tombol reset).
 */
export function FilterBarAnalisis({
  filter,
  opsi,
  onUbah,
  onReset,
  onUnduh,
  t,
  adaFilter,
  sibuk = false,
}: {
  filter: FilterDemografi;
  opsi: OpsiFilter;
  onUbah: (baru: FilterDemografi) => void;
  onReset: () => void;
  onUnduh: (event: MouseEvent<HTMLButtonElement>) => void;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  adaFilter: boolean;
  sibuk?: boolean;
}) {
  /** Ganti satu dimensi filter, sisanya dibiarkan. */
  const set = <K extends keyof FilterDemografi>(kunci: K, nilai: FilterDemografi[K]) => {
    onUbah({ ...filter, [kunci]: nilai });
  };

  // Opsi kab/kota harus ikut territory filter provinsi aktif — kalau tak,
  // user bisa pilih kab/kota yang tak ada di provinsi terpilih.
  const opsiKabkota = useMemo(() => opsi.kabkota, [opsi.kabkota]);

  return (
    <Box
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        p: { xs: 2, md: 2.5 },
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <Typography sx={{ fontSize: 13, fontWeight: 600, color: MODERN.text }}>
          {t('demografi.filter.judul')}
        </Typography>
        <Stack direction="row" spacing="8px">
          <Button
            size="small"
            variant="outlined"
            startIcon={<RestartAltOutlinedIcon />}
            onClick={onReset}
            disabled={!adaFilter || sibuk}
            sx={{ fontSize: 12, textTransform: 'none' }}
          >
            {t('demografi.filter.reset')}
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<FileDownloadOutlinedIcon />}
            onClick={onUnduh}
            disabled={sibuk}
            sx={{ fontSize: 12, textTransform: 'none' }}
          >
            {t('demografi.filter.unduh')}
          </Button>
        </Stack>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(2, minmax(0, 1fr))',
            md: 'repeat(3, minmax(0, 1fr))',
            lg: 'repeat(6, minmax(0, 1fr))',
          },
          gap: '12px',
        }}
      >
        <Dropdown
          id={'filter-program'}
          label={t('demografi.filter.program')}
          nilai={filter.program_beasiswa ?? ''}
          opsi={opsi.program}
          onUbah={(nilai) => set('program_beasiswa', nilai || undefined)}
          semua={t('demografi.filter.semua')}
          kosong={t('demografi.filter.takAdaOpsi')}
        />
        <Dropdown
          id={'filter-tahun'}
          label={t('demografi.filter.tahun')}
          nilai={filter.tahun_angkatan ? String(filter.tahun_angkatan) : ''}
          opsi={opsi.tahunAngkatan.map(String)}
          onUbah={(nilai) => set('tahun_angkatan', nilai ? Number(nilai) : undefined)}
          semua={t('demografi.filter.semua')}
          kosong={t('demografi.filter.takAdaOpsi')}
        />
        <Dropdown
          id={'filter-jenjang'}
          label={t('demografi.filter.jenjang')}
          nilai={filter.jenjang_pendidikan ?? ''}
          opsi={opsi.jenjang}
          onUbah={(nilai) => set('jenjang_pendidikan', nilai || undefined)}
          semua={t('demografi.filter.semua')}
          kosong={t('demografi.filter.takAdaOpsi')}
        />
        <Dropdown
          id={'filter-negara'}
          label={t('demografi.filter.negara')}
          nilai={filter.negara ?? ''}
          opsi={opsi.negara}
          onUbah={(nilai) => set('negara', nilai || undefined)}
          semua={t('demografi.filter.semua')}
          kosong={t('demografi.filter.takAdaOpsi')}
        />
        <Dropdown
          id={'filter-provinsi'}
          label={t('demografi.filter.provinsi')}
          nilai={filter.provinsi ?? ''}
          opsi={opsi.provinsi}
          onUbah={(nilai) => {
            // Ganti provinsi → kosongkan kab/kota (tak bisa lagi di luar
            // provinsi barunya). Ini mencegah filter yang selalu 0 baris.
            onUbah({
              ...filter,
              provinsi: nilai || undefined,
              kabkota: undefined,
            });
          }}
          semua={t('demografi.filter.semua')}
          kosong={t('demografi.filter.takAdaOpsi')}
        />
        <Dropdown
          id={'filter-kabkota'}
          label={t('demografi.filter.kabkota')}
          nilai={filter.kabkota ?? ''}
          opsi={opsiKabkota}
          onUbah={(nilai) => set('kabkota', nilai || undefined)}
          semua={t('demografi.filter.semua')}
          kosong={t('demografi.filter.takAdaOpsi')}
        />
      </Box>
    </Box>
  );
}

/**
 * Satu dropdown filter.
 *
 * @param label  Label dropdown.
 * @param nilai  Nilai terpilih.
 * @param opsi   Daftar pilihan.
 * @param onUbah Callback nilai baru.
 * @param semua  Label opsi "tanpa filter".
 * @param kosong Label saat tak ada opsi.
 */
function Dropdown({
  id,
  label,
  nilai,
  opsi,
  onUbah,
  semua,
  kosong,
}: {
  id: string;
  label: string;
  nilai: string;
  opsi: string[];
  onUbah: (nilai: string) => void;
  semua: string;
  kosong: string;
}) {
  return (
    <FormControl size="small" fullWidth>
      <InputLabel
        shrink
        id={`${id}-label`}
        htmlFor={id}
        sx={{
          fontSize: 11,
          color: MODERN.textMuted,
          '&.Mui-focused': { color: MODERN.primary },
        }}
      >
        {label}
      </InputLabel>
      <Select
        id={id}
        labelId={`${id}-label`}
        value={nilai}
        onChange={(event) => onUbah(event.target.value)}
        displayEmpty
        sx={{
          fontSize: 12.5,
          borderRadius: `${MODERN_RADIUS.control}px`,
          '& .MuiSelect-select': { py: '10px' },
        }}
      >
        <MenuItem value="">{semua}</MenuItem>
        {opsi.length === 0 ? (
          <MenuItem value="" disabled>
            {kosong}
          </MenuItem>
        ) : (
          opsi.map((isi) => (
            <MenuItem key={isi} value={isi} sx={{ fontSize: 12.5 }}>
              {isi}
            </MenuItem>
          ))
        )}
      </Select>
    </FormControl>
  );
}
