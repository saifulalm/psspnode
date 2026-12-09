import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { apiGet } from '../../api/client';
import { RUTE } from '../../lib/rute';
import {
  PETA,
  PETA_DISPLAY_FONT,
  PETA_NUMERIC,
  PETA_RADIUS,
  PETA_SHADOW,
  PETA_TEXT_FONT,
} from '../../theme/petaTenang';
import { PetaProvinsi } from './PetaProvinsi';
import { kunciProvinsi, namaProvinsiBersih } from './sebaranPeta';

/** Kampus pada satu provinsi (bentuk sama dengan API `/api/akademik/sebaran`). */
export interface SebaranKampus {
  universitas: string;
  total: number;
  jurusan: { nama: string; total: number }[];
  terdaftar: boolean;
}

/** Sebaran satu provinsi. */
export interface SebaranProvinsi {
  provinsi: string;
  total: number;
  totalKampus: number;
  totalJurusan: number;
  kampusTanpaKatalog: number;
  kampus: SebaranKampus[];
}

/** Payload `/api/akademik/sebaran`. */
export interface SebaranHasil {
  perProvinsi: SebaranProvinsi[];
  ringkas: {
    totalMahasiswaAktif: number;
    totalProvinsi: number;
    totalKampus: number;
    totalJurusan: number;
    totalKampusTanpaKatalog: number;
    provinsiTanpaKatalog: number;
  };
}

const fmt = new Intl.NumberFormat('id-ID');

/** Label pendek status katalog satu kampus. */
function labelKatalog(kampus: SebaranKampus): string {
  return kampus.terdaftar ? 'Di katalog' : 'Belum di katalog';
}

function StatTile({ label, nilai, catatan }: { label: string; nilai: string; catatan: string }) {
  return (
    <Box
      sx={{
        px: { xs: 2, md: 2.5 },
        py: 2,
        borderTop: `1px solid ${PETA.border}`,
        borderLeft: `1px solid ${PETA.border}`,
        '&:nth-of-type(-n+2)': { borderTop: 'none' },
        '&:nth-of-type(odd)': { borderLeft: 'none' },
      }}
    >
      <Typography
        sx={{
          fontSize: 11,
          letterSpacing: '0.10em',
          textTransform: 'uppercase',
          color: PETA.faint,
          fontWeight: 600,
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          fontFamily: PETA_DISPLAY_FONT,
          fontSize: 32,
          lineHeight: 1.1,
          fontWeight: 600,
          letterSpacing: '-0.02em',
          color: PETA.text,
          mt: 0.75,
          ...PETA_NUMERIC,
        }}
      >
        {nilai}
      </Typography>
      <Typography sx={{ fontSize: 12, color: PETA.muted, mt: 0.5 }}>{catatan}</Typography>
    </Box>
  );
}

/** Baris satu kampus di panel provinsi. */
function BarisKampus({ kampus }: { kampus: SebaranKampus }) {
  const jurusanUtama = kampus.jurusan.slice(0, 3);
  const sisa = kampus.jurusan.length - jurusanUtama.length;

  return (
    <Box
      component="li"
      sx={{
        listStyle: 'none',
        py: 1.5,
        borderTop: `1px solid ${PETA.border}`,
        '&:first-of-type': { borderTop: 'none' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
        <Typography
          sx={{
            fontSize: 14,
            fontWeight: 600,
            color: PETA.text,
            flex: 1,
            minWidth: 0,
            overflowWrap: 'anywhere',
          }}
        >
          {kampus.universitas}
        </Typography>
        <Typography sx={{ fontSize: 15, fontWeight: 700, color: PETA.accent, ...PETA_NUMERIC }}>
          {fmt.format(kampus.total)}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.5, flexWrap: 'wrap' }}>
        <Chip
          label={labelKatalog(kampus)}
          size="small"
          sx={{
            height: 20,
            fontSize: 11,
            fontWeight: 600,
            bgcolor: kampus.terdaftar ? PETA.accentSoft : PETA.warningSoft,
            color: kampus.terdaftar ? PETA.accentDark : PETA.warning,
            borderRadius: '999px',
          }}
        />
        <Typography sx={{ fontSize: 12, color: PETA.muted }}>
          {kampus.jurusan.length} jurusan
        </Typography>
        {jurusanUtama.length > 0 && (
          <Typography
            sx={{
              fontSize: 12,
              color: PETA.muted,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            · {jurusanUtama.map((item) => item.nama).join(', ')}
            {sisa > 0 ? ` +${sisa}` : ''}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

/** Panel kanan: ringkasan provinsi terpilih + daftar kampusnya. */
function PanelProvinsi({
  nama,
  provinsi,
}: {
  nama: string | null;
  provinsi: SebaranProvinsi | null;
}) {
  if (!nama) {
    return (
      <Box sx={{ py: 4, px: 2, textAlign: 'center' }}>
        <PlaceOutlinedIcon sx={{ fontSize: 28, color: PETA.faint }} />
        <Typography sx={{ fontSize: 14, fontWeight: 600, color: PETA.text, mt: 1 }}>
          Klik satu provinsi pada peta untuk memfilter
        </Typography>
        <Typography sx={{ fontSize: 13, color: PETA.muted, mt: 0.5 }}>
          Panel ini akan menampilkan kampus dan jurusan tujuan mahasiswa dari provinsi tersebut.
        </Typography>
      </Box>
    );
  }

  if (!provinsi) {
    return (
      <Box>
        <Typography
          sx={{
            fontSize: 11,
            letterSpacing: '0.10em',
            textTransform: 'uppercase',
            color: PETA.faint,
            fontWeight: 600,
          }}
        >
          Provinsi terpilih
        </Typography>
        <Typography
          component="h2"
          sx={{
            fontFamily: PETA_DISPLAY_FONT,
            fontSize: 24,
            fontWeight: 600,
            letterSpacing: '-0.02em',
            color: PETA.text,
            mt: 0.5,
          }}
        >
          {nama}
        </Typography>
        <Box
          sx={{
            mt: 1.5,
            p: 2,
            bgcolor: PETA.surfaceMuted,
            borderRadius: `${PETA_RADIUS.control}px`,
            border: `1px dashed ${PETA.borderStrong}`,
          }}
        >
          <Typography sx={{ fontSize: 14, fontWeight: 600, color: PETA.text }}>
            Belum ada mahasiswa aktif dari provinsi ini
          </Typography>
          <Typography sx={{ fontSize: 13, color: PETA.muted, mt: 0.5, lineHeight: 1.55 }}>
            Data provinsi ini kosong pada dataset sekarang. Tambahkan siswa baru atau lengkapi
            profil beasiswa agar sebarannya ikut terhitung di peta.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
            <Button
              component={Link}
              to={RUTE.siswaBaru}
              variant="contained"
              size="small"
              sx={{
                textTransform: 'none',
                fontSize: 13,
                fontWeight: 600,
                minHeight: 44,
                px: 2,
                bgcolor: PETA.accent,
                borderRadius: `${PETA_RADIUS.control}px`,
                '&:hover': { bgcolor: PETA.accentDark },
              }}
            >
              Tambah data siswa
            </Button>
            <Button
              component={Link}
              to={RUTE.beasiswa}
              size="small"
              sx={{
                textTransform: 'none',
                fontSize: 13,
                fontWeight: 600,
                minHeight: 44,
                px: 1.5,
                color: PETA.accentDark,
                borderRadius: `${PETA_RADIUS.control}px`,
                '&:hover': { bgcolor: PETA.accentSoft },
              }}
            >
              Buka profil beasiswa
            </Button>
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <Box>
      <Typography
        sx={{
          fontSize: 11,
          letterSpacing: '0.10em',
          textTransform: 'uppercase',
          color: PETA.faint,
          fontWeight: 600,
        }}
      >
        Provinsi terpilih
      </Typography>
      <Typography
        component="h2"
        sx={{
          fontFamily: PETA_DISPLAY_FONT,
          fontSize: 24,
          fontWeight: 600,
          letterSpacing: '-0.02em',
          color: PETA.text,
          mt: 0.5,
        }}
      >
        {namaProvinsiBersih(provinsi.provinsi)}
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 1,
          mt: 1.5,
          p: 1.5,
          bgcolor: PETA.surfaceMuted,
          borderRadius: `${PETA_RADIUS.control}px`,
        }}
      >
        {[
          { label: 'Mahasiswa', nilai: provinsi.total },
          { label: 'Kampus', nilai: provinsi.totalKampus },
          { label: 'Jurusan', nilai: provinsi.totalJurusan },
        ].map((item) => (
          <Box key={item.label}>
            <Typography sx={{ fontSize: 18, fontWeight: 700, color: PETA.text, ...PETA_NUMERIC }}>
              {fmt.format(item.nilai)}
            </Typography>
            <Typography sx={{ fontSize: 11, color: PETA.muted }}>{item.label}</Typography>
          </Box>
        ))}
      </Box>

      {provinsi.kampusTanpaKatalog > 0 && (
        <Box
          sx={{
            display: 'flex',
            gap: 1,
            alignItems: 'flex-start',
            mt: 1.5,
            p: 1.25,
            bgcolor: PETA.warningSoft,
            borderRadius: `${PETA_RADIUS.control}px`,
          }}
        >
          <WarningAmberRoundedIcon sx={{ fontSize: 16, color: PETA.warning, mt: '1px' }} />
          <Typography sx={{ fontSize: 12, color: PETA.warning, lineHeight: 1.5 }}>
            {provinsi.kampusTanpaKatalog} kampus belum ada di katalog, jadi profil resminya belum
            bisa dibuka.
          </Typography>
        </Box>
      )}

      <Typography
        component="h3"
        sx={{ fontSize: 12, fontWeight: 700, color: PETA.muted, mt: 2, mb: 0.5 }}
      >
        Kampus tujuan · {provinsi.kampus.length}
      </Typography>
      <Box
        component="ul"
        sx={{
          m: 0,
          p: 0,
          maxHeight: 320,
          overflowY: 'auto',
          pr: 0.5,
          '&::-webkit-scrollbar': { width: 6 },
          '&::-webkit-scrollbar-thumb': {
            bgcolor: PETA.borderStrong,
            borderRadius: '999px',
          },
        }}
      >
        {provinsi.kampus.map((kampus) => (
          <BarisKampus key={kampus.universitas} kampus={kampus} />
        ))}
      </Box>

      <Button
        component={Link}
        to={RUTE.profilUniversitas}
        endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 16 }} />}
        sx={{
          mt: 2,
          textTransform: 'none',
          fontSize: 13,
          fontWeight: 600,
          color: PETA.accentDark,
          px: 0,
          minHeight: 44,
          '&:hover': { bgcolor: 'transparent', color: PETA.accent },
        }}
      >
        Buka profil universitas
      </Button>
    </Box>
  );
}

/** Satu baris peringkat provinsi (tombol penuh, bisa difokuskan). */
function BarisPeringkat({
  provinsi,
  peringkat,
  maks,
  aktif,
  onPilih,
}: {
  provinsi: SebaranProvinsi;
  peringkat: number;
  maks: number;
  aktif: boolean;
  onPilih: () => void;
}) {
  const lebar = maks > 0 ? Math.max(3, (provinsi.total / maks) * 100) : 0;

  return (
    <Box
      component="li"
      sx={{ listStyle: 'none', borderTop: `1px solid ${PETA.border}`, '&:first-of-type': { borderTop: 'none' } }}
    >
      <Box
        component="button"
        type="button"
        onClick={onPilih}
        aria-pressed={aktif}
        sx={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: '20px minmax(0, 1fr) auto',
          alignItems: 'center',
          gap: 1.5,
          px: 1.5,
          py: 1.25,
          minHeight: 44,
          border: 'none',
          borderRadius: `${PETA_RADIUS.control}px`,
          bgcolor: aktif ? PETA.accentSoft : 'transparent',
          cursor: 'pointer',
          textAlign: 'left',
          font: 'inherit',
          transition: 'background-color 160ms ease',
          '&:hover': { bgcolor: aktif ? PETA.accentSoft : PETA.hover },
          '&:focus-visible': {
            outline: `2px solid ${PETA.accent}`,
            outlineOffset: -2,
          },
        }}
      >
        <Typography sx={{ fontSize: 12, color: PETA.faint, ...PETA_NUMERIC }}>
          {peringkat}
        </Typography>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
            <Typography
              sx={{
                fontSize: 14,
                fontWeight: 600,
                color: PETA.text,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {namaProvinsiBersih(provinsi.provinsi)}
            </Typography>
            {provinsi.kampusTanpaKatalog > 0 && (
              <Typography sx={{ fontSize: 11, color: PETA.warning, flexShrink: 0 }}>
                {provinsi.kampusTanpaKatalog} tanpa katalog
              </Typography>
            )}
          </Box>
          <Box
            sx={{
              height: 4,
              mt: 0.75,
              bgcolor: PETA.surfaceMuted,
              borderRadius: '999px',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                width: `${lebar}%`,
                height: '100%',
                bgcolor: aktif ? PETA.accentDark : PETA.accentLine,
                borderRadius: '999px',
                transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </Box>
        </Box>
        <Box sx={{ textAlign: 'right' }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700, color: PETA.text, ...PETA_NUMERIC }}>
            {fmt.format(provinsi.total)}
          </Typography>
          <Typography sx={{ fontSize: 11, color: PETA.muted }}>
            {provinsi.totalKampus} kampus
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

/** Cangkang kartu — satu bahasa visual untuk semua panel. */
function Kartu({
  children,
  sx,
  ...rest
}: {
  children: ReactNode;
  sx?: Record<string, unknown>;
} & ComponentProps<typeof Box>) {
  return (
    <Box
      {...rest}
      sx={{
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: PETA_SHADOW.sm,
        minWidth: 0,
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

/**
 * Halaman Sebaran Siswa per Provinsi — fokus arah desain "Peta Tenang".
 */
export function SebaranPage() {
  const sebaranQuery = useQuery({
    queryKey: ['akademik-sebaran'],
    queryFn: async () => {
      const response = await apiGet<SebaranHasil>('/api/akademik/sebaran');
      return response.data;
    },
  });

  const data = sebaranQuery.data;
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [terpilihNama, setTerpilihNama] = useState<string | null>(null);
  const [cari, setCari] = useState('');

  const perProvinsi = data?.perProvinsi ?? [];
  const maks = useMemo(
    () => perProvinsi.reduce((nilai, item) => Math.max(nilai, item.total), 0),
    [perProvinsi],
  );

  const kataCari = cari.trim().toLowerCase();
  const perProvinsiTampil = useMemo(
    () =>
      kataCari
        ? perProvinsi.filter((item) => namaProvinsiBersih(item.provinsi).toLowerCase().includes(kataCari))
        : perProvinsi,
    [perProvinsi, kataCari],
  );

  /** Pilih provinsi (boleh tanpa data mahasiswa) atau kembalikan ke semua. */
  const pilihProvinsi = (kunci: string | null, nama?: string | null) => {
    setTerpilih(kunci);
    setTerpilihNama(kunci ? nama ?? null : null);
  };

  // Pilih provinsi teratas sekali saja saat data pertama tiba; setelah itu
  // pilihan pengguna (termasuk "Tampilkan semua") tidak boleh ditimpa.
  const autoPilihRef = useRef(false);
  useEffect(() => {
    if (autoPilihRef.current || perProvinsi.length === 0) return;
    autoPilihRef.current = true;
    setTerpilih(kunciProvinsi(perProvinsi[0].provinsi));
    setTerpilihNama(namaProvinsiBersih(perProvinsi[0].provinsi));
  }, [perProvinsi]);

  const provinsiAktif = useMemo(
    () => perProvinsi.find((item) => kunciProvinsi(item.provinsi) === terpilih) ?? null,
    [perProvinsi, terpilih],
  );
  const namaAktif =
    terpilihNama ?? (provinsiAktif ? namaProvinsiBersih(provinsiAktif.provinsi) : null);

  const kampusTanpaKatalog = useMemo(
    () =>
      perProvinsi.flatMap((provinsi) =>
        provinsi.kampus
          .filter((kampus) => !kampus.terdaftar)
          .map((kampus) => ({ ...kampus, provinsi: provinsi.provinsi })),
      ),
    [perProvinsi],
  );

  const memuat = sebaranQuery.isPending;
  const galat = sebaranQuery.error;

  return (
    <Box
      sx={{
        bgcolor: PETA.bg,
        color: PETA.text,
        fontFamily: PETA_TEXT_FONT,
        borderRadius: '8px',
        overflow: 'hidden',
        px: { xs: 2, sm: 3, lg: 5 },
        py: { xs: 3, md: 4.5 },
      }}
    >
      <Box sx={{ maxWidth: 1240, mx: 'auto' }}>
        {/* ——— Hero: judul + statistik kunci ——— */}
        <Box
          component="header"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.35fr) minmax(320px, 1fr)' },
            gap: { xs: 3, lg: 5 },
            alignItems: 'center',
            mb: { xs: 4, md: 6 },
          }}
        >
          <Box>
            <Typography
              sx={{
                fontSize: 11,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: PETA.accentDark,
                fontWeight: 700,
              }}
            >
              Sebaran siswa
            </Typography>
            <Typography
              component="h1"
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: 'clamp(30px, 4.2vw, 46px)',
                lineHeight: 1.08,
                letterSpacing: '-0.03em',
                fontWeight: 600,
                color: PETA.text,
                mt: 1.5,
                maxWidth: '20ch',
              }}
            >
              Dari provinsi mana mereka datang, dan di kampus mana mereka belajar.
            </Typography>
            <Typography sx={{ fontSize: 16, lineHeight: 1.65, color: PETA.muted, mt: 2, maxWidth: '58ch' }}>
              Peta kepadatan mahasiswa aktif PSSP per provinsi. Pilih satu provinsi untuk melihat
              kampus dan jurusan tujuannya tanpa berpindah halaman.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 3 }}>
              <Button
                variant="contained"
                onClick={() => {
                  document.getElementById('peta-sebaran')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: 14,
                  bgcolor: PETA.accent,
                  color: '#FFFFFF',
                  borderRadius: `${PETA_RADIUS.control}px`,
                  px: 2.25,
                  minHeight: 44,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
                  '&:focus-visible': { outline: `2px solid ${PETA.accentDark}`, outlineOffset: 2 },
                }}
              >
                Buka peta sebaran
              </Button>
              <Button
                component={Link}
                to={RUTE.jurusan}
                variant="text"
                endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: 14,
                  color: PETA.text,
                  borderRadius: `${PETA_RADIUS.control}px`,
                  px: 1.5,
                  minHeight: 44,
                  '&:hover': { bgcolor: PETA.hover },
                }}
              >
                Lihat katalog jurusan
              </Button>
            </Stack>
          </Box>

          <Kartu sx={{ overflow: 'hidden', boxShadow: PETA_SHADOW.sm }}>
            {memuat || !data ? (
              <Box sx={{ p: 2.5 }}>
                <Stack spacing={2}>
                  {[0, 1, 2, 3].map((item) => (
                    <Skeleton key={item} variant="rounded" height={44} />
                  ))}
                </Stack>
              </Box>
            ) : (
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <StatTile
                  label="Mahasiswa aktif"
                  nilai={fmt.format(data.ringkas.totalMahasiswaAktif)}
                  catatan="status Aktif, belum dihapus"
                />
                <StatTile
                  label="Provinsi"
                  nilai={fmt.format(data.ringkas.totalProvinsi)}
                  catatan="asal mahasiswa terdata"
                />
                <StatTile
                  label="Kampus"
                  nilai={fmt.format(data.ringkas.totalKampus)}
                  catatan="tujuan studi"
                />
                <StatTile
                  label="Jurusan"
                  nilai={fmt.format(data.ringkas.totalJurusan)}
                  catatan="kombinasi kampus–jurusan"
                />
              </Box>
            )}
          </Kartu>
        </Box>

        {galat && (
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => sebaranQuery.refetch()}
                startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              >
                Coba lagi
              </Button>
            }
            sx={{ mb: 3, borderRadius: `${PETA_RADIUS.control}px` }}
          >
            {galat instanceof Error ? galat.message : 'Sebaran siswa gagal dimuat'}
          </Alert>
        )}

        {!memuat && !galat && data && data.ringkas.totalMahasiswaAktif === 0 && (
          <Kartu sx={{ p: { xs: 3, md: 5 }, textAlign: 'center', mb: 4 }}>
            <SchoolOutlinedIcon sx={{ fontSize: 32, color: PETA.accent }} />
            <Typography
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: 22,
                fontWeight: 600,
                color: PETA.text,
                mt: 1.5,
              }}
            >
              Belum ada mahasiswa aktif pada wilayah Anda
            </Typography>
            <Typography sx={{ fontSize: 14, color: PETA.muted, mt: 1, maxWidth: '52ch', mx: 'auto' }}>
              Sebaran akan terisi setelah data beasiswa berstatus Aktif masuk. Impor dataset
              staging atau tambahkan peserta terlebih dahulu.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="center" sx={{ mt: 2.5 }}>
              <Button
                component={Link}
                to={RUTE.beasiswa}
                variant="contained"
                sx={{
                  textTransform: 'none',
                  bgcolor: PETA.accent,
                  borderRadius: `${PETA_RADIUS.control}px`,
                  minHeight: 44,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
                }}
              >
                Buka data beasiswa
              </Button>
              <Button
                component={Link}
                to={RUTE.siswa}
                sx={{ textTransform: 'none', color: PETA.text, minHeight: 44 }}
              >
                Daftar siswa
              </Button>
            </Stack>
          </Kartu>
        )}

        {/* ——— Peta + panel ——— */}
        {(memuat || (data && data.ringkas.totalMahasiswaAktif > 0)) && (
          <Box
            id="peta-sebaran"
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.6fr) minmax(320px, 1fr)' },
              gap: { xs: 2.5, lg: 3 },
              alignItems: 'start',
              scrollMarginTop: 24,
            }}
          >
            <Kartu sx={{ p: { xs: 2, md: 2.5 } }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: 2,
                  mb: 1.5,
                  flexWrap: 'wrap',
                }}
              >
                <Box>
                  <Typography
                    component="h2"
                    sx={{
                      fontFamily: PETA_DISPLAY_FONT,
                      fontSize: 20,
                      fontWeight: 600,
                      letterSpacing: '-0.01em',
                      color: PETA.text,
                    }}
                  >
                    Peta kepadatan
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: PETA.muted, mt: 0.25 }}>
                    {fmt.format(data?.ringkas.totalProvinsi ?? 0)} provinsi berdata ·{' '}
                    {fmt.format(data?.ringkas.totalMahasiswaAktif ?? 0)} mahasiswa
                  </Typography>
                </Box>
                {terpilih && (
                  <Button
                    size="small"
                    onClick={() => pilihProvinsi(null)}
                    sx={{
                      textTransform: 'none',
                      fontSize: 12,
                      fontWeight: 600,
                      color: PETA.accentDark,
                      minHeight: 44,
                      borderRadius: `${PETA_RADIUS.control}px`,
                      '&:hover': { bgcolor: PETA.accentSoft },
                    }}
                  >
                    Tampilkan semua
                  </Button>
                )}
              </Box>

              {memuat ? (
                <Skeleton variant="rounded" height={340} sx={{ borderRadius: 3 }} />
              ) : (
                <PetaProvinsi
                  data={perProvinsi.map((item) => ({ provinsi: item.provinsi, total: item.total }))}
                  terpilih={terpilih}
                  onPilih={pilihProvinsi}
                />
              )}

              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 2 }}>
                {perProvinsi.map((provinsi) => {
                  const kunci = kunciProvinsi(provinsi.provinsi);
                  const aktif = kunci === terpilih;
                  return (
                    <Chip
                      key={kunci}
                      clickable
                      label={`${namaProvinsiBersih(provinsi.provinsi)} · ${fmt.format(provinsi.total)}`}
                      onClick={() => pilihProvinsi(aktif ? null : kunci, namaProvinsiBersih(provinsi.provinsi))}
                      sx={{
                        height: 32,
                        fontSize: 12,
                        fontWeight: aktif ? 700 : 500,
                        bgcolor: aktif ? PETA.accent : PETA.surfaceMuted,
                        color: aktif ? '#FFFFFF' : PETA.text,
                        border: `1px solid ${aktif ? PETA.accent : PETA.border}`,
                        borderRadius: '999px',
                        '&:hover': { bgcolor: aktif ? PETA.accentDark : PETA.hover },
                      }}
                    />
                  );
                })}
              </Box>
            </Kartu>

            <Kartu sx={{ p: { xs: 2, md: 2.5 } }}>
              <PanelProvinsi nama={namaAktif} provinsi={provinsiAktif} />
            </Kartu>
          </Box>
        )}

        {/* ——— Peringkat + kampus tanpa katalog ——— */}
        {(memuat || (data && data.ringkas.totalMahasiswaAktif > 0)) && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.4fr) minmax(300px, 1fr)' },
              gap: { xs: 2.5, lg: 3 },
              mt: { xs: 3, md: 4 },
              alignItems: 'start',
            }}
          >
            <Kartu>
              <Box sx={{ px: { xs: 2, md: 2.5 }, pt: { xs: 2, md: 2.5 }, pb: 1 }}>
                <Typography
                  component="h2"
                  sx={{
                    fontFamily: PETA_DISPLAY_FONT,
                    fontSize: 20,
                    fontWeight: 600,
                    letterSpacing: '-0.01em',
                    color: PETA.text,
                  }}
                >
                  Peringkat provinsi
                </Typography>
                <Typography sx={{ fontSize: 12, color: PETA.muted, mt: 0.25 }}>
                  Diurutkan dari jumlah mahasiswa aktif terbanyak; klik untuk menyaring peta.
                </Typography>
                <TextField
                  value={cari}
                  onChange={(event) => setCari(event.target.value)}
                  placeholder="Cari provinsi…"
                  size="small"
                  fullWidth
                  inputProps={{ 'aria-label': 'Cari provinsi pada peringkat' }}
                  sx={{
                    mt: 1.5,
                    '& .MuiOutlinedInput-root': {
                      borderRadius: `${PETA_RADIUS.control}px`,
                      bgcolor: PETA.bg,
                      fontSize: 13,
                    },
                  }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRoundedIcon sx={{ fontSize: 18, color: PETA.muted }} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Box>
              <Box component="ol" sx={{ m: 0, p: { xs: 1, md: 1.5 } }}>
                {memuat && (
                  <Box sx={{ p: 1.5 }}>
                    <Stack spacing={1.5}>
                      {[0, 1, 2, 3].map((item) => (
                        <Skeleton key={item} variant="rounded" height={44} />
                      ))}
                    </Stack>
                  </Box>
                )}
                {!memuat &&
                  perProvinsiTampil.map((provinsi) => (
                    <BarisPeringkat
                      key={provinsi.provinsi}
                      provinsi={provinsi}
                      peringkat={perProvinsi.indexOf(provinsi) + 1}
                      maks={maks}
                      aktif={kunciProvinsi(provinsi.provinsi) === terpilih}
                      onPilih={() => {
                        const kunci = kunciProvinsi(provinsi.provinsi);
                        setTerpilih(terpilih === kunci ? null : kunci);
                      }}
                    />
                  ))}
                {!memuat && perProvinsiTampil.length === 0 && (
                  <Box sx={{ px: 2, py: 3, textAlign: 'center' }}>
                    <Typography sx={{ fontSize: 13, color: PETA.muted }}>
                      Tidak ada provinsi yang cocok dengan “{cari.trim()}”.
                    </Typography>
                    <Button
                      size="small"
                      onClick={() => setCari('')}
                      sx={{ mt: 0.5, textTransform: 'none', fontSize: 12.5, minHeight: 40 }}
                    >
                      Hapus pencarian
                    </Button>
                  </Box>
                )}
              </Box>
            </Kartu>

            <Kartu sx={{ p: { xs: 2, md: 2.5 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: `${PETA_RADIUS.control}px`,
                    bgcolor: kampusTanpaKatalog.length > 0 ? PETA.warningSoft : PETA.successSoft,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {kampusTanpaKatalog.length > 0 ? (
                    <WarningAmberRoundedIcon sx={{ fontSize: 18, color: PETA.warning }} />
                  ) : (
                    <SchoolOutlinedIcon sx={{ fontSize: 18, color: PETA.success }} />
                  )}
                </Box>
                <Box>
                  <Typography
                    component="h2"
                    sx={{
                      fontFamily: PETA_DISPLAY_FONT,
                      fontSize: 18,
                      fontWeight: 600,
                      color: PETA.text,
                    }}
                  >
                    Katalog kampus
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: PETA.muted }}>
                    {kampusTanpaKatalog.length > 0
                      ? `${kampusTanpaKatalog.length} kampus tujuan belum terdaftar`
                      : 'Semua kampus tujuan sudah terdaftar'}
                  </Typography>
                </Box>
              </Box>

              {kampusTanpaKatalog.length > 0 ? (
                <Box component="ul" sx={{ m: 0, p: 0, mt: 2 }}>
                  {kampusTanpaKatalog.slice(0, 6).map((kampus) => (
                    <Box
                      component="li"
                      key={`${kampus.provinsi}-${kampus.universitas}`}
                      sx={{
                        listStyle: 'none',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 1,
                        py: 1,
                        borderTop: `1px solid ${PETA.border}`,
                        '&:first-of-type': { borderTop: 'none' },
                      }}
                    >
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600, color: PETA.text }}>
                          {kampus.universitas}
                        </Typography>
                        <Typography sx={{ fontSize: 11, color: PETA.muted }}>
                          {namaProvinsiBersih(kampus.provinsi)} · {fmt.format(kampus.total)} mahasiswa
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                  {kampusTanpaKatalog.length > 6 && (
                    <Typography sx={{ fontSize: 12, color: PETA.muted, pt: 1 }}>
                      +{kampusTanpaKatalog.length - 6} kampus lain
                    </Typography>
                  )}
                </Box>
              ) : (
                <Typography sx={{ fontSize: 13, color: PETA.muted, mt: 1.5, lineHeight: 1.6 }}>
                  Setiap kampus yang menjadi tujuan mahasiswa aktif sudah punya profil di katalog,
                  sehingga jumlah mahasiswa per jurusan bisa ditelusuri sampai detail.
                </Typography>
              )}

              <Button
                component={Link}
                to={RUTE.profilUniversitas}
                endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  mt: 1.5,
                  textTransform: 'none',
                  fontSize: 13,
                  fontWeight: 600,
                  color: PETA.accentDark,
                  px: 0,
                  minHeight: 44,
                  '&:hover': { bgcolor: 'transparent', color: PETA.accent },
                }}
              >
                Kelola katalog universitas
              </Button>
            </Kartu>
          </Box>
        )}

        <Typography sx={{ fontSize: 11.5, color: PETA.faint, mt: 3, lineHeight: 1.6 }}>
          Angka: tabel beasiswa berstatus Aktif, dikelompokkan menurut provinsi asal siswa; mahasiswa
          dihitung sekali per provinsi, kampus, dan jurusan. Batas wilayah: BAKOSURTANAL/growasia via
          superpikar/indonesia-geojson (34 provinsi) ditambah 4 provinsi hasil pemekaran Papua dari
          Kemendagri via ardian28/GeoJson-Indonesia-38-Provinsi — total 38 wilayah.
        </Typography>
      </Box>
    </Box>
  );
}
