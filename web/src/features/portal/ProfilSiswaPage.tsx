import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Skeleton,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import ContactPhoneRoundedIcon from '@mui/icons-material/ContactPhoneRounded';
import HomeWorkRoundedIcon from '@mui/icons-material/HomeWorkRounded';
import { ApiError } from '../../api/client';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { pesanGalat } from '../../lib/pesanGalat';
import { RUTE } from '../../lib/rute';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import {
  fetchPortalProfil,
  simpanPortalProfil,
  type PortalProfilData,
  type PortalProfilInput,
} from './api';

/**
 * Lengkapi Profil — kegiatan mandiri akun siswa.
 *
 * Akun siswa hanya bisa mengubah kontak dan domisili miliknya sendiri; nama,
 * NIK, dan email login tetap wewenang administrator. Setiap simpan
 * mengembalikan indikator kelengkapan terbaru langsung dari server.
 */

interface IsianProfil {
  notelp: string;
  alamat: string;
  provinsi: string;
  kabkota: string;
  jkelamin: string;
  tanggallahir: string;
}

const ISIAN_KOSONG: IsianProfil = {
  notelp: '',
  alamat: '',
  provinsi: '',
  kabkota: '',
  jkelamin: '',
  tanggallahir: '',
};

/** Tanggal ISO penuh → nilai untuk `<input type="date">`. */
function keTanggalInput(nilai: string | null): string {
  if (!nilai) return '';
  const sepuluh = nilai.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(sepuluh) ? sepuluh : '';
}

/** Tanggal ISO → "3 Desember 2001". */
function tanggalPanjang(nilai: string | null): string {
  if (!nilai) return '—';
  const tanggal = new Date(nilai);
  if (Number.isNaN(tanggal.getTime())) return '—';
  return tanggal.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function isianDari(data: PortalProfilData): IsianProfil {
  return {
    notelp: data.siswa.notelp ?? '',
    alamat: data.siswa.alamat ?? '',
    provinsi: data.siswa.provinsi ?? '',
    kabkota: data.siswa.kabkota ?? '',
    jkelamin: data.siswa.jkelamin ?? '',
    tanggallahir: keTanggalInput(data.siswa.tanggallahir),
  };
}

/** Validasi klien; aturan sama dengan skema server. */
function validasiIsian(isian: IsianProfil): Record<string, string> {
  const galat: Record<string, string> = {};
  const telepon = isian.notelp.trim();
  if (telepon !== '' && !/^[0-9+()\-\s]{6,25}$/.test(telepon)) {
    galat.notelp = 'Hanya angka, spasi, +, -, dan tanda kurung (6–25 karakter)';
  }
  if (isian.tanggallahir !== '') {
    const tanggal = new Date(`${isian.tanggallahir}T00:00:00Z`);
    if (Number.isNaN(tanggal.getTime())) {
      galat.tanggallahir = 'Tanggal tidak valid';
    } else if (tanggal.getTime() > Date.now()) {
      galat.tanggallahir = 'Tanggal lahir tidak boleh di masa depan';
    }
  }
  return galat;
}

function gayaInput() {
  return {
    '& .MuiOutlinedInput-root': {
      borderRadius: `${MODERN_RADIUS.control}px`,
      backgroundColor: MODERN.surface,
      fontSize: '0.875rem',
      minHeight: 44,
      '& fieldset': { borderColor: MODERN.border },
      '&:hover fieldset': { borderColor: '#CBD5E1' },
      '&.Mui-focused fieldset': { borderColor: MODERN.primary, borderWidth: 2 },
    },
    '& .MuiInputLabel-root': { fontSize: '0.875rem', color: MODERN.textMuted },
    '& .MuiFormHelperText-root': { fontSize: '0.75rem', mt: '6px' },
  } as const;
}

/** Bilah kelengkapan + daftar kolom yang belum terisi. */
function KartuKelengkapan({ data }: { data: PortalProfilData }) {
  const { persen, kosong, terisi, total } = data.kelengkapan;
  return (
    <Box
      sx={{
        p: { xs: '16px', sm: '20px' },
        borderRadius: `${MODERN_RADIUS.card}px`,
        border: `1px solid ${MODERN.border}`,
        bgcolor: MODERN.surface,
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
      }}
    >
      <Stack direction="row" alignItems="flex-end" justifyContent="space-between" gap="12px">
        <Box>
          <Typography
            component="p"
            sx={{
              m: 0,
              fontSize: '0.6875rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: MODERN.textMuted,
            }}
          >
            Kelengkapan profil
          </Typography>
          <Typography sx={{ mt: '6px', fontSize: '0.875rem', color: MODERN.textMuted }}>
            {terisi.length} dari {total} kolom terisi
          </Typography>
        </Box>
        <Typography
          sx={{
            fontSize: '2rem',
            fontWeight: 700,
            lineHeight: 1,
            color: persen >= 80 ? MODERN.success : MODERN.primary,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {persen}%
        </Typography>
      </Stack>

      <Box
        role="progressbar"
        aria-valuenow={persen}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Kelengkapan profil"
        sx={{ mt: '14px', height: 8, borderRadius: 999, bgcolor: MODERN.surfaceMuted, overflow: 'hidden' }}
      >
        <Box
          sx={{
            width: `${persen}%`,
            height: '100%',
            borderRadius: 999,
            bgcolor: persen >= 80 ? MODERN.success : MODERN.primary,
            transition: 'width 300ms ease-out',
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          }}
        />
      </Box>

      {kosong.length === 0 ? (
        <Typography sx={{ mt: '14px', fontSize: '0.8125rem', color: MODERN.success }}>
          Semua data profil sudah lengkap. Terima kasih.
        </Typography>
      ) : (
        <Box sx={{ mt: '14px' }}>
          <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            Yang masih perlu dilengkapi:
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', mt: '8px' }}>
            {kosong.map((label) => (
              <Box
                key={label}
                component="span"
                sx={{
                  px: '8px',
                  py: '3px',
                  borderRadius: `${MODERN_RADIUS.control}px`,
                  border: `1px dashed ${MODERN.border}`,
                  bgcolor: MODERN.warningLight,
                  color: MODERN.warning,
                  fontSize: '0.75rem',
                }}
              >
                {label}
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
}

/** Baris identitas tetap (tidak bisa diubah dari portal). */
function BarisIdentitas({ label, nilai }: { label: string; nilai: string }) {
  return (
    <Box sx={{ py: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
      <Typography sx={{ fontSize: '0.6875rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: MODERN.textMuted }}>
        {label}
      </Typography>
      <Typography sx={{ mt: '2px', fontSize: '0.875rem', color: MODERN.text, overflowWrap: 'anywhere' }}>
        {nilai || '—'}
      </Typography>
    </Box>
  );
}

export function ProfilSiswaPage() {
  const queryClient = useQueryClient();
  const profil = useQuery({
    queryKey: ['portal-profil'],
    queryFn: async () => (await fetchPortalProfil()).data,
    retry: 1,
  });

  const [isian, setIsian] = useState<IsianProfil>(ISIAN_KOSONG);
  const [awal, setAwal] = useState<IsianProfil>(ISIAN_KOSONG);
  const [galatKolom, setGalatKolom] = useState<Record<string, string>>({});
  const [galatServer, setGalatServer] = useState<string | null>(null);
  const [sukses, setSukses] = useState<string | null>(null);

  useEffect(() => {
    if (!profil.data) return;
    const dariServer = isianDari(profil.data);
    setAwal(dariServer);
    setIsian(dariServer);
  }, [profil.data]);

  const boleh = (kolom: keyof IsianProfil) => profil.data?.bolehDiubah.includes(kolom) === true;
  const payload = Object.fromEntries(
    (Object.keys(isian) as (keyof IsianProfil)[])
      .filter((kolom) => boleh(kolom) && isian[kolom].trim())
      .map((kolom) => [kolom, isian[kolom].trim()]),
  ) as PortalProfilInput;
  const kotor = Object.keys(payload).length > 0;

  const simpan = useMutation({
    mutationFn: (body: PortalProfilInput) => simpanPortalProfil(body),
    onSuccess: (hasil) => {
      setGalatServer(null);
      setGalatKolom({});
      const data = hasil.data;
      queryClient.setQueryData(['portal-profil'], data);
      setAwal(isianDari(data));
      setIsian(isianDari(data));
      setSukses(`Profil tersimpan. Kelengkapan sekarang ${data.kelengkapan.persen}%.`);
      void queryClient.invalidateQueries({ queryKey: ['portal'] });
    },
    onError: (kesalahan: unknown) => {
      if (kesalahan instanceof ApiError && kesalahan.fields) {
        setGalatKolom(kesalahan.fields);
      }
      if (kesalahan instanceof ApiError && kesalahan.status === 422 && !kesalahan.fields) {
        void profil.refetch();
      }
      setGalatServer(pesanGalat(kesalahan, 'Profil belum bisa disimpan'));
    },
  });

  const kirim = () => {
    const galatLokal = validasiIsian({ ...ISIAN_KOSONG, ...payload });
    if (Object.keys(galatLokal).length > 0) {
      setGalatKolom(galatLokal);
      setGalatServer(null);
      return;
    }
    setGalatKolom({});
    if (kotor && !simpan.isPending) simpan.mutate(payload);
  };

  const atur = (kunci: keyof IsianProfil) => (nilai: string) => {
    setIsian((sebelum) => ({ ...sebelum, [kunci]: nilai }));
    setGalatKolom((sebelum) => {
      if (!sebelum[kunci]) return sebelum;
      const berikut = { ...sebelum };
      delete berikut[kunci];
      return berikut;
    });
  };

  const galatMuat = profil.error;
  const navigate = useNavigate();
  const bukanSiswa =
    galatMuat instanceof ApiError && (galatMuat.status === 403 || galatMuat.status === 404);

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow="PORTAL MAHASISWA"
        title="Lengkapi profil"
        subtitle="Isi kolom yang masih kosong. Hubungi administrator untuk mengoreksi data tersimpan."
        meta={
          <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            Nama, NIK, dan email login hanya bisa diubah administrator.
          </Typography>
        }
        actions={
          <Button
            onClick={() => navigate(RUTE.portal)}
            startIcon={<ArrowBackRoundedIcon sx={{ fontSize: 17 }} />}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              minHeight: 44,
              px: '14px',
              borderRadius: `${MODERN_RADIUS.control}px`,
              color: MODERN.text,
              border: `1px solid ${MODERN.border}`,
              bgcolor: MODERN.surface,
              '&:hover': { bgcolor: MODERN.hover, borderColor: '#CBD5E1' },
            }}
          >
            Kembali ke portal
          </Button>
        }
      />

      {profil.isPending ? (
        <Stack gap="16px" sx={{ maxWidth: 880 }}>
          <Skeleton variant="rounded" height={132} sx={{ borderRadius: `${MODERN_RADIUS.card}px` }} />
          <Skeleton variant="rounded" height={300} sx={{ borderRadius: `${MODERN_RADIUS.card}px` }} />
        </Stack>
      ) : galatMuat ? (
        <Box sx={{ maxWidth: 620 }}>
          <Alert severity={bukanSiswa ? 'info' : 'error'} role="alert" sx={{ mb: '12px' }}>
            {bukanSiswa
              ? 'Halaman ini khusus akun mahasiswa. Bila akun Anda belum terhubung ke data mahasiswa, hubungi administrator PSSP.'
              : pesanGalat(galatMuat, 'Profil belum dapat dimuat')}
          </Alert>
          {!bukanSiswa ? (
            <Button
              onClick={() => void profil.refetch()}
              sx={{ textTransform: 'none', fontWeight: 600, minHeight: 44 }}
            >
              Coba lagi
            </Button>
          ) : null}
        </Box>
      ) : profil.data ? (
        <Box sx={{ display: 'grid', gap: '16px', maxWidth: 1040, alignItems: 'start' }}>
          <KartuKelengkapan data={profil.data} />

          <Box
            sx={{
              display: 'grid',
              gap: '16px',
              gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 320px' },
              alignItems: 'start',
            }}
          >
            <ModernCard
              title="Kontak & domisili"
              subtitle="Dipakai untuk undangan, pengiriman dokumen, dan konfirmasi beasiswa."
            >
              {galatServer ? (
                <Alert severity="error" role="alert" sx={{ mb: '14px', fontSize: '0.8125rem' }}>
                  {galatServer}
                </Alert>
              ) : null}

              <Box
                component="form"
                onSubmit={(event) => {
                  event.preventDefault();
                  kirim();
                }}
                sx={{ display: 'grid', gap: '16px' }}
              >
                <Box
                  sx={{
                    display: 'grid',
                    gap: '16px',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                  }}
                >
                  <TextField
                    label="Nomor telepon / WhatsApp"
                    value={isian.notelp}
                    disabled={!boleh('notelp') || simpan.isPending}
                    onChange={(event) => atur('notelp')(event.target.value)}
                    error={Boolean(galatKolom.notelp)}
                    helperText={galatKolom.notelp ?? 'Contoh: +62 812 3456 7890'}
                    size="small"
                    fullWidth
                    sx={gayaInput()}
                    InputProps={{
                      startAdornment: (
                        <Box sx={{ mr: '8px', display: 'flex', color: MODERN.textMuted }}>
                          <ContactPhoneRoundedIcon sx={{ fontSize: 18 }} />
                        </Box>
                      ),
                    }}
                  />
                  <TextField
                    select
                    label="Jenis kelamin"
                    value={isian.jkelamin}
                    disabled={!boleh('jkelamin') || simpan.isPending}
                    onChange={(event) => atur('jkelamin')(event.target.value)}
                    error={Boolean(galatKolom.jkelamin)}
                    helperText={galatKolom.jkelamin ?? ' '}
                    size="small"
                    fullWidth
                    sx={gayaInput()}
                  >
                    <MenuItem value="">Belum diisi</MenuItem>
                    <MenuItem value="Pria">Pria</MenuItem>
                    <MenuItem value="Wanita">Wanita</MenuItem>
                  </TextField>
                  <TextField
                    label="Provinsi"
                    value={isian.provinsi}
                    disabled={!boleh('provinsi') || simpan.isPending}
                    onChange={(event) => atur('provinsi')(event.target.value)}
                    error={Boolean(galatKolom.provinsi)}
                    helperText={galatKolom.provinsi ?? 'Provinsi asal / domisili saat ini'}
                    size="small"
                    fullWidth
                    sx={gayaInput()}
                  />
                  <TextField
                    label="Kabupaten / kota"
                    value={isian.kabkota}
                    disabled={!boleh('kabkota') || simpan.isPending}
                    onChange={(event) => atur('kabkota')(event.target.value)}
                    error={Boolean(galatKolom.kabkota)}
                    helperText={galatKolom.kabkota ?? ' '}
                    size="small"
                    fullWidth
                    sx={gayaInput()}
                  />
                  <TextField
                    label="Tanggal lahir"
                    type="date"
                    value={isian.tanggallahir}
                    disabled={!boleh('tanggallahir') || simpan.isPending}
                    onChange={(event) => atur('tanggallahir')(event.target.value)}
                    error={Boolean(galatKolom.tanggallahir)}
                    helperText={galatKolom.tanggallahir ?? ' '}
                    size="small"
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    sx={gayaInput()}
                  />
                </Box>

                <TextField
                  label="Alamat lengkap"
                  value={isian.alamat}
                  disabled={!boleh('alamat') || simpan.isPending}
                  onChange={(event) => atur('alamat')(event.target.value)}
                  error={Boolean(galatKolom.alamat)}
                  helperText={galatKolom.alamat ?? 'Jalan, nomor, RT/RW, kelurahan, kode pos (opsional).'}
                  multiline
                  minRows={3}
                  size="small"
                  fullWidth
                  sx={gayaInput()}
                />

                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '10px',
                    pt: '4px',
                    borderTop: `1px solid ${MODERN.rowDivider}`,
                  }}
                >
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={simpan.isPending || !kotor || Object.keys(galatKolom).length > 0}
                    startIcon={
                      simpan.isPending ? <CircularProgress size={14} sx={{ color: '#FFFFFF' }} /> : undefined
                    }
                    sx={{
                      textTransform: 'none',
                      fontWeight: 700,
                      minHeight: 44,
                      px: '20px',
                      borderRadius: `${MODERN_RADIUS.control}px`,
                      bgcolor: MODERN.primary,
                      boxShadow: 'none',
                      '&:hover': { bgcolor: MODERN.primaryDark, boxShadow: 'none' },
                      '&.Mui-disabled': { bgcolor: '#CBD5E1', color: '#FFFFFF' },
                    }}
                  >
                    {simpan.isPending ? 'Menyimpan…' : 'Simpan perubahan'}
                  </Button>
                  <Button
                    onClick={() => {
                      setIsian(awal);
                      setGalatKolom({});
                      setGalatServer(null);
                    }}
                    disabled={!kotor || simpan.isPending}
                    sx={{ textTransform: 'none', fontWeight: 600, minHeight: 44, color: MODERN.text }}
                  >
                    Batalkan perubahan
                  </Button>
                  <Typography sx={{ ml: 'auto', fontSize: '0.75rem', color: MODERN.textMuted }}>
                    {kotor ? 'Ada perubahan yang belum disimpan.' : 'Belum ada perubahan.'}
                  </Typography>
                </Box>
              </Box>
            </ModernCard>

            <Stack gap="16px">
              <ModernCard
                title="Identitas tetap"
                subtitle="Hubungi administrator PSSP bila data ini keliru."
              >
                <BarisIdentitas label="Nama lengkap" nilai={profil.data.siswa.nama} />
                <BarisIdentitas label="NIK" nilai={profil.data.siswa.nik ?? '—'} />
                <BarisIdentitas label="Email" nilai={profil.data.siswa.email} />
                <BarisIdentitas
                  label="Tanggal lahir tercatat"
                  nilai={tanggalPanjang(profil.data.siswa.tanggallahir)}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', pt: '12px', color: MODERN.textMuted }}>
                  <BadgeRoundedIcon sx={{ fontSize: 16 }} />
                  <Typography sx={{ fontSize: '0.75rem' }}>
                    Data akademik dan beasiswa tidak diubah dari halaman ini.
                  </Typography>
                </Box>
              </ModernCard>

              <ModernCard
                title="Kenapa perlu dilengkapi?"
                subtitle="Data kontak yang benar mempercepat tiga hal."
              >
                <Stack gap="10px">
                  {[
                    ['Undangan & informasi beasiswa', 'Pemberitahuan resmi dikirim ke kontak yang aktif.'],
                    ['Pengiriman dokumen', 'Alamat dipakai saat dokumen harus dikirim fisik.'],
                    ['Konfirmasi darurat', 'Nomor telepon dipakai bila ada hal mendesak.'],
                  ].map(([judul, isi]) => (
                    <Box key={judul} sx={{ display: 'flex', gap: '10px' }}>
                      <Box
                        sx={{
                          width: 30,
                          height: 30,
                          flex: '0 0 auto',
                          display: 'grid',
                          placeItems: 'center',
                          borderRadius: `${MODERN_RADIUS.control}px`,
                          bgcolor: MODERN.primaryLight,
                          color: MODERN.primary,
                        }}
                      >
                        <HomeWorkRoundedIcon sx={{ fontSize: 16 }} />
                      </Box>
                      <Box>
                        <Typography sx={{ fontSize: '0.8125rem', fontWeight: 600, color: MODERN.text }}>
                          {judul}
                        </Typography>
                        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, lineHeight: 1.5 }}>
                          {isi}
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                </Stack>
              </ModernCard>
            </Stack>
          </Box>
        </Box>
      ) : null}

      <Snackbar
        open={Boolean(sukses)}
        autoHideDuration={4000}
        onClose={() => setSukses(null)}
        message={sukses ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </ModernPage>
  );
}