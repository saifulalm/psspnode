import { useMemo } from 'react';
import {
  Box,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import { MODERN, MODERN_RADIUS } from '../../../theme/modernTokens';
import { useAuthOptional } from '../../../auth/AuthContext';
import { useI18n } from '../../../i18n/I18nProvider';

/**
 * Header dashboard analisis & demografi (R25).
 *
 * Header ini dibangun DI DALAM halaman — bukan di `AppShell`. Alasannya:
 * `AppShell` dipakai bersama halaman paritas visual (`login`,
 * `passwordmanager`), dan menambah search/notifikasi/profil ke sana
 * menggerbang paritas. Jadi header dibuat sebagai elemen halaman.
 *
 * Isi:
 * - breadcrumb "Dashboard / Analisis & Demografi",
 * - search bar yang menyaring baris ringkasan (negara & kab/kota),
 * - tombol notifikasi — SEBUAH placeholder yang jujur: klik menampilkan
 *   tooltip "belum tersedia". Jangan pernah jadi kontrol yang mengaku
 *   bekerja padahal tak ada apa pun di belakangnya,
 * - avatar profil (nama saja) — read-only. Peran SENGAJA tidak ditampilkan:
 *   halaman yang bisa dibuka sudah menentukan perannya sendiri, jadi label
 *   peran hanya mengulang informasi yang sudah jelas.
 *
 * @param cari      Nilai pencarian aktif.
 * @param onCari    Callback saat nilai pencarian berubah.
 * @param children  Konten di bawah header (mis. ringkasan hasil pencarian).
 */
export function DashboardHeader({
  cari,
  onCari,
  children,
}: {
  cari: string;
  onCari: (nilai: string) => void;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  // `useAuthOptional` (bukan `useAuth`) supaya komponen ini juga bisa
  // dirender di luar provider — mis. pada test halaman yang tak butuh sesi.
  const { user } = useAuthOptional() ?? { user: null };

  /** Inisial untuk avatar — maksimal 2 huruf. */
  const inisial = useMemo(() => {
    const sumber = user?.name?.trim() || '';
    if (!sumber) return '?';
    const bagian = sumber.split(/\s+/).filter(Boolean);
    if (bagian.length === 1) return bagian[0].slice(0, 2).toUpperCase();
    return `${bagian[0][0]}${bagian[bagian.length - 1][0]}`.toUpperCase();
  }, [user?.name]);

  return (
    <Box sx={{ mb: '16px' }}>
      {/* Breadcrumb */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', mb: '8px' }}>
        <Typography sx={{ fontSize: 13, color: MODERN.textMuted }}>
          {t('demografi.header.dashboard')}
        </Typography>
        <Typography sx={{ fontSize: 13, color: MODERN.textMuted }}>/</Typography>
        <Typography sx={{ fontSize: 13, fontWeight: 600, color: MODERN.text }}>
          {t('demografi.header.analisis')}
        </Typography>
      </Box>

      {/* Baris judul + kontrol kanan */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="h1"
            sx={{
              fontSize: { xs: 20, md: 24 },
              fontWeight: 700,
              color: MODERN.text,
              letterSpacing: '-0.02em',
            }}
          >
            {t('demografi.judul')}
          </Typography>
          <Typography sx={{ fontSize: 13, color: MODERN.textMuted, mt: '4px' }}>
            {t('demografi.subjudul')}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            // Di layar sempit kontrol (search + notifikasi + profil) melebihi
            // lebar viewport; tanpa wrap, chip profil menonjol keluar dan
            // memunculkan scroll horizontal di seluruh halaman.
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            minWidth: 0,
            maxWidth: '100%',
          }}
        >
          {/* Pencarian */}
          <TextField
            size="small"
            value={cari}
            onChange={(event) => onCari(event.target.value)}
            placeholder={t('demografi.header.cariPlaceholder')}
            inputProps={{ 'aria-label': t('demografi.header.cariPlaceholder') }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlinedIcon sx={{ fontSize: 18, color: MODERN.textMuted }} />
                </InputAdornment>
              ),
            }}
            sx={{
              width: { xs: 160, sm: 240 },
              '& .MuiOutlinedInput-root': {
                fontSize: 13,
                borderRadius: `${MODERN_RADIUS.control}px`,
                background: MODERN.surface,
              },
            }}
          />

          {/* Notifikasi — placeholder jujur, bukan kontrol mati yang mengaku
              bekerja. */}
          <Tooltip title={t('demografi.header.notifikasiBelum')}>
            <span>
              <IconButton
                size="small"
                aria-label={t('demografi.header.notifikasiBelum')}
                sx={{
                  border: `1px solid ${MODERN.border}`,
                  background: MODERN.surface,
                  color: MODERN.textMuted,
                }}
              >
                <NotificationsNoneOutlinedIcon sx={{ fontSize: 20 }} />
              </IconButton>
            </span>
          </Tooltip>

          {/* Profil — read-only */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '4px 10px 4px 4px',
              border: `1px solid ${MODERN.border}`,
              borderRadius: `${MODERN_RADIUS.control}px`,
              background: MODERN.surface,
            }}
          >
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: MODERN.primary,
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: 12.5,
                fontWeight: 700,
              }}
            >
              {inisial}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: MODERN.text,
                  lineHeight: 1.2,
                  maxWidth: 140,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={user?.name ?? ''}
              >
                {user?.name ?? t('demografi.header.tanpaProfil')}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>

      {children}
    </Box>
  );
}
