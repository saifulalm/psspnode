import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { RUTE } from '../../lib/rute';
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  IconButton,
  Skeleton,
  Snackbar,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { apiDelete, apiGet } from '../../api/client';
import { useAuthOptional } from '../../auth/AuthContext';
import { CampusStage } from '../atrium/CampusStage';
import {
  KonfirmasiHapusDialog,
  UniversitasFormDialog,
  type UniversitasAwal,
} from '../akademik/AkademikFormDialog';
import {
  PETA,
  PETA_PAGE as ATRIUM,
  PETA_DISPLAY_FONT as ATRIUM_DISPLAY_FONT,
  PETA_RADIUS as ATRIUM_RADIUS,
  PETA_TEXT_FONT as ATRIUM_TEXT_FONT,
} from '../../theme/petaTenang';

/**
 * Profil Universitas — permukaan "Peta Tenang".
 *
 * Kanvas kertas hangat, satu panggung maket teal sebagai fokus, angka kunci
 * di sekelilingnya, lalu katalog kampus dalam kartu bergaris rambut. Semua
 * angka berasal dari API (bukan contoh).
 */

interface RingkasanAkademik {
  totalUniversitas: number;
  totalJurusan: number;
  totalMahasiswaAktif: number;
  totalKampusMahasiswa: number;
  kampusTanpaKatalog: number;
  perNegara: { negara: string; total: number }[];
  perKampus: { universitas: string; total: number; jurusan: number; terdaftar: boolean }[];
}

interface UniversitasBaris {
  id: number;
  nama_universitas: string;
  status_universitas: string | null;
  negara: string | null;
  negara_bagian: string | null;
  website_universitas: string | null;
  jumlahJurusan: number;
  mahasiswaAktif?: number;
  jurusan: { id: number; jurusan: string; mahasiswaAktif?: number }[];
}

interface HalamanData<T> {
  data: T[];
  meta?: { total: number; page: number; limit: number; pages: number };
}

/** Format angka Indonesia. */
function angka(nilai: number): string {
  return new Intl.NumberFormat('id-ID').format(nilai);
}

/** Label kecil berhuruf jarak lebar. */
function Eyebrow({ children }: { children: string }) {
  return (
    <Typography
      component="p"
      sx={{
        m: 0,
        mb: '14px',
        fontFamily: ATRIUM_TEXT_FONT,
        fontSize: '11px',
        fontWeight: 600,
        letterSpacing: '0.2em',
        textTransform: 'uppercase',
        color: ATRIUM.accent,
      }}
    >
      {children}
    </Typography>
  );
}

/** Kartu mitra kampus. */
function KartuKampus({
  kampus,
  onUbah,
  onHapus,
}: {
  kampus: UniversitasBaris;
  onUbah?: () => void;
  onHapus?: () => void;
}) {
  const lokasi = [kampus.negara_bagian, kampus.negara].filter(Boolean).join(', ');
  const tampil = kampus.jurusan.slice(0, 3);
  const sisa = kampus.jumlahJurusan - tampil.length;

  return (
    <Box
      component="article"
      sx={{
        height: '100%',
        p: '20px',
        borderRadius: `${ATRIUM_RADIUS.card}px`,
        bgcolor: ATRIUM.surface,
        border: `1px solid ${ATRIUM.border}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        transition: 'border-color 160ms ease-out, transform 160ms ease-out',
        '&:hover': { borderColor: ATRIUM.borderStrong, transform: 'translateY(-2px)' },
        '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } },
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap="12px">
        <Typography
          component="h3"
          sx={{
            m: 0,
            fontFamily: ATRIUM_DISPLAY_FONT,
            fontSize: '20px',
            lineHeight: 1.25,
            color: ATRIUM.text,
          }}
        >
          {kampus.nama_universitas}
        </Typography>
        <Stack direction="row" alignItems="center" gap="4px" sx={{ flexShrink: 0 }}>
          {kampus.status_universitas ? (
            <Chip
              label={kampus.status_universitas}
              size="small"
              sx={{
                bgcolor: ATRIUM.accentSoft,
                color: ATRIUM.accent,
                fontFamily: ATRIUM_TEXT_FONT,
                fontSize: '11px',
                borderRadius: `${ATRIUM_RADIUS.control}px`,
                flexShrink: 0,
              }}
            />
          ) : null}
          {onUbah ? (
            <Tooltip title="Ubah data kampus">
              <IconButton
                aria-label={`Ubah ${kampus.nama_universitas}`}
                onClick={onUbah}
                size="small"
                sx={{
                  color: ATRIUM.muted,
                  '&:hover': { color: ATRIUM.accentDark, bgcolor: ATRIUM.surfaceRaised },
                  '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 1 },
                }}
              >
                <EditOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          ) : null}
          {onHapus ? (
            <Tooltip title="Hapus kampus">
              <IconButton
                aria-label={`Hapus ${kampus.nama_universitas}`}
                onClick={onHapus}
                size="small"
                sx={{
                  color: ATRIUM.muted,
                  '&:hover': { color: PETA.danger, bgcolor: PETA.dangerSoft },
                  '&:focus-visible': { outline: `2px solid ${PETA.danger}`, outlineOffset: 1 },
                }}
              >
                <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          ) : null}
        </Stack>
      </Stack>

      <Typography
        sx={{
          m: 0,
          fontFamily: ATRIUM_TEXT_FONT,
          fontSize: '13px',
          color: ATRIUM.muted,
        }}
      >
        {lokasi || 'Lokasi belum diisi'} · {angka(kampus.jumlahJurusan)} jurusan
      </Typography>

      <Stack direction="row" alignItems="center" gap="8px">
        <Box
          component="span"
          aria-hidden="true"
          sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: ATRIUM.accent, flexShrink: 0 }}
        />
        <Typography
          sx={{ m: 0, fontFamily: ATRIUM_TEXT_FONT, fontSize: '12.5px', color: ATRIUM.muted }}
        >
          <Box component="span" sx={{ color: ATRIUM.text, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
            {angka(kampus.mahasiswaAktif ?? 0)}
          </Box>{' '}
          mahasiswa aktif sekarang
        </Typography>
      </Stack>

      <Stack direction="row" flexWrap="wrap" gap="6px" sx={{ mt: 'auto' }}>
        {tampil.map((item) => (
          <Box
            key={item.id}
            component="span"
            sx={{
              px: '8px',
              py: '4px',
              borderRadius: `${ATRIUM_RADIUS.control}px`,
              border: `1px solid ${ATRIUM.border}`,
              color: ATRIUM.muted,
              fontFamily: ATRIUM_TEXT_FONT,
              fontSize: '11.5px',
            }}
          >
            {item.jurusan}
          </Box>
        ))}
        {sisa > 0 ? (
          <Box
            component="span"
            sx={{
              px: '8px',
              py: '4px',
              color: ATRIUM.accent,
              fontFamily: ATRIUM_TEXT_FONT,
              fontSize: '11.5px',
            }}
          >
            +{sisa} lainnya
          </Box>
        ) : null}
      </Stack>
    </Box>
  );
}

/** Kartu angka ringkas. */
function KartuAngka({ nilai, label }: { nilai: number; label: string }) {
  return (
    <Box
      sx={{
        py: '18px',
        pr: '18px',
        borderTop: `1px solid ${ATRIUM.borderStrong}`,
      }}
    >
      <Typography
        component="p"
        sx={{
          m: 0,
          fontFamily: ATRIUM_DISPLAY_FONT,
          fontSize: { xs: '32px', md: '42px' },
          lineHeight: 1,
          color: ATRIUM.text,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {angka(nilai)}
      </Typography>
      <Typography
        component="p"
        sx={{
          m: 0,
          mt: '8px',
          fontFamily: ATRIUM_TEXT_FONT,
          fontSize: '12px',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: ATRIUM.faint,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}

/**
 * Halaman Profil Universitas.
 */
export function ProfilUniversitasPage() {
  const ringkasanQuery = useQuery({
    queryKey: ['akademik-ringkasan'],
    queryFn: async () => {
      const response = await apiGet<RingkasanAkademik>('/api/akademik/ringkasan');
      return response.data;
    },
  });

  const kampusQuery = useQuery({
    queryKey: ['akademik-universitas-profil'],
    queryFn: async () => {
      const response = await apiGet<UniversitasBaris[]>(
        '/api/universitas?limit=60&orderby=nama_universitas&ordertype=asc',
      );
      return { data: response.data, meta: response.meta } satisfies HalamanData<UniversitasBaris>;
    },
  });

  const ringkasan = ringkasanQuery.data;
  const daftar = kampusQuery.data?.data ?? [];
  const galat = ringkasanQuery.error ?? kampusQuery.error;
  const memuat = ringkasanQuery.isPending || kampusQuery.isPending;

  const auth = useAuthOptional();
  const can = auth?.can ?? (() => false);
  const bolehTambah = can('universitas', 'add');
  const bolehUbah = can('universitas', 'edit');
  const bolehHapus = can('universitas', 'delete');

  const [formBuka, setFormBuka] = useState(false);
  const [suntingan, setSuntingan] = useState<UniversitasAwal | null>(null);
  const [hapusTarget, setHapusTarget] = useState<UniversitasBaris | null>(null);
  const [menghapus, setMenghapus] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  useEffect(() => {
    setHapusTarget(null);
    setMenghapus(false);
  }, []);

  const segarkan = () => {
    void ringkasanQuery.refetch();
    void kampusQuery.refetch();
  };

  const konfirmasiHapus = async () => {
    if (!hapusTarget) return;
    setMenghapus(true);
    try {
      await apiDelete(`/api/universitas/${hapusTarget.id}`);
      setPesan(`${hapusTarget.nama_universitas} dihapus dari katalog.`);
      setHapusTarget(null);
      segarkan();
    } catch (galatHapus: unknown) {
      setPesan(
        galatHapus instanceof Error ? galatHapus.message : 'Universitas gagal dihapus',
      );
    } finally {
      setMenghapus(false);
    }
  };

  return (
    <Box
      sx={{
        bgcolor: ATRIUM.stage,
        color: ATRIUM.text,
        fontFamily: ATRIUM_TEXT_FONT,
        borderRadius: '8px',
        overflow: 'hidden',
      }}
    >
      {/* ——— Panggung ——— */}
      <Box
        component="section"
        aria-labelledby="atrium-headline"
        sx={{
          px: { xs: '20px', md: '48px' },
          pt: { xs: '36px', md: '64px' },
          pb: { xs: '32px', md: '48px' },
          background: `radial-gradient(1200px 520px at 78% 12%, rgba(14,116,144,0.07), transparent 70%)`,
        }}
      >
        <Grid container spacing={{ xs: 3, md: 6 }} alignItems="center">
          <Grid size={{ xs: 12, lg: 5 }}>
            <Eyebrow>Profil Kampus</Eyebrow>
            <Typography
              id="atrium-headline"
              component="h1"
              sx={{
                m: 0,
                fontFamily: ATRIUM_DISPLAY_FONT,
                fontWeight: 600,
                fontSize: { xs: '32px', sm: '42px', md: '52px' },
                lineHeight: 1.06,
                letterSpacing: '-0.03em',
                color: ATRIUM.text,
                maxWidth: '16ch',
              }}
            >
              Kampus tujuan beasiswa, lengkap dengan jurusan dan mahasiswa aktifnya.
            </Typography>
            <Typography
              sx={{
                mt: '20px',
                mb: 0,
                maxWidth: '46ch',
                fontSize: '15.5px',
                lineHeight: 1.65,
                color: ATRIUM.muted,
              }}
            >
              Setiap kampus menampilkan jumlah mahasiswa aktif dan program studi
              yang mereka tempuh. Pilih satu kampus untuk melihat rinciannya,
              langsung dari data PSSP.
            </Typography>

            <Stack direction={{ xs: 'column', sm: 'row' }} gap="12px" sx={{ mt: '28px' }}>
              <Button
                component={Link}
                to={RUTE.jurusan}
                variant="contained"
                disableElevation
                sx={{
                  bgcolor: ATRIUM.accent,
                  color: '#FFFFFF',
                  fontFamily: ATRIUM_TEXT_FONT,
                  fontWeight: 600,
                  fontSize: '14px',
                  textTransform: 'none',
                  px: '22px',
                  py: '12px',
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  minHeight: 44,
                  '&:hover': { bgcolor: PETA.accentDark },
                  '&:focus-visible': { outline: `2px solid ${ATRIUM.text}`, outlineOffset: 2 },
                }}
              >
                Jelajahi jurusan
              </Button>
              <Button
                component="a"
                href="#jejaring-kampus"
                sx={{
                  color: ATRIUM.text,
                  fontFamily: ATRIUM_TEXT_FONT,
                  fontSize: '14px',
                  textTransform: 'none',
                  px: '18px',
                  py: '12px',
                  minHeight: 44,
                  border: `1px solid ${ATRIUM.borderStrong}`,
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  '&:hover': { borderColor: ATRIUM.accent, bgcolor: 'transparent' },
                  '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
                }}
              >
                Lihat daftar kampus
              </Button>
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, lg: 7 }}>
            <CampusStage
              label="Model 3D atrium kampus PSSP: aula utama, dua sayap fakultas, menara dan plaza. Tarik untuk memutar."
              tinggi="clamp(320px, 46vw, 520px)"
            />
          </Grid>
        </Grid>

        {/* ——— Angka ringkas ——— */}
        <Grid container spacing={{ xs: 2, md: 4 }} sx={{ mt: { xs: '20px', md: '28px' } }}>
          <Grid size={{ xs: 6, sm: 3 }}>
            {memuat ? (
              <Skeleton variant="text" sx={{ bgcolor: ATRIUM.surface, height: 64 }} />
            ) : (
              <KartuAngka nilai={ringkasan?.totalUniversitas ?? 0} label="Universitas mitra" />
            )}
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            {memuat ? (
              <Skeleton variant="text" sx={{ bgcolor: ATRIUM.surface, height: 64 }} />
            ) : (
              <KartuAngka nilai={ringkasan?.totalJurusan ?? 0} label="Program studi" />
            )}
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            {memuat ? (
              <Skeleton variant="text" sx={{ bgcolor: ATRIUM.surface, height: 64 }} />
            ) : (
              <KartuAngka nilai={ringkasan?.totalMahasiswaAktif ?? 0} label="Mahasiswa aktif" />
            )}
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            {memuat ? (
              <Skeleton variant="text" sx={{ bgcolor: ATRIUM.surface, height: 64 }} />
            ) : (
              <KartuAngka nilai={ringkasan?.perNegara.length ?? 0} label="Negara tujuan" />
            )}
          </Grid>
        </Grid>
      </Box>

      {/* ——— Jejaring kampus ——— */}
      <Box
        component="section"
        id="jejaring-kampus"
        aria-labelledby="judul-jejaring"
        sx={{ px: { xs: '20px', md: '48px' }, py: { xs: '36px', md: '56px' } }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'flex-end' }}
          gap="12px"
          sx={{ mb: '24px' }}
        >
          <Box>
            <Eyebrow>Jejaring</Eyebrow>
            <Typography
              id="judul-jejaring"
              component="h2"
              sx={{
                m: 0,
                fontFamily: ATRIUM_DISPLAY_FONT,
                fontWeight: 400,
                fontSize: { xs: '26px', md: '34px' },
                lineHeight: 1.15,
                color: ATRIUM.text,
              }}
            >
              Kampus yang sudah terhubung
            </Typography>
          </Box>
          <Typography
            sx={{ m: 0, fontSize: '13px', color: ATRIUM.faint, maxWidth: '36ch' }}
          >
            Diurutkan menurut nama. Angka jurusan dihitung dari data aktif.
          </Typography>
          {bolehTambah ? (
            <Button
              onClick={() => {
                setSuntingan(null);
                setFormBuka(true);
              }}
              startIcon={<AddRoundedIcon sx={{ fontSize: 18 }} />}
              sx={{
                alignSelf: { xs: 'stretch', md: 'center' },
                textTransform: 'none',
                fontWeight: 600,
                fontSize: 13.5,
                minHeight: 44,
                px: 2,
                color: '#FFFFFF',
                bgcolor: PETA.accent,
                borderRadius: `${ATRIUM_RADIUS.control}px`,
                boxShadow: 'none',
                '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
                '&:focus-visible': { outline: `2px solid ${PETA.accentDark}`, outlineOffset: 2 },
              }}
            >
              Tambah universitas
            </Button>
          ) : null}
        </Stack>

        {galat ? (
          <Alert
            severity="error"
            role="alert"
            action={
              <Button
                size="small"
                onClick={() => {
                  void ringkasanQuery.refetch();
                  void kampusQuery.refetch();
                }}
                sx={{ color: 'inherit', textTransform: 'none' }}
              >
                Coba lagi
              </Button>
            }
            sx={{ mb: '20px', bgcolor: PETA.dangerSoft, color: PETA.danger }}
          >
            {galat instanceof Error ? galat.message : 'Gagal memuat data kampus'}
          </Alert>
        ) : null}

        {memuat ? (
          <Grid container spacing={2}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Grid key={i} size={{ xs: 12, sm: 6, lg: 4 }}>
                <Skeleton
                  variant="rounded"
                  height={196}
                  sx={{ bgcolor: ATRIUM.surface, borderRadius: `${ATRIUM_RADIUS.card}px` }}
                />
              </Grid>
            ))}
          </Grid>
        ) : daftar.length === 0 ? (
          <Box
            sx={{
              p: '32px',
              borderRadius: `${ATRIUM_RADIUS.card}px`,
              border: `1px dashed ${ATRIUM.borderStrong}`,
              textAlign: 'center',
            }}
          >
            <Typography sx={{ m: 0, fontSize: '15px', color: ATRIUM.text }}>
              Belum ada universitas yang terdaftar.
            </Typography>
            <Typography sx={{ m: 0, mt: '6px', fontSize: '13px', color: ATRIUM.muted }}>
              Data mitra akan muncul di sini setelah administrator menambahkannya.
            </Typography>
          </Box>
        ) : (
          <Grid container spacing={2}>
            {daftar.map((kampus) => (
              <Grid key={kampus.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                <KartuKampus
                  kampus={kampus}
                  onUbah={
                    bolehUbah
                      ? () => {
                          setSuntingan({
                            id: kampus.id,
                            nama_universitas: kampus.nama_universitas,
                            status_universitas: kampus.status_universitas,
                            negara: kampus.negara,
                            negara_bagian: kampus.negara_bagian,
                            website_universitas: kampus.website_universitas,
                          });
                          setFormBuka(true);
                        }
                      : undefined
                  }
                  onHapus={bolehHapus ? () => setHapusTarget(kampus) : undefined}
                />
              </Grid>
            ))}
          </Grid>
        )}
      </Box>

      {/* ——— Kampus menurut mahasiswa aktif ——— */}
      <Box
        component="section"
        aria-labelledby="judul-mahasiswa"
        sx={{
          px: { xs: '20px', md: '48px' },
          py: { xs: '36px', md: '56px' },
          borderTop: `1px solid ${ATRIUM.border}`,
        }}
      >
        <Grid container spacing={{ xs: 4, md: 6 }}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Eyebrow>Data mahasiswa</Eyebrow>
            <Typography
              id="judul-mahasiswa"
              component="h2"
              sx={{
                m: 0,
                fontFamily: ATRIUM_DISPLAY_FONT,
                fontWeight: 400,
                fontSize: { xs: '26px', md: '34px' },
                lineHeight: 1.15,
                color: ATRIUM.text,
                maxWidth: '20ch',
              }}
            >
              Kampus tempat mahasiswa menempuh studi
            </Typography>
            <Typography
              sx={{ m: 0, mt: '16px', fontSize: '14.5px', lineHeight: 1.65, color: ATRIUM.muted, maxWidth: '46ch' }}
            >
              Angka di bawah diambil langsung dari catatan beasiswa mahasiswa aktif —
              bukan dari daftar mitra. Jadi katalog selalu mengikuti kampus dan
              jurusan yang benar-benar sedang ditempuh, termasuk kampus yang belum
              masuk daftar mitra.
            </Typography>
            <Typography
              sx={{ m: 0, mt: '12px', fontSize: '13px', color: ATRIUM.faint }}
            >
              {angka(ringkasan?.totalKampusMahasiswa ?? 0)} kampus tercatat ·{' '}
              {angka(ringkasan?.kampusTanpaKatalog ?? 0)} belum di katalog
            </Typography>
          </Grid>

          <Grid size={{ xs: 12, lg: 7 }}>
            <Box
              sx={{
                p: '24px',
                borderRadius: `${ATRIUM_RADIUS.card}px`,
                bgcolor: ATRIUM.surface,
                border: `1px solid ${ATRIUM.border}`,
              }}
            >
              <Typography
                component="h3"
                sx={{
                  m: 0,
                  fontFamily: ATRIUM_TEXT_FONT,
                  fontSize: '12px',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ATRIUM.faint,
                }}
              >
                Mahasiswa aktif per kampus
              </Typography>

              <Stack gap="14px" sx={{ mt: '18px' }}>
                {(ringkasan?.perKampus ?? []).map((baris, indeks) => {
                  const maks = Math.max(...(ringkasan?.perKampus ?? []).map((n) => n.total), 1);
                  const persen = Math.round((baris.total / maks) * 100);
                  return (
                    <Box
                      key={baris.universitas}
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: '24px minmax(0, 1fr)',
                        gap: '10px',
                        alignItems: 'start',
                      }}
                    >
                      <Typography
                        sx={{
                          m: 0,
                          pt: '1px',
                          fontFamily: ATRIUM_DISPLAY_FONT,
                          fontSize: '12px',
                          color: ATRIUM.faint,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {String(indeks + 1).padStart(2, '0')}
                      </Typography>
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap="12px" sx={{ mb: '6px' }}>
                          <Stack direction="row" alignItems="center" gap="8px" sx={{ minWidth: 0 }}>
                            <Typography
                              sx={{
                                m: 0,
                                fontSize: '13.5px',
                                fontWeight: 600,
                                color: ATRIUM.text,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {baris.universitas}
                            </Typography>
                            {baris.terdaftar ? null : (
                              <Box
                                component="span"
                                sx={{
                                  flexShrink: 0,
                                  px: '6px',
                                  py: '1px',
                                  borderRadius: '4px',
                                  border: `1px dashed ${ATRIUM.accentLine}`,
                                  color: ATRIUM.accent,
                                  fontSize: '10.5px',
                                  letterSpacing: '0.04em',
                                }}
                              >
                                belum di katalog
                              </Box>
                            )}
                          </Stack>
                          <Typography
                            sx={{
                              m: 0,
                              flexShrink: 0,
                              fontSize: '13px',
                              color: ATRIUM.muted,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {angka(baris.total)} mahasiswa · {angka(baris.jurusan)} jurusan
                          </Typography>
                        </Stack>
                        <Box
                          sx={{
                            height: '5px',
                            bgcolor: PETA.surfaceMuted,
                            borderRadius: '999px',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              width: `${persen}%`,
                              height: '100%',
                              borderRadius: '999px',
                              background: `linear-gradient(90deg, ${ATRIUM.accent} 0%, ${ATRIUM.accentDark} 100%)`,
                              transition: 'width 400ms ease-out',
                              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                            }}
                          />
                        </Box>
                      </Box>
                    </Box>
                  );
                })}
                {!memuat && (ringkasan?.perKampus?.length ?? 0) === 0 ? (
                  <Typography sx={{ m: 0, fontSize: '13px', color: ATRIUM.muted }}>
                    Belum ada mahasiswa aktif yang tercatat di kampus mana pun.
                  </Typography>
                ) : null}
              </Stack>
            </Box>
          </Grid>
        </Grid>
      </Box>

      {/* ——— Alur verifikasi + sebaran negara ——— */}
      <Box
        component="section"
        aria-labelledby="judul-verifikasi"
        sx={{
          px: { xs: '20px', md: '48px' },
          py: { xs: '36px', md: '56px' },
          borderTop: `1px solid ${ATRIUM.border}`,
        }}
      >
        <Grid container spacing={{ xs: 4, md: 6 }}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Eyebrow>Kepercayaan data</Eyebrow>
            <Typography
              id="judul-verifikasi"
              component="h2"
              sx={{
                m: 0,
                fontFamily: ATRIUM_DISPLAY_FONT,
                fontWeight: 400,
                fontSize: { xs: '26px', md: '34px' },
                lineHeight: 1.15,
                color: ATRIUM.text,
                maxWidth: '22ch',
              }}
            >
              Tiga langkah sebelum kampus masuk katalog
            </Typography>

            <Stack component="ol" sx={{ listStyle: 'none', p: 0, m: 0, mt: '24px', gap: '20px' }}>
              {[
                {
                  judul: 'Verifikasi dokumen',
                  isi: 'Izin kampus dan surat mitra diperiksa sebelum jurusan dipetakan.',
                },
                {
                  judul: 'Pemetaan jurusan',
                  isi: 'Setiap program studi dicocokkan dengan kurikulum yang berlaku.',
                },
                {
                  judul: 'Audit berkala',
                  isi: 'Data mitra ditinjau ulang; yang tidak aktif disembunyikan dari katalog.',
                },
              ].map((langkah, i) => (
                <Stack key={langkah.judul} component="li" direction="row" gap="16px">
                  <Typography
                    component="span"
                    sx={{
                      fontFamily: ATRIUM_DISPLAY_FONT,
                      fontSize: '15px',
                      color: ATRIUM.accent,
                      minWidth: '28px',
                      pt: '1px',
                    }}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </Typography>
                  <Box>
                    <Typography sx={{ m: 0, fontSize: '15.5px', fontWeight: 600, color: ATRIUM.text }}>
                      {langkah.judul}
                    </Typography>
                    <Typography
                      sx={{ m: 0, mt: '4px', fontSize: '13.5px', lineHeight: 1.6, color: ATRIUM.muted, maxWidth: '52ch' }}
                    >
                      {langkah.isi}
                    </Typography>
                  </Box>
                </Stack>
              ))}
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, lg: 5 }}>
            <Box
              sx={{
                p: '24px',
                borderRadius: `${ATRIUM_RADIUS.card}px`,
                bgcolor: ATRIUM.surface,
                border: `1px solid ${ATRIUM.border}`,
              }}
            >
              <Typography
                component="h3"
                sx={{
                  m: 0,
                  fontFamily: ATRIUM_TEXT_FONT,
                  fontSize: '12px',
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: ATRIUM.faint,
                }}
              >
                Sebaran negara tujuan
              </Typography>

              <Stack gap="14px" sx={{ mt: '18px' }}>
                {(ringkasan?.perNegara ?? []).map((baris) => {
                  const maks = Math.max(...(ringkasan?.perNegara ?? []).map((n) => n.total), 1);
                  return (
                    <Box key={baris.negara}>
                      <Stack direction="row" justifyContent="space-between" sx={{ mb: '6px' }}>
                        <Typography sx={{ m: 0, fontSize: '13.5px', color: ATRIUM.text }}>
                          {baris.negara}
                        </Typography>
                        <Typography
                          sx={{
                            m: 0,
                            fontSize: '13px',
                            color: ATRIUM.muted,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {angka(baris.total)}
                        </Typography>
                      </Stack>
                      <Box sx={{ height: '4px', bgcolor: PETA.surfaceMuted, borderRadius: '2px' }}>
                        <Box
                          sx={{
                            width: `${Math.round((baris.total / maks) * 100)}%`,
                            height: '100%',
                            bgcolor: ATRIUM.accent,
                            borderRadius: '2px',
                            transition: 'width 400ms ease-out',
                            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                          }}
                        />
                      </Box>
                    </Box>
                  );
                })}
                {!memuat && (ringkasan?.perNegara.length ?? 0) === 0 ? (
                  <Typography sx={{ m: 0, fontSize: '13px', color: ATRIUM.muted }}>
                    Belum ada negara yang tercatat.
                  </Typography>
                ) : null}
              </Stack>
            </Box>
          </Grid>
        </Grid>
      </Box>

      {/* ——— Ajakan penutup ——— */}
      <Box
        component="section"
        sx={{
          px: { xs: '20px', md: '48px' },
          py: { xs: '36px', md: '52px' },
          borderTop: `1px solid ${ATRIUM.border}`,
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
          gap: '20px',
        }}
      >
        <Box>
          <Typography
            component="h2"
            sx={{
              m: 0,
              fontFamily: ATRIUM_DISPLAY_FONT,
              fontWeight: 400,
              fontSize: { xs: '24px', md: '30px' },
              color: ATRIUM.text,
            }}
          >
            Sudah ada kampus incaran?
          </Typography>
          <Typography sx={{ m: 0, mt: '6px', fontSize: '14px', color: ATRIUM.muted }}>
            Cari jurusannya langsung, lalu saring menurut universitas.
          </Typography>
        </Box>
        <Button
          component={Link}
          to={RUTE.jurusan}
          sx={{
            color: ATRIUM.accent,
            border: `1px solid ${ATRIUM.accentLine}`,
            borderRadius: `${ATRIUM_RADIUS.control}px`,
            px: '20px',
            py: '12px',
            minHeight: 44,
            fontFamily: ATRIUM_TEXT_FONT,
            fontSize: '14px',
            textTransform: 'none',
            '&:hover': { bgcolor: ATRIUM.accentSoft },
            '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
          }}
        >
          Buka katalog jurusan
        </Button>
      </Box>
      <UniversitasFormDialog
        open={formBuka}
        awal={suntingan}
        onTutup={() => setFormBuka(false)}
        onSukses={() => {
          setPesan(suntingan ? 'Perubahan kampus disimpan.' : 'Universitas baru ditambahkan.');
          setSuntingan(null);
          segarkan();
        }}
      />

      <KonfirmasiHapusDialog
        open={Boolean(hapusTarget)}
        judul="Hapus universitas?"
        pesan={
          hapusTarget
            ? `${hapusTarget.nama_universitas} akan dihapus dari katalog beserta jurusannya. Data mahasiswa tetap utuh.`
            : ''
        }
        memproses={menghapus}
        onTutup={() => setHapusTarget(null)}
        onKonfirmasi={() => void konfirmasiHapus()}
      />

      <Snackbar
        open={Boolean(pesan)}
        autoHideDuration={5000}
        onClose={() => setPesan(null)}
        message={pesan ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        ContentProps={{
          sx: {
            bgcolor: PETA.text,
            color: PETA.bg,
            fontFamily: ATRIUM_TEXT_FONT,
            fontSize: 13.5,
            borderRadius: `${ATRIUM_RADIUS.control}px`,
          },
        }}
      />
    </Box>
  );
}
