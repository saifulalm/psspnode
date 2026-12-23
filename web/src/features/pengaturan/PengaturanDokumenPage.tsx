import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { apiGet, apiPut } from '../../api/client';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';

/**
 * Pengaturan Akses Dokumen — halaman administrator.
 *
 * Mengatur bagaimana berkas peserta boleh dibuka dari viewer:
 * - `bebas`          — tombol unduh langsung bekerja.
 * - `perlu_password` — unduh wajib memasukkan kata sandi unduh (default).
 * - `diblokir`       — dokumen hanya bisa dilihat, tak bisa diunduh.
 *
 * Kata sandi unduh disimpan server sebagai hash bcrypt; UI hanya tahu
 * apakah sudah disetel (`ada_password`). Mengosongkan kolom lalu menyimpan
 * mencabut kata sandi → unduhan terkunci rapat.
 *
 * Hanya administrator yang boleh membuka halaman ini (dijaga server lewat
 * `requireRole('administrator')`); route di App.tsx juga membatasinya.
 */

/** Bentuk pengaturan dari server. */
export interface PengaturanAksesDokumen {
  mode_unduh: 'bebas' | 'perlu_password' | 'diblokir';
  izinkan_klik_kanan: boolean;
  masa_tiket_detik: number;
  ada_password: boolean;
  catatan: string | null;
  updated_at: string | null;
  updated_by: number | null;
}

/** Label tiap mode unduh. */
const LABEL_MODE: Record<PengaturanAksesDokumen['mode_unduh'], string> = {
  bebas: 'Bebas — tombol unduh langsung bekerja',
  perlu_password: 'Perlu kata sandi — unduh setelah verifikasi kata sandi',
  diblokir: 'Diblokir — dokumen hanya bisa dilihat',
};

/** Keterangan singkat tiap mode. */
const KETERANGAN_MODE: Record<PengaturanAksesDokumen['mode_unduh'], string> = {
  bebas: 'Semua pengguna yang punya akses dapat mengunduh tanpa kata sandi.',
  perlu_password:
    'Pengguna harus memasukkan kata sandi unduh yang Anda setel di bawah sebelum berkas boleh disimpan.',
  diblokir: 'Tidak ada unduhan sama sekali — dokumen hanya tampil di viewer.',
};

/** Halaman pengaturan akses dokumen. */
export function PengaturanDokumenPage() {
  const qc = useQueryClient();
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<string | null>(null);
  const [passwordBaru, setPasswordBaru] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['dokumen-akses-pengaturan'],
    queryFn: () => apiGet<PengaturanAksesDokumen>('/api/dokumen-akses/pengaturan'),
  });

  const aturan = data?.data;

  /** Simpan mode & opsi lain. */
  const simpan = useMutation({
    mutationFn: (payload: Partial<PengaturanAksesDokumen>) =>
      apiPut<PengaturanAksesDokumen>('/api/dokumen-akses/pengaturan', payload),
    onSuccess: () => {
      setGalat(null);
      setSukses('Pengaturan tersimpan.');
      void qc.invalidateQueries({ queryKey: ['dokumen-akses-pengaturan'] });
    },
    onError: (err) => {
      setSukses(null);
      setGalat(pesanGalat(err, 'Gagal menyimpan pengaturan.'));
    },
  });

  /** Setel/cabut kata sandi unduh. */
  const setelPassword = useMutation({
    mutationFn: (password: string) =>
      apiPut<PengaturanAksesDokumen>('/api/dokumen-akses/password', { password }),
    onSuccess: () => {
      setGalat(null);
      setSukses('Kata sandi unduh diperbarui.');
      setPasswordBaru('');
      setKonfirmasi('');
      void qc.invalidateQueries({ queryKey: ['dokumen-akses-pengaturan'] });
    },
    onError: (err) => {
      setSukses(null);
      setGalat(pesanGalat(err, 'Gagal menyimpan kata sandi.'));
    },
  });

  const simpanPassword = () => {
    if (passwordBaru !== konfirmasi) {
      setSukses(null);
      setGalat('Konfirmasi kata sandi tidak sama.');
      return;
    }
    if (passwordBaru.length > 0 && passwordBaru.length < 8) {
      setSukses(null);
      setGalat('Kata sandi minimal 8 karakter.');
      return;
    }
    setelPassword.mutate(passwordBaru);
  };

  /** Gaya kotak panel. */
  const kotakPanel = {
    p: 2.5,
    borderRadius: `${MODERN_RADIUS.panel}px`,
    border: `1px solid ${MODERN.border}`,
    background: MODERN.surface,
  } as const;

  return (
    <ModernPage>
      <ModernPageHeader
        title="Pengaturan Akses Dokumen"
        eyebrow="ADMINISTRASI"
        headingLevel={4}
        subtitle="Atur bagaimana berkas peserta boleh dibuka, dilihat, dan diunduh."
      />

      <Stack spacing={2.5} sx={{ mt: 2 }}>
        {galat && <Alert severity="error">{galat}</Alert>}
        {sukses && <Alert severity="success">{sukses}</Alert>}

        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
          }}
        >
          <ModernStatCard
            label="Mode unduh"
            value={aturan ? LABEL_MODE[aturan.mode_unduh].split(' — ')[0] : '—'}
            icon="file_download"
          />
          <ModernStatCard
            label="Kata sandi unduh"
            value={aturan?.ada_password ? 'Sudah disetel' : 'Belum disetel'}
            icon={aturan?.ada_password ? 'lock' : 'lock_open'}
          />
          <ModernStatCard
            label="Masa tiket"
            value={aturan ? `${aturan.masa_tiket_detik} detik` : '—'}
            icon="schedule"
          />
        </Box>

        <Box sx={kotakPanel}>
          <Typography variant="h6" sx={{ mb: 2 }}>
            Kebijakan unduh
          </Typography>

          <FormControl fullWidth disabled={isLoading || simpan.isPending}>
            <InputLabel id="mode-unduh-label">Mode unduh</InputLabel>
            <Select
              labelId="mode-unduh-label"
              label="Mode unduh"
              value={aturan?.mode_unduh ?? 'perlu_password'}
              onChange={(e) =>
                simpan.mutate({
                  mode_unduh: e.target.value as PengaturanAksesDokumen['mode_unduh'],
                })
              }
            >
              {(Object.keys(LABEL_MODE) as PengaturanAksesDokumen['mode_unduh'][]).map(
                (mode) => (
                  <MenuItem key={mode} value={mode}>
                    {LABEL_MODE[mode]}
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>

          {aturan && (
            <Typography variant="body2" sx={{ mt: 1, color: MODERN.textMuted }}>
              {KETERANGAN_MODE[aturan.mode_unduh]}
            </Typography>
          )}

          <FormControlLabel
            sx={{ mt: 2, display: 'flex' }}
            control={
              <Switch
                checked={aturan?.izinkan_klik_kanan ?? false}
                disabled={isLoading || simpan.isPending}
                onChange={(e) => simpan.mutate({ izinkan_klik_kanan: e.target.checked })}
              />
            }
            label="Izinkan klik kanan di viewer dokumen"
          />
          <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
            Nonaktif (disarankan): viewer menutup menu klik kanan agar dokumen tidak mudah
            disimpan. Pembatasan ini lapisan tambahan — server tetap penentu utama.
          </Typography>

          <TextField
            sx={{ mt: 2 }}
            fullWidth
            type="number"
            label="Masa berlaku tiket unduh (detik)"
            value={aturan?.masa_tiket_detik ?? 120}
            disabled={isLoading || simpan.isPending}
            inputProps={{ min: 15, max: 900 }}
            onChange={(e) => {
              const nilai = Number(e.target.value);
              if (nilai >= 15 && nilai <= 900) simpan.mutate({ masa_tiket_detik: nilai });
            }}
            helperText="Berapa lama tautan unduh tetap sah sebelum kedaluwarsa (15–900 detik)."
          />

          {aturan?.updated_at && (
            <Typography variant="caption" sx={{ display: 'block', mt: 2, color: MODERN.textMuted }}>
              Terakhir diubah {new Date(aturan.updated_at).toLocaleString('id-ID')}
            </Typography>
          )}
        </Box>

        <Box sx={kotakPanel}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            Kata sandi unduh
          </Typography>
          <Typography variant="body2" sx={{ mb: 2, color: MODERN.textMuted }}>
            Kata sandi ini yang diminta saat pengguna menekan tombol unduh. Kosongkan kedua
            kolom lalu simpan untuk mencabut kata sandi (unduhan terkunci).
          </Typography>

          <Stack spacing={2}>
            <TextField
              fullWidth
              type="password"
              label="Kata sandi unduh baru"
              value={passwordBaru}
              onChange={(e) => setPasswordBaru(e.target.value)}
              autoComplete="new-password"
            />
            <TextField
              fullWidth
              type="password"
              label="Ulangi kata sandi"
              value={konfirmasi}
              onChange={(e) => setKonfirmasi(e.target.value)}
              autoComplete="new-password"
            />
            <Box>
              <Button
                variant="contained"
                onClick={simpanPassword}
                disabled={setelPassword.isPending}
              >
                {passwordBaru.length === 0 ? 'Cabut kata sandi' : 'Simpan kata sandi'}
              </Button>
            </Box>
          </Stack>
        </Box>
      </Stack>
    </ModernPage>
  );
}
