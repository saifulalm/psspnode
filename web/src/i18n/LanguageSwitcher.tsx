import { Box, Typography } from '@mui/material';
import { useI18n } from './I18nProvider';
import { MODERN, MODERN_RADIUS } from '../theme/modernTokens';

/**
 * Switch bahasa ID / EN di topbar.
 *
 * Dua tombol kecil dengan `aria-pressed`, bukan dropdown: hanya dua
 * pilihan, jadi satu klik cukup dan status aktif selalu terlihat.
 */
export function LanguageSwitcher() {
  const { bahasa, setBahasa, t } = useI18n();
  const pilihan: Array<{ nilai: 'id' | 'en'; label: string; judul: string }> = [
    { nilai: 'id', label: 'ID', judul: 'Bahasa Indonesia' },
    { nilai: 'en', label: 'EN', judul: 'English' },
  ];

  return (
    <Box
      role="group"
      aria-label={t('switcher.label')}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
        p: '2px',
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.control}px`,
        bgcolor: MODERN.surfaceMuted,
      }}
    >
      {pilihan.map((item) => {
        const aktif = bahasa === item.nilai;
        return (
          <Box
            key={item.nilai}
            component="button"
            type="button"
            onClick={() => setBahasa(item.nilai)}
            aria-pressed={aktif}
            aria-label={item.judul}
            sx={{
              border: 0,
              cursor: 'pointer',
              fontFamily: 'inherit',
              height: 28,
              minWidth: 32,
              px: '7px',
              borderRadius: '6px',
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '.04em',
              bgcolor: aktif ? MODERN.surface : 'transparent',
              color: aktif ? MODERN.primary : MODERN.textMuted,
              boxShadow: aktif ? '0 1px 2px rgba(15, 23, 42, 0.12)' : 'none',
              '&:hover': { color: MODERN.text },
              '&:focus-visible': { outline: `2px solid ${MODERN.primary}`, outlineOffset: 1 },
            }}
          >
            {item.label}
          </Box>
        );
      })}
      <Typography component="span" sx={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }}>
        {bahasa === 'id' ? 'Bahasa Indonesia' : 'English'}
      </Typography>
    </Box>
  );
}
