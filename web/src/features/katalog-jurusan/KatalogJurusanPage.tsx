/**
 * Halaman Katalog Jurusan — arsitektur Master-Detail (tanpa berpindah halaman).
 *
 * Struktur:
 * - Top bar: eyebrow "KATALOG PROGRAM", H1 "Jurusan, tanpa berpindah halaman.",
 *   subjudul instruksi + counter dinamis "• {total_jurisan} Jurusan".
 * - Split view: kiri (~45%) / kanan (~55%) yang bisa di-scroll.
 *   Default: panel kiri HANYA menampilkan Visualisasi Peta Sebaran Universitas;
 *   header detail, statistik, tabel universitas & tombol aksi TERSEMBUNYI.
 *   Ketika diklik satu jurusan: header detail jurusan + peta terfokus +
 *   statistik + daftar universitas + footer aksi muncul dengan transisi halus.
 * - Panel Kanan SELALU menampilkan daftar jurusan dengan pencarian & filter.
 *
 * Semua isi (nama jurusan, nama universitas, negara, angka) dirender
 * secara dinamis dari struktur data/props — array array of objects —
 * agar mudah diganti dataset apa pun di kemudian hari.
 */

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import { apiGet, apiDelete } from '../../api/client';
import { useI18n } from '../../i18n/I18nProvider';
import { PetaSebaran } from './PetaSebaran';
import { JurusanFormDialog, KonfirmasiHapusDialog, JurusanAwal } from '../akademik/AkademikFormDialog';
import {
  agregasiKatalog,
  agregasiSebaranNegara,
  kunciNama,
  JurusanBarisBackend,
  UniversitasCatalogRow,
  BeasiswaKatalogBaris,
  JurusanCatalogItem,
} from './katalogJurusanLogic';
import {
  PETA,
  PETA_RADIUS,
  PETA_DISPLAY_FONT,
  PETA_TEXT_FONT,
  PETA_MOTION,
} from '../../theme/petaTenang';

interface CatalogPayload {
  rows: JurusanCatalogItem[];
  universitas: UniversitasCatalogRow[];
  beasiswa: BeasiswaKatalogBaris[];
  totalJurusan: number;
}

/** Kartu statistik 3 kolom pada panel kiri saat jurusan dipilih. */
function KartuStat({ label, nilai, sublabel }: { label: string; nilai: string; sublabel: string }) {
  return (
    <Box
      sx={{
        background: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: '0 1px 2px rgba(27, 26, 23, 0.05)',
        p: '16px',
        minWidth: 0,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <Typography sx={{ m: 0, fontSize: '12px', color: PETA.faint, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography sx={{ m: 0, mt: '4px', fontFamily: PETA_DISPLAY_FONT, fontSize: '26px', lineHeight: 1.1, color: PETA.text, fontWeight: 700 }}>
        {nilai}
      </Typography>
      <Typography sx={{ m: 0, mt: '2px', fontSize: '12.5px', color: PETA.muted }}>{sublabel}</Typography>
    </Box>
  );
}

/** Satu baris item jurusan yang diklik di Panel Kanan. */
function BarisJurusanItem({
  baris,
  terpilih,
  onPilih,
}: {
  baris: JurusanCatalogItem;
  terpilih: boolean;
  onPilih: (baris: JurusanCatalogItem) => void;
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
        borderRadius: `${PETA_RADIUS.control}px`,
        border: `1px solid ${terpilih ? PETA.accentLine : 'transparent'}`,
        bgcolor: terpilih ? PETA.surfaceMuted : 'transparent',
        transition: 'background-color 140ms ease-out, border-color 140ms ease-out',
        '&:hover': { bgcolor: PETA.hover },
        '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: -2 },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="p"
          sx={{ m: 0, fontFamily: PETA_TEXT_FONT, fontSize: '14.5px', fontWeight: terpilih ? 600 : 500, color: PETA.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {baris.nama}
        </Typography>
        <Typography component="p" sx={{ m: 0, mt: '2px', fontFamily: PETA_TEXT_FONT, fontSize: '12.5px', color: PETA.muted }}>
          {baris.jumlahUniversitas} Universitas · {baris.jumlahNegara} Negara · {baris.totalMahasiswa} Mahasiswa
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {baris.jenjang.slice(0, 3).map((jenjang: string) => (
          <Chip
            key={jenjang}
            label={jenjang}
            size="small"
            sx={{
              height: 20,
              bgcolor: PETA.accentSoft,
              color: PETA.accentDark,
              border: `1px solid ${PETA.accentLine}`,
              borderRadius: `${PETA_RADIUS.pill}px`,
              fontWeight: 600,
              fontSize: '11px',
            }}
          />
        ))}
      </Box>
    </Box>
  );
}

/** Ikon bendera dinamis + nama negara (ikon bendera + nama negara). */
function KodeNegaraBadge({ negara }: { negara: string | null }) {
  const kunci = (negara ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const emoji = (() => {
    switch (kunci) {
      case 'indonesia': return '🇮🇩';
      case 'united states': return '🇺🇸';
      case 'australia': return '🇦🇺';
      case 'japan': return '🇯🇵';
      case 'south korea': return '🇰🇷';
      case 'china': return '🇨🇳';
      case 'malaysia': return '🇲🇾';
      case 'singapore': return '🇸🇬';
      case 'germany': return '🇩🇪';
      case 'united kingdom': return '🇬🇧';
      case 'france': return '🇫🇷';
      case 'canada': return '🇨🇦';
      default: return <LanguageRoundedIcon sx={{ fontSize: 15 }} color="inherit" />;
    }
  })();
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
      {typeof emoji === 'string' ? (
        <Box component="span" aria-hidden sx={{ fontSize: '13px', lineHeight: 1 }}>{emoji}</Box>
      ) : (
        <Box sx={{ display: 'inline-flex' }}>{emoji}</Box>
      )}
      <Typography component="span" sx={{ fontSize: '13px', color: PETA.text }}>{negara ?? '—'}</Typography>
    </Box>
  );
}

/** Peta sebaran dinamis (dark teal) beserta label jumlah per negara. */
function BadgePill({ nilai }: { nilai: string }) {
  return (
    <Chip
      label={nilai}
      size="small"
      sx={{
        height: 20,
        bgcolor: PETA.accentSoft,
        color: PETA.accentDark,
        border: `1px solid ${PETA.accentLine}`,
        borderRadius: `${PETA_RADIUS.pill}px`,
        fontWeight: 600,
        fontSize: '11px',
      }}
    />
  );
}

export function KatalogJurusanPage() {
  const { t } = useI18n();

  const [cariMentah, setCariMentah] = useState('');
  const [cari, setCari] = useState('');
  const [filterNegara, setFilterNegara] = useState('');
  const [filterBidang, setFilterBidang] = useState('');
  const [filterJenjang, setFilterJenjang] = useState('');
  const [urutan, setUrutan] = useState('nama_asc');
  const [terpilih, setTerpilih] = useState<JurusanCatalogItem | null>(null);

  // Filter lokal panel kiri saat jurusan dipilih.
  const [cariUniversitasLokal, setCariUniversitasLokal] = useState('');
  const [filterUniLokal, setFilterUniLokal] = useState('');
  const [filterNegaraLokal, setFilterNegaraLokal] = useState('');
  const [filterJenjangLokal, setFilterJenjangLokal] = useState('');

  const [hapusTarget, setHapusTarget] = useState<JurusanCatalogItem | null>(null);
  const [formJurusanBuka, setFormJurusanBuka] = useState(false);
  const [suntinganJurusan, setSuntinganJurusan] = useState<JurusanCatalogItem | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  // Debounce 300 ms pencarian global.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCari(cariMentah.trim());
      setFilterUniLokal('');
      setFilterNegaraLokal('');
      setFilterJenjangLokal('');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [cariMentah]);

  const katalogQuery = useQuery<CatalogPayload>({
    queryKey: ['katalog-jurusan-catalog'],
    queryFn: async () => {
      const [jurusanRows, universitasRows, beasiswaRows] = await Promise.all([
        ((await apiGet<JurusanBarisBackend[]>('/api/jurusan?limit=500&orderby=jurusan&ordertype=asc')).data) ?? [],
        ((await apiGet<UniversitasCatalogRow[]>('/api/universitas?limit=500&orderby=nama_universitas&ordertype=asc')).data) ?? [],
        ((await apiGet<BeasiswaKatalogBaris[]>('/api/beasiswa?limit=500')).data) ?? [],
      ]);

      const rows = agregasiKatalog(
        jurusanRows,
        universitasRows,
        beasiswaRows,
      );

      return {
        rows,
        universitas: universitasRows,
        beasiswa: beasiswaRows,
        totalJurusan: rows.length,
      };
    },
  });

  const katalog = katalogQuery.data?.rows ?? [];
  const universitasList = katalogQuery.data?.universitas ?? [];
  const sebaranGlobal = useMemo(() => agregasiSebaranNegara(universitasList), [universitasList]);
  const sebaranTerpilih = useMemo(() => {
    if (!terpilih) return [];
    const negaraMilikTerpilih = new Set(
      terpilih.universitas.map((u) => kunciNama(u.negara)).filter((k) => k !== ''),
    );
    return sebaranGlobal.filter((item) => negaraMilikTerpilih.has(kunciNama(item.negara)));
  }, [terpilih, sebaranGlobal]);
  const terpilihFokusNegara = useMemo(
    () => terpilih?.universitas.map((u) => u.negara ?? '').filter((n): n is string => Boolean(n)),
    [terpilih],
  );

  /** Peta terfokus ke sebaran negara & universitas milik jurusan dipilih */
  const memuat = katalogQuery.isPending;
  const galat = katalogQuery.error;

  // Filter & pengurutan daftar jurusan kanan.
  const daftarTerfilter = useMemo(() => {
    const hasil = katalog.filter((item) => {
      if (cari && !item.nama.toLowerCase().includes(cari.toLowerCase())) return false;
      if (filterNegara) {
        const adaNegara = item.universitas.some((uni) => kunciNama(uni.negara) === kunciNama(filterNegara));
        if (!adaNegara) return false;
      }
      if (filterBidang && kunciNama(item.nama) !== kunciNama(filterBidang)) return false;
      if (filterJenjang && !item.jenjang.some((jenjang) => kunciNama(jenjang) === kunciNama(filterJenjang))) return false;
      return true;
    });

    const urutanKey = urutan;
    return [...hasil].sort((a, b) => {
      if (urutanKey === 'banyak_univ') return b.jumlahUniversitas - a.jumlahUniversitas;
      if (urutanKey === 'banyak_mahasiswa') return b.totalMahasiswa - a.totalMahasiswa;
      return a.nama.localeCompare(b.nama, 'id');
    });
  }, [katalog, cari, filterNegara, filterBidang, filterJenjang, urutan]);

  const jumlahTerfilter = daftarTerfilter.length;

  /** Dropdown options dinamis dari dataset aktif. */
  const opsiNegara = useMemo(
    () => [...new Set(katalog.flatMap((item) => item.universitas.map((u) => u.negara).filter((n): n is string => Boolean(n))))].sort((a, b) => a.localeCompare(b, 'id')),
    [katalog],
  );
  const opsiBidang = useMemo(() => katalog.map((item) => item.nama).sort((a, b) => a.localeCompare(b, 'id')), [katalog]);
  const opsiJenjang = useMemo(
    () => [...new Set(katalog.flatMap((item) => item.jenjang))].sort((a, b) => a.localeCompare(b, 'id')),
    [katalog],
  );

  const terpilihUniversitas = terpilih
    ? terpilih.universitas.filter((uni) => {
        if (cariUniversitasLokal && !uni.nama_universitas.toLowerCase().includes(cariUniversitasLokal.toLowerCase())) return false;
        if (filterUniLokal && kunciNama(uni.nama_universitas) !== kunciNama(filterUniLokal)) return false;
        if (filterNegaraLokal && kunciNama(uni.negara) !== kunciNama(filterNegaraLokal)) return false;
        if (filterJenjangLokal && !uni.jenjangPendidikan.some((jenjang) => kunciNama(jenjang) === kunciNama(filterJenjangLokal))) return false;
        return true;
      })
    : [];

  const toggleTerpilih = (baris: JurusanCatalogItem) => {
    setTerpilih((sebelumnya) => (sebelumnya?.id === baris.id ? null : baris));
    setCariUniversitasLokal('');
    setFilterUniLokal('');
    setFilterNegaraLokal('');
    setFilterJenjangLokal('');
  };

  const konfirmasiHapus = async () => {
    if (!hapusTarget) return;
    try {
      await apiDelete(`/api/jurusan/${hapusTarget.id}`);
      if (terpilih?.id === hapusTarget.id) setTerpilih(null);
      setHapusTarget(null);
      await katalogQuery.refetch();
    } catch (galatHapus: unknown) {
      setPesan(galatHapus instanceof Error ? galatHapus.message : 'Jurusan gagal dihapus');
    }
  };

  return (
    <Box
      sx={{
        bgcolor: PETA.bg,
        color: PETA.text,
        fontFamily: PETA_TEXT_FONT,
        px: { xs: '16px', md: '36px' },
        py: { xs: '24px', md: '36px' },
      }}
    >
      {/* Kepala halaman */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'flex-end' }}
        gap="16px"
        sx={{ mb: '24px' }}
      >
        <Box>
          <Typography component="p" sx={{ m: 0, fontSize: '12px', fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: PETA.accent }}>
            {t('katalog.eyebrow')}
          </Typography>
          <Typography component="h1" sx={{ m: 0, mt: '8px', fontFamily: PETA_DISPLAY_FONT, fontSize: { xs: '28px', md: '40px' }, lineHeight: 1.08, letterSpacing: '-0.015em', color: PETA.text }}>
            {t('katalog.judul')}
          </Typography>
          <Typography sx={{ m: 0, mt: '10px', maxWidth: '58ch', fontSize: '14.5px', lineHeight: 1.6, color: PETA.muted }}>
            {t('katalog.subjudul')}
          </Typography>
        </Box>

        <Stack direction="row" alignItems="center" gap="14px" flexWrap="wrap">
          <Stack direction="row" gap="10px" alignItems="center">
            <IconButton aria-label="Notifikasi" size="small" sx={{ color: PETA.muted }}>
              <NotificationsOutlinedIcon />
            </IconButton>
            <Avatar sx={{ bgcolor: PETA.accentSoft, color: PETA.accent, width: 36, height: 36, borderRadius: `${PETA_RADIUS.control}px`, border: `1px solid ${PETA.accentLine}` }}>
              <LanguageRoundedIcon sx={{ fontSize: 20 }} />
            </Avatar>
          </Stack>
          <Typography
            sx={{
              m: 0,
              fontSize: '13px',
              color: PETA.faint,
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
              fontWeight: 600,
            }}
          >
            {memuat ? 'Menghitung…' : `• ${t('katalog.totalJurusan', { total: katalog.length })}`}
          </Typography>
        </Stack>
      </Stack>

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'center' }}
        gap="12px"
        sx={{ mb: '16px' }}
      >
        <Stack direction={{ xs: 'column', sm: 'row' }} gap="10px" alignItems="stretch">
          <TextField
            value={cariMentah}
            onChange={(e) => setCariMentah(e.target.value)}
            placeholder={t('katalog.cariJurusanPlaceholder')}
            size="small"
            fullWidth
            sx={{
              maxWidth: { md: 360 },
              '& .MuiOutlinedInput-root': {
                bgcolor: PETA.surface,
                borderRadius: `${PETA_RADIUS.control}px`,
                color: PETA.text,
                fontSize: '14px',
                minHeight: 44,
                '& fieldset': { borderColor: PETA.border },
                '&:hover fieldset': { borderColor: PETA.borderStrong },
                '&.Mui-focused fieldset': { borderColor: PETA.accent, borderWidth: '1px' },
              },
              '& input::placeholder': { color: PETA.faint, opacity: 1 },
            }}
          />
          <TextField select value={filterNegara} onChange={(e) => setFilterNegara(e.target.value)} size="small" sx={{ minWidth: 160 }}>
            <MenuItem value="">{t('katalog.semuaNegara')}</MenuItem>
            {opsiNegara.map((negara) => (
              <MenuItem key={negara} value={negara}>{negara}</MenuItem>
            ))}
          </TextField>
          <TextField select value={filterBidang} onChange={(e) => setFilterBidang(e.target.value)} size="small" sx={{ minWidth: 160 }}>
            <MenuItem value="">{t('katalog.bidangStudi')}</MenuItem>
            {opsiBidang.map((bidang) => (
              <MenuItem key={bidang} value={bidang}>{bidang}</MenuItem>
            ))}
          </TextField>
          <TextField select value={filterJenjang} onChange={(e) => setFilterJenjang(e.target.value)} size="small" sx={{ minWidth: 170 }}>
            <MenuItem value="">{t('katalog.filterJenjang')}</MenuItem>
            {opsiJenjang.map((jenjang) => (
              <MenuItem key={jenjang} value={jenjang}>{jenjang}</MenuItem>
            ))}
          </TextField>
          <TextField
            select
            value={urutan}
            onChange={(e) => setUrutan(e.target.value)}
            size="small"
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="nama_asc">Urutkan: Nama (A-Z)</MenuItem>
            <MenuItem value="banyak_univ">Urutkan: Banyak Universitas</MenuItem>
            <MenuItem value="banyak_mahasiswa">Urutkan: Banyak Mahasiswa</MenuItem>
          </TextField>
        </Stack>

        <Button
          variant="contained"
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
            color: '#FFFFFF',
            bgcolor: PETA.accent,
            borderRadius: `${PETA_RADIUS.control}px`,
            boxShadow: 'none',
            '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
          }}
        >
          {t('katalog.tambahJurusan')}
        </Button>
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '5fr 7fr' }, gap: '20px', alignItems: 'start' }}>
        {/* Panel Kiri — default: hanya peta; terpilih: header detail + peta terfokus + statistik + daftar universitas + footer aksi */}
        <Box sx={{ gridColumn: { xs: '1 / -1' } }}>
          <Box
            component="div"
            sx={{
              display: 'grid',
              transition: `grid-template-rows ${PETA_MOTION.slow} ${PETA_MOTION.ease}`,
              gridTemplateRows: terpilih ? '1fr' : '0fr',
            }}
          >
            <Box sx={{ overflow: 'hidden' }}>
              {terpilih && (
                <>
                  {/* Header Detail Jurusan */}
                  <Box
                    sx={{
                      background: PETA.surface,
                      border: `1px solid ${PETA.border}`,
                      borderRadius: `${PETA_RADIUS.card}px`,
                      overflow: 'hidden',
                      boxShadow: '0 1px 2px rgba(27, 26, 23, 0.05)',
                      mb: '16px',
                    }}
                  >
                    <Box
                      sx={{
                        px: '20px',
                        pt: '18px',
                        pb: '16px',
                        bgcolor: PETA.accentSoft,
                        borderBottom: `1px solid ${PETA.accentLine}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <Box>
                        <Typography component="p" sx={{ m: 0, fontSize: '12px', fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase', color: PETA.accentDark }}>
                          {t('katalog.detailEyebrow')}
                        </Typography>
                        <Typography component="h2" sx={{ m: 0, mt: '6px', fontFamily: PETA_DISPLAY_FONT, fontSize: '24px', lineHeight: 1.2, color: PETA.text }}>
                          {terpilih.nama}
                        </Typography>
                        <Typography component="p" sx={{ m: 0, mt: '4px', fontSize: '13px', color: PETA.muted }}>
                          Jenjang Pendidikan: {terpilih.jenjang.length ? terpilih.jenjang.join(' · ') : 'Tidak diketahui'}
                        </Typography>
                      </Box>
                      <Stack direction="row" gap="6px" alignItems="center">
                        <Chip label={terpilih.status} size="small" sx={{ height: 22, bgcolor: PETA.accentSoft, color: PETA.accentDark, border: `1px solid ${PETA.accentLine}`, borderRadius: PETA_RADIUS.pill, fontWeight: 600, fontSize: '11px' }} />
                        <IconButton
                          aria-label="Edit jurusan"
                          onClick={() => {
                            setSuntinganJurusan(terpilih);
                            setFormJurusanBuka(true);
                          }}
                        >
                          <EditOutlinedIcon />
                        </IconButton>
                        <IconButton
                          aria-label="Bagikan sebaran jurusan"
                          onClick={() => setPesan('Link sebaran disiapkan untuk dibagikan.')}
                        >
                          <ShareOutlinedIcon />
                        </IconButton>
                        <IconButton aria-label="Tutup detail jurusan" onClick={() => setTerpilih(null)} sx={{ color: PETA.muted }}>
                          <CloseRoundedIcon />
                        </IconButton>
                      </Stack>
                    </Box>
                  </Box>

                  {/* Peta terfokus ke sebaran negara & universitas milik jurusan dipilih */}
                  <Box sx={{ mb: '16px' }}>
                    <PetaSebaran sebaran={sebaranTerpilih} fokusNegara={terpilihFokusNegara} />
                  </Box>

                  {/* Kartu Statistik 3 kolom */}
                  <Stack direction="row" gap="12px" mb="16px">
                    <KartuStat
                      label={t('katalog.statTotalUniversitas')}
                      nilai={String(terpilih.jumlahUniversitas)}
                      sublabel={t('katalog.statSubUniversitas')}
                    />
                    <KartuStat
                      label={t('katalog.statSebaranNegara')}
                      nilai={String(terpilih.jumlahNegara)}
                      sublabel={t('katalog.statGlobal')}
                    />
                    <KartuStat
                      label={t('katalog.statTotalMahasiswa')}
                      nilai={String(terpilih.totalMahasiswa)}
                      sublabel="Jumlah mahasiswa"
                    />
                  </Stack>

                  {/* Daftar Universitas */}
                  <Box
                    sx={{
                      background: PETA.surface,
                      border: `1px solid ${PETA.border}`,
                      borderRadius: `${PETA_RADIUS.card}px`,
                      overflow: 'hidden',
                      mb: '16px',
                    }}
                  >
                    <Box sx={{ px: '20px', pt: '18px', pb: '14px', borderBottom: `1px solid ${PETA.border}` }}>
                      <Typography component="h2" sx={{ m: 0, fontFamily: PETA_DISPLAY_FONT, fontSize: '18px', color: PETA.text }}>
                        {t('katalog.daftarUniversitasJudul')}
                      </Typography>
                    </Box>
                    <Box sx={{ px: '16px', py: '12px', display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr 1fr' }, gap: '10px' }}>
                      <TextField value={cariUniversitasLokal} onChange={(e) => setCariUniversitasLokal(e.target.value)} placeholder={t('katalog.pencariUniversitas')} size="small" fullWidth sx={{ '& .MuiOutlinedInput-root': { bgcolor: PETA.surfaceMuted, borderRadius: `${PETA_RADIUS.control}px`, minHeight: 44 } }} />
                      <TextField select value={filterUniLokal} onChange={(e) => setFilterUniLokal(e.target.value)} size="small" sx={{ '& .MuiOutlinedInput-root': { bgcolor: PETA.surfaceMuted, borderRadius: `${PETA_RADIUS.control}px`, minHeight: 44 } }}>
                        <MenuItem value="">{t('katalog.filterUniversitas')}</MenuItem>
                        {terpilih.universitas.map((u) => (
                          <MenuItem key={u.nama_universitas} value={u.nama_universitas}>{u.nama_universitas}</MenuItem>
                        ))}
                      </TextField>
                      <TextField select value={filterNegaraLokal} onChange={(e) => setFilterNegaraLokal(e.target.value)} size="small" sx={{ '& .MuiOutlinedInput-root': { bgcolor: PETA.surfaceMuted, borderRadius: `${PETA_RADIUS.control}px`, minHeight: 44 } }}>
                        <MenuItem value="">{t('katalog.negaraBagian')}</MenuItem>
                        {[...new Set(terpilihUniversitas.map((u) => u.negara).filter((n): n is string => Boolean(n)))].sort((a, b) => a.localeCompare(b, 'id')).map((negara) => (
                          <MenuItem key={negara} value={negara}>{negara}</MenuItem>
                        ))}
                      </TextField>
                      <TextField select value={filterJenjangLokal} onChange={(e) => setFilterJenjangLokal(e.target.value)} size="small" sx={{ '& .MuiOutlinedInput-root': { bgcolor: PETA.surfaceMuted, borderRadius: `${PETA_RADIUS.control}px`, minHeight: 44 } }}>
                        <MenuItem value="">{t('katalog.filterJenjang')}</MenuItem>
                        {[...new Set(terpilihUniversitas.flatMap((u) => u.jenjangPendidikan))].sort((a, b) => a.localeCompare(b, 'id')).map((jenjang) => (
                          <MenuItem key={jenjang} value={jenjang}>{jenjang}</MenuItem>
                        ))}
                      </TextField>
                    </Box>
                    <Box sx={{ px: '16px', pb: '16px' }}>
                      {terpilihUniversitas.length === 0 ? (
                        <Typography component="p" sx={{ m: 0, p: '24px', textAlign: 'center', fontSize: '13.5px', color: PETA.muted }}>
                          Tidak ada universitas yang cocok dengan filter ini.
                        </Typography>
                      ) : (
                        <Box component="table" sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 6px' }}>
                          <Box component="thead">
                            <Box component="tr" sx={{ bgcolor: PETA.surfaceMuted }}>
                              <Box component="th" sx={thCellStyle}>Universitas</Box>
                              <Box component="th" sx={thCellStyle}>Negara</Box>
                              <Box component="th" sx={thCellStyle}>{t('katalog.negaraBagian')}</Box>
                              <Box component="th" sx={thCellStyle}>Total Mahasiswa</Box>
                              <Box component="th" sx={thCellStyle}>Jenjang Pendidikan</Box>
                            </Box>
                          </Box>
                          <Box component="tbody">
                            {terpilihUniversitas.map((uni) => (
                              <Box component="tr" key={`${uni.nama_universitas}-${uni.negara}`}>
                                <Box component="td" sx={tdCellStyle}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Typography component="span" sx={{ fontWeight: 600, fontSize: '13.5px', color: PETA.text }}>{uni.nama_universitas}</Typography>
                                  </Box>
                                </Box>
                                <Box component="td" sx={tdCellStyle}>
                                  <KodeNegaraBadge negara={uni.negara} />
                                </Box>
                                <Box component="td" sx={tdCellStyle}>{uni.negara_bagian ?? '—'}</Box>
                                <Box component="td" sx={tdCellStyle}>{uni.totalMahasiswa}</Box>
                                <Box component="td" sx={tdCellStyle}>
                                  {uni.jenjangPendidikan.length ? uni.jenjangPendidikan.map((j) => <BadgePill key={j} nilai={j} />) : '—'}
                                </Box>
                              </Box>
                            ))}
                          </Box>
                        </Box>
                      )}
                    </Box>
                  </Box>

                  {/* Footer Aksi Panel Kiri */}
                  <Stack direction="row" gap="8px" mb="16px">
                    <Button
                      onClick={() => { setSuntinganJurusan(terpilih); setFormJurusanBuka(true); }}
                      startIcon={<EditOutlinedIcon sx={{ fontSize: 16 }} />}
                      sx={{ flex: 1, textTransform: 'none', fontWeight: 600, fontSize: '13px', minHeight: 44, color: PETA.accentDark, bgcolor: PETA.accentSoft, border: `1px solid ${PETA.accentLine}`, borderRadius: `${PETA_RADIUS.control}px`, '&:hover': { bgcolor: PETA.accentSoft, borderColor: PETA.accent } }}
                    >
                      {t('katalog.ubahJurusan')}
                    </Button>
                    <Button
                      variant="outlined"
                      startIcon={<LanguageRoundedIcon sx={{ fontSize: 16 }} />}
                      sx={{ textTransform: 'none', fontWeight: 600, fontSize: '13px', minHeight: 44, color: PETA.accentDark, bgcolor: PETA.surfaceMuted, borderRadius: `${PETA_RADIUS.control}px` }}
                    >
                      {t('katalog.hubungkanUniversitas')}
                    </Button>
                    <Button
                      onClick={() => setHapusTarget(terpilih)}
                      startIcon={<DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />}
                      sx={{ flex: 1, textTransform: 'none', fontWeight: 600, fontSize: '13px', minHeight: 44, color: PETA.danger, border: `1px solid ${PETA.dangerSoft}`, borderRadius: `${PETA_RADIUS.control}px`, '&:hover': { bgcolor: PETA.dangerSoft } }}
                    >
                      {t('katalog.hapus')}
                    </Button>
                  </Stack>
                </>
              )}
            </Box>
          </Box>
        </Box>

        {/* Panel Kanan: Daftar Jurusan SELALU tampil */}
        <Box>
          <Box
            sx={{
              borderRadius: `${PETA_RADIUS.card}px`,
              border: `1px solid ${PETA.border}`,
              bgcolor: PETA.surfaceMuted,
              overflow: 'hidden',
              minHeight: 360,
            }}
          >
            {memuat ? (
              <Stack gap="2px" sx={{ p: '6px' }}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} variant="rectangular" height={56} sx={{ bgcolor: PETA.surfaceMuted }} />
                ))}
              </Stack>
            ) : daftarTerfilter.length === 0 ? (
              <Box sx={{ p: '32px', textAlign: 'center' }}>
                <Typography component="p" sx={{ m: 0, fontSize: '15px', color: PETA.text }}>{t('katalog.tidakAdaJurusanCocok')}</Typography>
                <Button
                  onClick={() => {
                    setCariMentah('');
                    setCari('');
                    setFilterNegara('');
                    setFilterBidang('');
                    setFilterJenjang('');
                    setUrutan('nama_asc');
                  }}
                  sx={{ mt: '16px', color: PETA.accent, textTransform: 'none', fontFamily: PETA_TEXT_FONT }}
                >
                  {t('katalog.aturUlangPencarian')}
                </Button>
              </Box>
            ) : (
              <Stack gap="2px" sx={{ p: '6px' }}>
                {daftarTerfilter.map((baris) => (
                  <BarisJurusanItem
                    key={baris.id}
                    baris={baris}
                    terpilih={terpilih?.id === baris.id}
                    onPilih={toggleTerpilih}
                  />
                ))}
              </Stack>
            )}
          </Box>

          {/* Counter dinamis setelah header daftar */}
          <Typography
            component="p"
            sx={{ m: 0, mt: '10px', textAlign: 'right', fontSize: '12.5px', color: PETA.faint, fontVariantNumeric: 'tabular-nums' }}
          >
            {memuat ? 'Memuat…' : `${jumlahTerfilter} Jurusan`}
          </Typography>
        </Box>
      </Box>

      <JurusanFormDialog
        open={formJurusanBuka}
        awal={suntinganJurusan as unknown as JurusanAwal}
        universitas={(katalogQuery.data?.universitas ?? []).map((u) => ({
          id: u.id,
          nama_universitas: u.nama_universitas,
        }))}
        onTutup={() => setFormJurusanBuka(false)}
        onSukses={() => {
          setPesan(suntinganJurusan ? 'Perubahan jurusan disimpan.' : 'Jurusan baru ditambahkan.');
          setSuntinganJurusan(null);
          void katalogQuery.refetch();
        }}
      />

      <KonfirmasiHapusDialog
        open={Boolean(hapusTarget)}
        judul={t('katalog.hapusKonfirmasiJudul')}
        pesan={hapusTarget ? t('katalog.hapusKonfirmasiPesan', { nama: hapusTarget.nama, universitas: hapusTarget.universitas[0]?.nama_universitas ?? '' }) : ''}
        memproses={Boolean(hapusTarget)}
        onTutup={() => setHapusTarget(null)}
        onKonfirmasi={() => void konfirmasiHapus()}
      />

      <Alert severity="error" role="alert" action={
        galat ? (
          <Button size="small" onClick={() => void katalogQuery.refetch()} sx={{ color: 'inherit', textTransform: 'none' }}>
            Coba lagi
          </Button>
        ) : undefined
      } sx={{ mt: '16px', bgcolor: PETA.dangerSoft, color: PETA.danger, display: galat ? 'block' : 'none' }}>
        {galat instanceof Error ? galat.message : t('katalog.galatGagalMuat')}
      </Alert>

      {pesan && (
        <Alert severity="success" sx={{ mt: '16px' }} onClose={() => setPesan(null)}>
          {pesan}
        </Alert>
      )}
    </Box>
  );
}

const thCellStyle: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: '12px',
  fontWeight: 600,
  color: PETA.faint,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  textAlign: 'left',
};

const tdCellStyle: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: '13.5px',
  color: PETA.text,
  borderBottom: `1px solid ${PETA.border}`,
};
