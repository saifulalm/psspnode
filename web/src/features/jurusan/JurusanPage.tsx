import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { RUTE } from '../../lib/rute';
import {
  Alert,
  Box,
  Button,
  Grid,
  MenuItem,
  Skeleton,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { apiDelete, apiGet } from '../../api/client';
import { useAuthOptional } from '../../auth/AuthContext';
import { FacultyStage } from '../atrium/FacultyStage';
import type { AtriumKampus } from '../atrium/FacultyAtrium';
import {
  JurusanFormDialog,
  KonfirmasiHapusDialog,
} from '../akademik/AkademikFormDialog';
import {
  PETA,
  PETA_PAGE as ATRIUM,
  PETA_DISPLAY_FONT as ATRIUM_DISPLAY_FONT,
  PETA_RADIUS as ATRIUM_RADIUS,
  PETA_TEXT_FONT as ATRIUM_TEXT_FONT,
} from '../../theme/petaTenang';

/**
 * Katalog Jurusan — permukaan "Peta Tenang".
 *
 * Kolom kiri: atrium maket fakultas yang bisa diklik. Kolom kanan: daftar
 * jurusan dengan pencarian, saringan universitas, dan paginasi. Detail
 * jurusan muncul di panel kiri tanpa meninggalkan halaman.
 */

interface UniversitasOpsi {
  id: number;
  nama_universitas: string;
  negara: string | null;
  jumlahJurusan: number;
  jurusan: { id: number; jurusan: string }[];
}

interface JurusanBaris {
  id: number;
  jurusan: string;
  panduan_kurikulum: string | null;
  universitas_id: number;
  universitas: string;
  negara: string | null;
  status_universitas: string | null;
  mahasiswaAktif?: number;
}

interface HalamanMeta {
  total?: number;
  page?: number;
  limit?: number;
  pages?: number;
}

const PER_HALAMAN = 15;

/** Label kecil berhuruf jarak lebar. */
function Eyebrow({ children }: { children: string }) {
  return (
    <Typography
      component="p"
      sx={{
        m: 0,
        mb: '10px',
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

/** Satu baris jurusan di katalog. */
function BarisJurusan({
  baris,
  terpilih,
  onPilih,
}: {
  baris: JurusanBaris;
  terpilih: boolean;
  onPilih: (baris: JurusanBaris) => void;
}) {
  return (
    <Box
      component="button"
      type="button"
      onClick={() => onPilih(baris)}
      aria-pressed={terpilih}
      sx={{
        all: 'unset',
        boxSizing: 'border-box',
        display: 'grid',
        gridTemplateColumns: '1fr auto',
        alignItems: 'center',
        gap: '12px',
        width: '100%',
        px: '16px',
        py: '14px',
        minHeight: 56,
        cursor: 'pointer',
        borderRadius: `${ATRIUM_RADIUS.control}px`,
        border: `1px solid ${terpilih ? ATRIUM.accentLine : 'transparent'}`,
        bgcolor: terpilih ? ATRIUM.surfaceRaised : 'transparent',
        transition: 'background-color 140ms ease-out, border-color 140ms ease-out',
        '&:hover': { bgcolor: ATRIUM.surface },
        '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: -2 },
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            m: 0,
            fontFamily: ATRIUM_TEXT_FONT,
            fontSize: '14.5px',
            fontWeight: terpilih ? 600 : 500,
            color: ATRIUM.text,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {baris.jurusan}
        </Typography>
        <Typography
          sx={{
            m: 0,
            mt: '2px',
            fontFamily: ATRIUM_TEXT_FONT,
            fontSize: '12.5px',
            color: ATRIUM.muted,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {baris.universitas}
        </Typography>
      </Box>
      <Box sx={{ textAlign: 'right' }}>
        <Typography
          sx={{
            m: 0,
            fontFamily: ATRIUM_TEXT_FONT,
            fontSize: '12px',
            color: terpilih ? ATRIUM.accent : ATRIUM.faint,
            whiteSpace: 'nowrap',
          }}
        >
          {baris.negara ?? '—'}
        </Typography>
        <Typography
          sx={{
            m: 0,
            mt: '2px',
            fontFamily: ATRIUM_TEXT_FONT,
            fontSize: '11.5px',
            color: ATRIUM.muted,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {baris.mahasiswaAktif ? `${baris.mahasiswaAktif} mahasiswa` : 'belum ada mahasiswa'}
        </Typography>
      </Box>
    </Box>
  );
}

/** Panel detail jurusan. */
function PanelDetail({
  baris,
  onTutup,
  onUbah,
  onHapus,
}: {
  baris: JurusanBaris;
  onTutup: () => void;
  onUbah?: () => void;
  onHapus?: () => void;
}) {
  const kurikulum = baris.panduan_kurikulum;
  const kurikulumUrl = kurikulum && /^https?:\/\//i.test(kurikulum) ? kurikulum : null;
  const daftar: { label: string; nilai: string }[] = [
    { label: 'Universitas', nilai: baris.universitas },
    { label: 'Negara', nilai: baris.negara ?? 'Belum diisi' },
    {
      label: 'Panduan kurikulum',
      nilai: kurikulumUrl ? kurikulumUrl : (kurikulum ?? 'Belum diunggah'),
    },
  ];

  return (
    <Box
      component="aside"
      aria-live="polite"
      sx={{
        mt: '16px',
        borderRadius: '14px',
        bgcolor: ATRIUM.surface,
        border: `1px solid ${ATRIUM.border}`,
        overflow: 'hidden',
        boxShadow: '0 1px 2px rgba(27, 26, 23, 0.05)',
      }}
    >
      <Box
        sx={{
          position: 'relative',
          px: '20px',
          pt: '18px',
          pb: '16px',
          bgcolor: ATRIUM.accentSoft,
          borderBottom: `1px solid ${ATRIUM.accentLine}`,
        }}
      >
        <Typography
          component="p"
          sx={{
            m: 0,
            fontSize: '10.5px',
            fontWeight: 600,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: ATRIUM.accentDark,
          }}
        >
          Detail jurusan
        </Typography>
        <Typography
          component="h2"
          sx={{
            m: 0,
            mt: '6px',
            pr: '44px',
            fontFamily: ATRIUM_DISPLAY_FONT,
            fontWeight: 400,
            fontSize: '24px',
            lineHeight: 1.2,
            color: ATRIUM.text,
            overflowWrap: 'anywhere',
          }}
        >
          {baris.jurusan}
        </Typography>
        <Box
          component="button"
          type="button"
          onClick={onTutup}
          aria-label="Tutup detail jurusan"
          sx={{
            all: 'unset',
            boxSizing: 'border-box',
            position: 'absolute',
            top: '14px',
            right: '14px',
            width: 44,
            height: 44,
            display: 'grid',
            placeItems: 'center',
            borderRadius: `${ATRIUM_RADIUS.control}px`,
            color: ATRIUM.muted,
            cursor: 'pointer',
            border: `1px solid ${ATRIUM.accentLine}`,
            bgcolor: 'rgba(255, 255, 255, 0.6)',
            fontSize: '20px',
            lineHeight: 1,
            '&:hover': { color: ATRIUM.text, bgcolor: ATRIUM.surface },
            '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
          }}
        >
          ×
        </Box>
      </Box>

      <Box sx={{ p: '20px' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '10px' }}>
          <Box
            sx={{
              p: '12px 14px',
              borderRadius: `${ATRIUM_RADIUS.control}px`,
              bgcolor: PETA.surfaceMuted,
              border: `1px solid ${ATRIUM.border}`,
            }}
          >
            <Typography sx={{ m: 0, fontSize: '10.5px', letterSpacing: '0.08em', textTransform: 'uppercase', color: ATRIUM.faint }}>
              Mahasiswa aktif
            </Typography>
            <Typography
              sx={{
                m: 0,
                mt: '4px',
                fontFamily: ATRIUM_DISPLAY_FONT,
                fontSize: '26px',
                lineHeight: 1,
                color: ATRIUM.text,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {baris.mahasiswaAktif ?? 0}
              <Box component="span" sx={{ ml: '5px', fontFamily: ATRIUM_TEXT_FONT, fontSize: '11.5px', color: ATRIUM.muted }}>
                orang
              </Box>
            </Typography>
          </Box>
          <Box
            sx={{
              p: '12px 14px',
              borderRadius: `${ATRIUM_RADIUS.control}px`,
              bgcolor: PETA.surfaceMuted,
              border: `1px solid ${ATRIUM.border}`,
            }}
          >
            <Typography sx={{ m: 0, fontSize: '10.5px', letterSpacing: '0.08em', textTransform: 'uppercase', color: ATRIUM.faint }}>
              Status kampus
            </Typography>
            <Typography
              sx={{ m: 0, mt: '8px', fontSize: '13.5px', fontWeight: 600, color: ATRIUM.text, overflowWrap: 'anywhere' }}
            >
              {baris.status_universitas ?? 'Belum diisi'}
            </Typography>
          </Box>
        </Box>

        <Stack gap="12px" sx={{ mt: '18px' }}>
          {daftar.map((item, indeks) => (
            <Box
              key={item.label}
              sx={{
                pt: indeks === 0 ? 0 : '12px',
                borderTop: indeks === 0 ? 'none' : `1px solid ${ATRIUM.border}`,
              }}
            >
              <Typography
                sx={{ m: 0, fontSize: '10.5px', letterSpacing: '0.08em', textTransform: 'uppercase', color: ATRIUM.faint }}
              >
                {item.label}
              </Typography>
              {item.label === 'Panduan kurikulum' && kurikulumUrl ? (
                <Typography
                  component="a"
                  href={kurikulumUrl}
                  target="_blank"
                  rel="noreferrer"
                  sx={{
                    display: 'inline-block',
                    mt: '3px',
                    fontSize: '13px',
                    color: ATRIUM.accentDark,
                    textDecoration: 'underline',
                    textUnderlineOffset: '2px',
                    overflowWrap: 'anywhere',
                    '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
                  }}
                >
                  {item.nilai}
                </Typography>
              ) : (
                <Typography sx={{ m: 0, mt: '3px', fontSize: '13.5px', color: ATRIUM.text, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
                  {item.nilai}
                </Typography>
              )}
            </Box>
          ))}
        </Stack>

        {(onUbah || onHapus) && (
          <Stack direction="row" gap="8px" sx={{ mt: '20px', pt: '16px', borderTop: `1px solid ${ATRIUM.border}` }}>
            {onUbah ? (
              <Button
                onClick={onUbah}
                startIcon={<EditOutlinedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  flex: 1,
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '13px',
                  minHeight: 44,
                  px: '14px',
                  color: ATRIUM.accentDark,
                  bgcolor: ATRIUM.accentSoft,
                  border: `1px solid ${ATRIUM.accentLine}`,
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  '&:hover': { bgcolor: '#D6EAED', borderColor: ATRIUM.accent },
                  '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
                }}
              >
                Ubah jurusan
              </Button>
            ) : null}
            {onHapus ? (
              <Button
                onClick={onHapus}
                startIcon={<DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '13px',
                  minHeight: 44,
                  px: '14px',
                  color: PETA.danger,
                  border: `1px solid ${PETA.dangerSoft}`,
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  '&:hover': { bgcolor: PETA.dangerSoft },
                  '&:focus-visible': { outline: `2px solid ${PETA.danger}`, outlineOffset: 2 },
                }}
              >
                Hapus
              </Button>
            ) : null}
          </Stack>
        )}
      </Box>
    </Box>
  );
}

/**
 * Halaman Katalog Jurusan.
 */
export function JurusanPage() {
  const [cariMentah, setCariMentah] = useState('');
  const [cari, setCari] = useState('');
  const [universitasId, setUniversitasId] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [terpilih, setTerpilih] = useState<JurusanBaris | null>(null);

  const auth = useAuthOptional();
  const can = auth?.can ?? (() => false);
  const bolehTambah = can('jurusan', 'add');
  const bolehUbah = can('jurusan', 'edit');
  const bolehHapus = can('jurusan', 'delete');

  const [formJurusanBuka, setFormJurusanBuka] = useState(false);
  const [suntinganJurusan, setSuntinganJurusan] = useState<JurusanBaris | null>(null);
  const [hapusJurusan, setHapusJurusan] = useState<JurusanBaris | null>(null);
  const [menghapusJurusan, setMenghapusJurusan] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  // Debounce 300 ms supaya tiap ketikan tidak memicu request.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCari(cariMentah.trim());
      setHalaman(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [cariMentah]);

  const universitasQuery = useQuery({
    queryKey: ['akademik-universitas-atrium'],
    queryFn: async () => {
      const response = await apiGet<UniversitasOpsi[]>(
        '/api/universitas?limit=12&orderby=nama_universitas&ordertype=asc',
      );
      return response.data;
    },
  });

  // Daftar lengkap untuk filter; panggung 3D cukup memuat 12 kampus.
  const opsiUniversitasQuery = useQuery({
    queryKey: ['akademik-universitas-opsi'],
    queryFn: async () => {
      const response = await apiGet<UniversitasOpsi[]>(
        '/api/universitas?limit=200&orderby=nama_universitas&ordertype=asc',
      );
      return response.data;
    },
  });

  const daftarQuery = useQuery({
    queryKey: ['akademik-jurusan', cari, universitasId, halaman],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(halaman),
        limit: String(PER_HALAMAN),
        orderby: 'jurusan',
        ordertype: 'asc',
      });
      if (cari) params.set('search', cari);
      if (universitasId) params.set('universitas_id', universitasId);

      const response = await apiGet<JurusanBaris[]>(`/api/jurusan?${params.toString()}`);
      return { rows: response.data, meta: (response.meta ?? {}) as HalamanMeta };
    },
  });

  const kampusAtrium = useMemo<AtriumKampus[]>(
    () =>
      (universitasQuery.data ?? []).map((u) => ({
        id: u.id,
        nama: u.nama_universitas,
        jurusan: u.jurusan,
      })),
    [universitasQuery.data],
  );

  const rows = daftarQuery.data?.rows ?? [];
  const total = daftarQuery.data?.meta.total ?? 0;
  const totalHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN));
  const memuat = daftarQuery.isPending;
  const galat = daftarQuery.error ?? universitasQuery.error ?? opsiUniversitasQuery.error;

  const segarkanJurusan = () => {
    void daftarQuery.refetch();
    void universitasQuery.refetch();
  };

  const konfirmasiHapusJurusan = async () => {
    if (!hapusJurusan) return;
    setMenghapusJurusan(true);
    try {
      await apiDelete(`/api/jurusan/${hapusJurusan.id}`);
      setPesan(`Jurusan ${hapusJurusan.jurusan} dihapus.`);
      if (terpilih?.id === hapusJurusan.id) setTerpilih(null);
      setHapusJurusan(null);
      segarkanJurusan();
    } catch (galatHapus: unknown) {
      setPesan(galatHapus instanceof Error ? galatHapus.message : 'Jurusan gagal dihapus');
    } finally {
      setMenghapusJurusan(false);
    }
  };

  const pilihDariAtrium: Parameters<typeof FacultyStage>[0]['onPilih'] = (kampus, jurusan) => {
    const cocok = rows.find((row) => row.id === jurusan.id);
    setTerpilih(
      cocok ?? {
        id: jurusan.id,
        jurusan: jurusan.jurusan,
        panduan_kurikulum: null,
        universitas_id: kampus.id,
        universitas: kampus.nama,
        negara: null,
        status_universitas: null,
      },
    );
  };

  return (
    <Box
      sx={{
        bgcolor: ATRIUM.stage,
        color: ATRIUM.text,
        fontFamily: ATRIUM_TEXT_FONT,
        borderRadius: '8px',
        px: { xs: '20px', md: '40px' },
        py: { xs: '28px', md: '44px' },
      }}
    >
      {/* ——— Kepala halaman ——— */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'flex-end' }}
        gap="16px"
        sx={{ mb: '28px' }}
      >
        <Box>
          <Eyebrow>Katalog Program</Eyebrow>
          <Typography
            component="h1"
            sx={{
              m: 0,
              fontFamily: ATRIUM_DISPLAY_FONT,
              fontWeight: 400,
              fontSize: { xs: '32px', md: '44px' },
              lineHeight: 1.08,
              letterSpacing: '-0.015em',
              color: ATRIUM.text,
            }}
          >
            Jurusan, tanpa berpindah halaman.
          </Typography>
          <Typography
            sx={{ m: 0, mt: '10px', maxWidth: '54ch', fontSize: '14.5px', lineHeight: 1.6, color: ATRIUM.muted }}
          >
            Ketuk balok pada atrium untuk membuka detail, atau saring daftar
            menurut universitas dan kata kunci.
          </Typography>
        </Box>
        <Typography
          sx={{
            m: 0,
            fontSize: '13px',
            color: ATRIUM.faint,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {memuat ? 'Menghitung…' : `${total.toLocaleString('id-ID')} jurusan`}
        </Typography>
      </Stack>

      <Grid container spacing={{ xs: 3, lg: 4 }}>
        {/* ——— Atrium + detail ——— */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <Box sx={{ position: { lg: 'sticky' }, top: { lg: '88px' } }}>
            <Box sx={{ height: { xs: 300, md: 400 } }}>
              <FacultyStage
                kampus={kampusAtrium}
                jurusanTerpilih={terpilih?.id ?? null}
                onPilih={pilihDariAtrium}
                tinggi="100%"
              />
            </Box>

            {terpilih ? (
              <PanelDetail
                baris={terpilih}
                onTutup={() => setTerpilih(null)}
                onUbah={
                  bolehUbah
                    ? () => {
                        setSuntinganJurusan(terpilih);
                        setFormJurusanBuka(true);
                      }
                    : undefined
                }
                onHapus={bolehHapus ? () => setHapusJurusan(terpilih) : undefined}
              />
            ) : (
              <Box
                sx={{
                  mt: '16px',
                  p: '16px',
                  borderRadius: `${ATRIUM_RADIUS.card}px`,
                  border: `1px dashed ${ATRIUM.border}`,
                }}
              >
                <Typography sx={{ m: 0, fontSize: '12.5px', lineHeight: 1.6, color: ATRIUM.muted }}>
                  Belum ada jurusan dipilih. Detail program akan muncul di sini
                  tanpa memuat ulang halaman.
                </Typography>
              </Box>
            )}
          </Box>
        </Grid>

        {/* ——— Daftar jurusan ——— */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            gap="10px"
            sx={{ mb: '16px' }}
          >
            <TextField
              value={cariMentah}
              onChange={(event) => setCariMentah(event.target.value)}
              placeholder="Cari jurusan atau kampus…"
              size="small"
              fullWidth
              inputProps={{ 'aria-label': 'Cari jurusan atau universitas' }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  bgcolor: ATRIUM.surface,
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  color: ATRIUM.text,
                  fontSize: '14px',
                  minHeight: 44,
                  '& fieldset': { borderColor: ATRIUM.border },
                  '&:hover fieldset': { borderColor: ATRIUM.borderStrong },
                  '&.Mui-focused fieldset': { borderColor: ATRIUM.accent, borderWidth: '1px' },
                },
                '& input::placeholder': { color: ATRIUM.faint, opacity: 1 },
              }}
            />
            <TextField
              select
              value={universitasId}
              onChange={(event) => {
                setUniversitasId(event.target.value);
                setHalaman(1);
              }}
              size="small"
              inputProps={{ 'aria-label': 'Saring menurut universitas' }}
              sx={{
                minWidth: { sm: '220px' },
                '& .MuiOutlinedInput-root': {
                  bgcolor: ATRIUM.surface,
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  color: ATRIUM.text,
                  fontSize: '14px',
                  minHeight: 44,
                  '& fieldset': { borderColor: ATRIUM.border },
                  '&:hover fieldset': { borderColor: ATRIUM.borderStrong },
                  '&.Mui-focused fieldset': { borderColor: ATRIUM.accent, borderWidth: '1px' },
                },
                '& .MuiSvgIcon-root': { color: ATRIUM.muted },
              }}
            >
              <MenuItem value="">Semua universitas</MenuItem>
              {(opsiUniversitasQuery.data ?? []).map((u) => (
                <MenuItem key={u.id} value={String(u.id)}>
                  {u.nama_universitas}
                </MenuItem>
              ))}
            </TextField>
            {bolehTambah ? (
              <Button
                onClick={() => {
                  setSuntinganJurusan(null);
                  setFormJurusanBuka(true);
                }}
                startIcon={<AddRoundedIcon sx={{ fontSize: 18 }} />}
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  minHeight: 44,
                  px: '18px',
                  whiteSpace: 'nowrap',
                  color: '#FFFFFF',
                  bgcolor: PETA.accent,
                  borderRadius: `${ATRIUM_RADIUS.control}px`,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
                  '&:focus-visible': { outline: `2px solid ${PETA.accentDark}`, outlineOffset: 2 },
                }}
              >
                Tambah jurusan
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
                  onClick={() => void daftarQuery.refetch()}
                  sx={{ color: 'inherit', textTransform: 'none' }}
                >
                  Coba lagi
                </Button>
              }
              sx={{ mb: '12px', bgcolor: PETA.dangerSoft, color: PETA.danger }}
            >
              {galat instanceof Error ? galat.message : 'Gagal memuat daftar jurusan'}
            </Alert>
          ) : null}

          <Box
            sx={{
              borderRadius: `${ATRIUM_RADIUS.card}px`,
              border: `1px solid ${ATRIUM.border}`,
              bgcolor: PETA.surfaceMuted,
              overflow: 'hidden',
            }}
          >
            {memuat ? (
              <Stack gap="2px">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton
                    key={i}
                    variant="rectangular"
                    height={56}
                    sx={{ bgcolor: ATRIUM.surface }}
                  />
                ))}
              </Stack>
            ) : rows.length === 0 ? (
              <Box sx={{ p: '32px', textAlign: 'center' }}>
                <Typography sx={{ m: 0, fontSize: '15px', color: ATRIUM.text }}>
                  Tidak ada jurusan yang cocok.
                </Typography>
                <Typography sx={{ m: 0, mt: '6px', fontSize: '13px', color: ATRIUM.muted }}>
                  Coba kata kunci lain atau lepaskan saringan universitas.
                </Typography>
                <Button
                  onClick={() => {
                    setCariMentah('');
                    setCari('');
                    setUniversitasId('');
                    setHalaman(1);
                  }}
                  sx={{
                    mt: '16px',
                    color: ATRIUM.accent,
                    textTransform: 'none',
                    fontFamily: ATRIUM_TEXT_FONT,
                    '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
                  }}
                >
                  Atur ulang pencarian
                </Button>
              </Box>
            ) : (
              <Stack gap="2px" sx={{ p: '6px' }}>
                {rows.map((baris) => (
                  <BarisJurusan
                    key={baris.id}
                    baris={baris}
                    terpilih={terpilih?.id === baris.id}
                    onPilih={setTerpilih}
                  />
                ))}
              </Stack>
            )}
          </Box>

          {!memuat && rows.length > 0 ? (
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ mt: '14px' }}
            >
              <Typography sx={{ m: 0, fontSize: '12.5px', color: ATRIUM.faint, fontVariantNumeric: 'tabular-nums' }}>
                Halaman {halaman} dari {totalHalaman}
              </Typography>
              <Stack direction="row" gap="8px">
                <Button
                  disabled={halaman <= 1}
                  onClick={() => setHalaman((p) => Math.max(1, p - 1))}
                  sx={{
                    minHeight: 40,
                    px: '14px',
                    color: ATRIUM.text,
                    border: `1px solid ${ATRIUM.border}`,
                    borderRadius: `${ATRIUM_RADIUS.control}px`,
                    textTransform: 'none',
                    fontSize: '13px',
                    '&:hover': { borderColor: ATRIUM.borderStrong, bgcolor: 'transparent' },
                    '&.Mui-disabled': { color: ATRIUM.faint, borderColor: ATRIUM.border },
                    '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
                  }}
                >
                  Sebelumnya
                </Button>
                <Button
                  disabled={halaman >= totalHalaman}
                  onClick={() => setHalaman((p) => p + 1)}
                  sx={{
                    minHeight: 40,
                    px: '14px',
                    color: ATRIUM.text,
                    border: `1px solid ${ATRIUM.border}`,
                    borderRadius: `${ATRIUM_RADIUS.control}px`,
                    textTransform: 'none',
                    fontSize: '13px',
                    '&:hover': { borderColor: ATRIUM.borderStrong, bgcolor: 'transparent' },
                    '&.Mui-disabled': { color: ATRIUM.faint, borderColor: ATRIUM.border },
                    '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 2 },
                  }}
                >
                  Berikutnya
                </Button>
              </Stack>
            </Stack>
          ) : null}

          <Box sx={{ mt: '24px' }}>
            <Button
              component={Link}
              to={RUTE.profilUniversitas}
              sx={{
                color: ATRIUM.muted,
                textTransform: 'none',
                fontSize: '13px',
                px: 0,
                minHeight: 40,
                '&:hover': { bgcolor: 'transparent', color: ATRIUM.accent },
                '&:focus-visible': { outline: `2px solid ${ATRIUM.accent}`, outlineOffset: 3 },
              }}
            >
              ← Kembali ke profil universitas
            </Button>
          </Box>
        </Grid>
      </Grid>

      <JurusanFormDialog
        open={formJurusanBuka}
        awal={suntinganJurusan}
        universitas={(opsiUniversitasQuery.data ?? []).map((item) => ({
          id: item.id,
          nama_universitas: item.nama_universitas,
        }))}
        onTutup={() => setFormJurusanBuka(false)}
        onSukses={() => {
          setPesan(
            suntinganJurusan ? 'Perubahan jurusan disimpan.' : 'Jurusan baru ditambahkan.',
          );
          setSuntinganJurusan(null);
          segarkanJurusan();
        }}
      />

      <KonfirmasiHapusDialog
        open={Boolean(hapusJurusan)}
        judul="Hapus jurusan?"
        pesan={
          hapusJurusan
            ? `${hapusJurusan.jurusan} akan dihapus dari katalog ${hapusJurusan.universitas}. Data mahasiswa tidak berubah.`
            : ''
        }
        memproses={menghapusJurusan}
        onTutup={() => setHapusJurusan(null)}
        onKonfirmasi={() => void konfirmasiHapusJurusan()}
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
