import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';
import { formatIpk } from './chart/chartData';

/**
 * Kartu KPI dashboard modern R11.
 *
 * Empat angka utama: siswa, beasiswa, universitas, dan rata-rata IPK.
 *
 * Grid memakai `repeat(auto-fit, minmax(220px, 1fr))` — bukan breakpoint
 * MUI. Pada R10 kartu ke-4 terpotong pada viewport 1309px karena area
 * konten (~1059px) tidak pernah mencapai breakpoint `lg`. Auto-fit
 * menghitung kolom dari LEBAR KONTAINER, jadi keempat kartu selalu muat.
 */

/** Bentuk statistik yang dipakai kartu KPI. */
export interface StatCardsData {
  /** Total siswa. */
  totalSiswa: number;
  /** Total beasiswa. */
  totalBeasiswa: number;
  /** Total universitas. */
  totalUniversitas: number;
  /** Rata-rata IPK (null bila tak ada data). */
  rerataIpk: number | null;
  /** Total biaya pendidikan. */
  totalBiaya: number;
  /** Total realisasi biaya pendidikan. */
  totalRealisasi: number;
}

/** Props StatCards. */
export interface StatCardsProps {
  /** Data statistik dari endpoint analytics. */
  data: StatCardsData;
}

/**
 * Kartu KPI dashboard.
 *
 * @param props Props komponen.
 */
export function StatCards({ data }: StatCardsProps) {
  const kartu = [
    {
      label: 'Total Siswa',
      // Caption menegaskan basis datanya — KPI "Total Siswa" dihitung dari
      // tabel `siswa`, sedangkan kartu lain & donut memakai tabel
      // `beasiswa`. Tanpa keterangan ini angkanya terlihat saling
      // bertentangan saat filter aktif.
      caption: 'Data siswa terdaftar',
      value: String(data.totalSiswa),
      icon: 'school',
      warna: MODERN.primary,
      latar: MODERN.primaryLight,
    },
    {
      label: 'Total Beasiswa',
      caption: 'Peserta penerima beasiswa',
      value: String(data.totalBeasiswa),
      icon: 'card_giftcard',
      warna: MODERN.success,
      latar: MODERN.successLight,
    },
    {
      label: 'Total Universitas',
      caption: 'Perguruan tinggi terdaftar',
      value: String(data.totalUniversitas),
      icon: 'business',
      warna: MODERN.info,
      latar: MODERN.infoLight,
    },
    {
      label: 'Rata-rata IPK',
      caption: 'Dari data penerima beasiswa',
      value: formatIpk(data.rerataIpk),
      icon: 'trending_up',
      warna: MODERN.warning,
      latar: MODERN.warningLight,
    },
  ];

  return (
    <Box
      data-testid="kpi-grid"
      // gridTemplateColumns sengaja inline: test regresi overflow membaca
      // atribut `style` (emotion `sx` menaruhnya di class, bukan inline).
      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
      sx={{
        display: 'grid',
        gap: '16px',
        mb: '20px',
      }}
    >
      {kartu.map((k) => (
        <Box
          key={k.label}
          data-testid="kpi-card"
          sx={{
            background: MODERN.surface,
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            boxShadow: MODERN_SHADOW.sm,
            p: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            minWidth: 0,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: '8px',
                background: k.latar,
                color: k.warna,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <span className="material-icons" style={{ fontSize: 20 }}>
                {k.icon}
              </span>
            </Box>
            <Typography
              component="span"
              sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, minWidth: 0 }}
              title={k.label}
            >
              {k.label}
            </Typography>
          </Box>

          <Typography
            component="p"
            sx={{
              margin: 0,
              fontSize: '1.75rem',
              fontWeight: 700,
              color: MODERN.text,
              letterSpacing: '-0.02em',
              lineHeight: 1.1,
            }}
          >
            {k.value}
          </Typography>

          <Typography
            component="span"
            sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}
          >
            {k.caption}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
