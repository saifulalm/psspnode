import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { apiGet, apiPost } from '../../api/client';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';

/**
 * Viewer dokumen aman.
 *
 * Prinsipnya: dokumen **dilihat**, bukan diunduh. Karena itu:
 * 1. Berkas dirender di dalam iframe/`<img>` dengan URL `/api/uploads/<nama>`
 *    (`Content-Disposition: inline`), jadi tak muncul tombol unduh bawaan.
 * 2. Menu klik kanan ditutup pada area viewer kecuali administrator
 *    mengizinkannya lewat pengaturan.
 * 3. Tombol **Unduh** hanya muncul bila pengaturan mengizinkan; menekannya
 *    meminta kata sandi unduh, lalu server menerbitkan tautan sekali pakai.
 *
 * Server tetap penentu utama: `/api/uploads/<nama>?unduh=1` menolak
 * permintaan tanpa tiket unduh yang sah — memblokir menu browser hanya
 * lapisan tambahan.
 */

/** Props ViewerDokumen. */
export interface ViewerDokumenProps {
  /** Nama berkas yang akan ditampilkan; null = viewer tertutup. */
  nama: string | null;
  /** Judul dialog (mis. nama siswa). */
  judul?: string;
  /** Tutup viewer. */
  onTutup: () => void;
}

/** Pengaturan akses dari server. */
interface PengaturanAkses {
  mode_unduh: 'bebas' | 'perlu_password' | 'diblokir';
  izinkan_klik_kanan: boolean;
  masa_tiket_detik: number;
  ada_password: boolean;
}

/** Ekstensi yang aman dirender inline (bukan diunduh). */
function jenisPratinjau(nama: string): 'pdf' | 'gambar' | 'lain' {
  const ext = nama.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'].includes(ext)) return 'gambar';
  return 'lain';
}

/**
 * Dialog viewer dokumen dengan gerbang kata sandi unduh.
 *
 * @param props Props viewer.
 */
export function ViewerDokumen({ nama, judul, onTutup }: ViewerDokumenProps) {
  const [password, setPassword] = useState('');
  const [galat, setGalat] = useState<string | null>(null);
  const [tautanUnduh, setTautanUnduh] = useState<string | null>(null);
  const [mintaPassword, setMintaPassword] = useState(false);

  const buka = Boolean(nama);

  // Pengaturan akses dibaca saat viewer dibuka — menentukan apakah tombol
  // unduh tampil dan apakah klik kanan diblokir.
  const { data: pengaturan } = useQuery({
    queryKey: ['dokumen-akses-pengaturan'],
    queryFn: () => apiGet<PengaturanAkses>('/api/dokumen-akses/pengaturan'),
    enabled: buka,
    staleTime: 30_000,
  });

  const aturan = pengaturan?.data;

  // Reset state tiap ganti berkas.
  useEffect(() => {
    setPassword('');
    setGalat(null);
    setTautanUnduh(null);
    setMintaPassword(false);
  }, [nama]);

  // Minta tiket unduh dengan kata sandi.
  const mintaTiket = useMutation({
    mutationFn: (isi: { filename: string; password: string }) =>
      apiPost<{ url: string }>('/api/dokumen-akses/verifikasi', isi),
    onSuccess: (res) => {
      setGalat(null);
      setMintaPassword(false);
      setTautanUnduh(res.data.url);
      // Tautan sekali pakai → langsung buka; tiket gugur setelah dipakai.
      window.location.href = res.data.url;
    },
    onError: (err) => {
      setGalat(pesanGalat(err, 'Kata sandi unduh salah.'));
    },
  });

  if (!nama) return null;

  const url = `/api/uploads/${encodeURIComponent(nama)}`;
  const jenis = jenisPratinjau(nama);
  const blokirKlikKanan = aturan ? !aturan.izinkan_klik_kanan : true;
  const bolehUnduh = aturan && aturan.mode_unduh !== 'diblokir';

  return (
    <Dialog open={buka} onClose={onTutup} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" noWrap title={nama}>
            {judul ?? nama}
          </Typography>
          <Typography variant="caption" sx={{ color: MODERN.textMuted }} noWrap>
            {nama}
          </Typography>
        </Box>
      </DialogTitle>

      <DialogContent
        dividers
        // Lapisan tambahan: tutup menu klik kanan di area viewer.
        onContextMenu={(e) => {
          if (blokirKlikKanan) e.preventDefault();
        }}
        sx={{
          background: MODERN.canvas,
          minHeight: { xs: 320, sm: 520 },
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          // Lapisan tambahan: cegah seleksi & drag berkas keluar viewer.
          userSelect: blokirKlikKanan ? 'none' : 'auto',
        }}
      >
        {jenis === 'pdf' && (
          <Box
            component="iframe"
            src={url}
            title={nama}
            sx={{
              width: '100%',
              height: { xs: 360, sm: 640 },
              border: 'none',
              borderRadius: `${MODERN_RADIUS.control}px`,
              background: '#fff',
            }}
          />
        )}

        {jenis === 'gambar' && (
          <Box
            component="img"
            src={url}
            alt={nama}
            draggable={!blokirKlikKanan}
            sx={{
              maxWidth: '100%',
              maxHeight: { xs: 360, sm: 640 },
              objectFit: 'contain',
              borderRadius: `${MODERN_RADIUS.control}px`,
            }}
          />
        )}

        {jenis === 'lain' && (
          <Alert severity="info" sx={{ maxWidth: 480 }}>
            Jenis berkas ini tidak punya pratinjau di browser. Gunakan tombol unduh
            {bolehUnduh ? ' (perlu kata sandi) ' : ' '}
            bila tersedia.
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, gap: 1, flexWrap: 'wrap' }}>
        {galat && (
          <Alert severity="error" sx={{ flex: 1, minWidth: 200 }}>
            {galat}
          </Alert>
        )}

        {mintaPassword && (
          <Stack direction="row" spacing={1} sx={{ flex: 1, minWidth: 260 }}>
            <TextField
              size="small"
              type="password"
              label="Kata sandi unduh"
              value={password}
              autoFocus
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && password) {
                  mintaTiket.mutate({ filename: nama, password });
                }
              }}
            />
            <Button
              variant="contained"
              disabled={!password || mintaTiket.isPending}
              onClick={() => mintaTiket.mutate({ filename: nama, password })}
              startIcon={mintaTiket.isPending ? <CircularProgress size={16} /> : null}
            >
              Buka
            </Button>
          </Stack>
        )}

        <Box sx={{ flex: mintaPassword ? 0 : 1 }} />

        {bolehUnduh && !mintaPassword && (
          <Button
            variant="outlined"
            onClick={() => {
              if (aturan?.mode_unduh === 'bebas') {
                window.location.href = `${url}?unduh=1`;
                return;
              }
              setMintaPassword(true);
            }}
            disabled={!aturan?.ada_password && aturan?.mode_unduh === 'perlu_password'}
            title={
              aturan?.mode_unduh === 'perlu_password' && !aturan?.ada_password
                ? 'Administrator belum menyetel kata sandi unduh'
                : undefined
            }
          >
            Unduh
          </Button>
        )}

        {tautanUnduh && (
          <Typography variant="caption" sx={{ color: MODERN.success }}>
            Tautan unduh diterbitkan.
          </Typography>
        )}

        <Button onClick={onTutup}>Tutup</Button>
      </DialogActions>
    </Dialog>
  );
}
