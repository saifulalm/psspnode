import { Box } from '@mui/material';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { gelarRingkas } from '../../lib/jenjang';

/**
 * Label jenjang studi yang dipakai di invoice, transkrip, dan tautan berkas.
 *
 * Dataset PSSP menulis jenjang dengan banyak bentuk ("S1", "Associate Degree",
 * "S2/PPDS", "D4 Profesi Ners"). Chip ini menampilkan bentuk aslinya agar tidak
 * ada informasi yang hilang, dengan warna per kelompok jenjang supaya mata bisa
 * membedakan S1/S2/D3 sekilas.
 */

const KELOMPOK: { pola: RegExp; kode: string; warna: string; latar: string }[] = [
  { pola: /^S3\b/, kode: 'S3', warna: MODERN.violet, latar: MODERN.violetLight },
  { pola: /^S2\b/, kode: 'S2', warna: MODERN.primary, latar: MODERN.primaryLight },
  { pola: /^S1\b/, kode: 'S1', warna: MODERN.success, latar: MODERN.successLight },
  { pola: /^D4\b/, kode: 'D4', warna: MODERN.warning, latar: MODERN.warningLight },
  { pola: /^D3\b/, kode: 'D3', warna: MODERN.warning, latar: MODERN.warningLight },
  { pola: /^Profesi/i, kode: 'Profesi', warna: MODERN.info, latar: MODERN.infoLight },
  { pola: /^Lisensi/i, kode: 'Lisensi', warna: MODERN.textMuted, latar: MODERN.surfaceMuted },
  { pola: /^Associate/i, kode: 'Assoc.', warna: MODERN.teal, latar: MODERN.tealLight },
];

/** Props ModernJenjangChip. */
export interface ModernJenjangChipProps {
  /** Nilai jenjang apa adanya dari database. */
  value: string | null | undefined;
  /** Nama jenjang bahasa Inggris, ditampilkan sebagai keterangan kecil. */
  degree?: string | null;
  /** Tampilkan nama bahasa Inggris di samping kode. */
  withDegree?: boolean;
}

/**
 * Chip jenjang berbentuk pil dengan kode warna per kelompok.
 *
 * @param props Props chip.
 */
export function ModernJenjangChip({ value, degree, withDegree = false }: ModernJenjangChipProps) {
  if (!value) {
    return (
      <Box
        component="span"
        data-testid="modern-jenjang-chip"
        sx={{ color: MODERN.textMuted, fontSize: '0.75rem' }}
      >
        Belum tercatat
      </Box>
    );
  }

  const kelompok = KELOMPOK.find((k) => k.pola.test(value));
  const warna = kelompok?.warna ?? MODERN.textMuted;
  const latar = kelompok?.latar ?? MODERN.surfaceMuted;

  return (
    <Box
      component="span"
      data-testid="modern-jenjang-chip"
      title={degree ? `${value} — ${degree}` : value}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 10px',
        borderRadius: `${MODERN_RADIUS.chip}px`,
        background: latar,
        color: warna,
        border: `1px solid ${warna}22`,
        fontSize: '0.75rem',
        fontWeight: 600,
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
      }}
    >
      {value}
      {withDegree ? (
        <Box component="span" sx={{ color: MODERN.textMuted, fontWeight: 500 }}>
          · {degree ?? gelarRingkas(value)}
        </Box>
      ) : null}
    </Box>
  );
}
