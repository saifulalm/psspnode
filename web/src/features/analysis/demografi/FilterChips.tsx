import { Box, Chip, Stack, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import type { FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Chip filter aktif — tiap chip mewakili satu dimensi yang sedang menyaring.
 *
 * Klik ✕ pada chip = hapus dimensi itu saja; dashboard langsung memuat ulang
 * tanpa dimensi tersebut. Ini jalur "drill-up" pasangan dari klik-untuk-saring
 * di panel: user bisa mundur satu langkah tanpa membuka dropdown.
 *
 * @param filter   Filter aktif.
 * @param onHapus  Callback hapus satu dimensi.
 * @param onHapusSemua Callback hapus seluruh filter.
 * @param t        Fungsi terjemah.
 */

/** Urutan + label tiap dimensi filter. */
const DIMENSI: Array<{ kunci: keyof FilterDemografi; label: KunciTerjemah }> = [
  { kunci: 'program_beasiswa', label: 'demografi.filter.program' },
  { kunci: 'tahun_angkatan', label: 'demografi.filter.tahun' },
  { kunci: 'jenjang_pendidikan', label: 'demografi.filter.jenjang' },
  { kunci: 'negara', label: 'demografi.filter.negara' },
  { kunci: 'provinsi', label: 'demografi.filter.provinsi' },
  { kunci: 'kabkota', label: 'demografi.filter.kabkota' },
  { kunci: 'gender', label: 'demografi.gender.judul' },
];

export function FilterChips({
  filter,
  onHapus,
  onHapusSemua,
  t,
}: {
  filter: FilterDemografi;
  onHapus: (kunci: keyof FilterDemografi) => void;
  onHapusSemua: () => void;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
}) {
  const aktif = DIMENSI.filter(({ kunci }) => {
    const nilai = filter[kunci];
    return nilai !== undefined && nilai !== null && nilai !== '';
  });

  if (aktif.length === 0) return null;

  return (
    <Box
      data-testid="filter-chips"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        flexWrap: 'wrap',
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        px: '16px',
        py: '10px',
      }}
    >
      <Typography
        sx={{
          fontSize: 12.5,
          fontWeight: 600,
          color: MODERN.textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {t('demografi.filter.chipJudul')}
      </Typography>

      <Stack direction="row" spacing="8px" sx={{ flexWrap: 'wrap', gap: '8px' }}>
        {aktif.map(({ kunci, label }) => {
          const teks = `${t(label)}: ${String(filter[kunci])}`;
          return (
            <Chip
              key={kunci}
              label={teks}
              size="small"
              onDelete={() => onHapus(kunci)}
              deleteIcon={<CloseRoundedIcon />}
              aria-label={t('demografi.filter.chipHapus', { label: teks })}
              sx={{
                fontSize: 12.5,
                fontWeight: 600,
                bgcolor: MODERN.primaryLight,
                color: MODERN.primary,
                border: 'none',
                '& .MuiChip-deleteIcon': {
                  color: MODERN.primary,
                  fontSize: 16,
                  '&:hover': { color: MODERN.danger },
                },
              }}
            />
          );
        })}
      </Stack>

      <Box
        component="button"
        type="button"
        onClick={onHapusSemua}
        sx={{
          all: 'unset',
          ml: 'auto',
          cursor: 'pointer',
          fontSize: 12.5,
          fontWeight: 600,
          color: MODERN.textMuted,
          px: '8px',
          py: '4px',
          borderRadius: `${MODERN_RADIUS.control}px`,
          '&:hover': { color: MODERN.danger, bgcolor: MODERN.hover },
        }}
      >
        {t('demografi.filter.chipHapusSemua')}
      </Box>
    </Box>
  );
}
