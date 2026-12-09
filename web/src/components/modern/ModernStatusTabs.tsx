import { Box, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Tab filter status gaya modern (R13).
 *
 * Dipakai untuk filter cepat "Status Pembayaran" (Belum Dibayar / Siap
 * Dibayar / Sudah Dibayar) pada halaman Invoice & Transkrip — padanan
 * modern dari 3 sub-halaman legacy (`belum_dibayar`, `siap_dibayar`,
 * `sudah_dibayar`).
 *
 * Sifat:
 * - **pill penuh** (radius 9999px) — penanda filter cepat, bukan navigasi,
 * - tiap tab bisa menampilkan **jumlah** (badge) supaya pengguna tahu
 *   berapa data di tiap status,
 * - state aktif pakai warna primer; state tak aktif netral.
 *
 * Kontrol: komponen ini murni presentasi — nilainya dikelola halaman induk.
 */

/** Definisi satu tab. */
export interface StatusTab {
  /** Nilai tab (dikembalikan ke `onChange`). */
  value: string;
  /** Label yang ditampilkan. */
  label: string;
  /** Jumlah data pada status ini (opsional). */
  count?: number;
}

/** Props ModernStatusTabs. */
export interface ModernStatusTabsProps {
  /** Daftar tab. */
  tabs: StatusTab[];
  /** Nilai tab aktif. */
  value: string;
  /** Dipanggil saat tab diklik. */
  onChange: (value: string) => void;
  /** Label grup (opsional, ditampilkan di kiri). */
  label?: string;
}

/**
 * Deretan tab filter status.
 *
 * @param props Props komponen.
 */
export function ModernStatusTabs({ tabs, value, onChange, label }: ModernStatusTabsProps) {
  return (
    <Box
      role="tablist"
      aria-label={label ?? 'Filter status'}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '8px',
      }}
    >
      {label ? (
        <Typography
          component="span"
          sx={{ fontSize: '0.75rem', fontWeight: 600, color: MODERN.textMuted, mr: '2px' }}
        >
          {label}
        </Typography>
      ) : null}

      {tabs.map((tab) => {
        const aktif = tab.value === value;
        return (
          <Box
            key={tab.value}
            role="tab"
            tabIndex={0}
            aria-selected={aktif}
            onClick={() => onChange(tab.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onChange(tab.value);
              }
            }}
            data-testid={`status-tab-${tab.value || 'all'}`}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: `${MODERN_RADIUS.pill}px`,
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              userSelect: 'none',
              border: `1px solid ${aktif ? MODERN.primary : MODERN.border}`,
              background: aktif ? MODERN.primary : MODERN.surface,
              color: aktif ? '#fff' : MODERN.textTable,
              boxShadow: aktif ? MODERN_SHADOW.sm : 'none',
              transition: 'background 140ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms',
              '&:hover': {
                background: aktif ? MODERN.primaryDark : MODERN.hover,
                borderColor: aktif ? MODERN.primaryDark : MODERN.textMuted,
              },
              '&:focus-visible': {
                outline: `2px solid ${MODERN.primary}`,
                outlineOffset: '2px',
              },
            }}
          >
            {tab.label}
            {typeof tab.count === 'number' ? (
              <Box
                component="span"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: 18,
                  height: 18,
                  padding: '0 5px',
                  borderRadius: `${MODERN_RADIUS.pill}px`,
                  fontSize: '0.625rem',
                  fontWeight: 700,
                  background: aktif ? 'rgba(255,255,255,.22)' : MODERN.surfaceMuted,
                  color: aktif ? '#fff' : MODERN.textMuted,
                }}
              >
                {tab.count}
              </Box>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
}
