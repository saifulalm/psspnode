import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Drawer,
  IconButton,
  InputAdornment,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import ClearOutlinedIcon from '@mui/icons-material/ClearOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import NorthEastOutlinedIcon from '@mui/icons-material/NorthEastOutlined';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { useI18n } from '../../i18n/I18nProvider';
import { apiGet } from '../../api/client';
import { unduhCsv, unduhPdf } from '../../lib/unduh';
import { PETA, PETA_NUMERIC, PETA_RADIUS, PETA_SHADOW } from '../../theme/petaTenang';
import { buatPdfDaftar } from './daftarPdf';

export type DimensiDetail =
  | 'provinsi'
  | 'status_siswa'
  | 'status_beasiswa'
  | 'jenjang'
  | 'negara'
  | 'kelanjutan'
  // Dimensi baru R21 — drill-down per provinsi.
  | 'kabkota'
  | 'kampus'
  | 'jurusan'
  | 'gender'
  | 'program';

/** Sasaran drill-down: satu irisan grafik. */
export interface DetailTarget {
  dimensi: DimensiDetail;
  nilai: string;
}

/** Filter aktif halaman Analysis (dikirim ulang agar irisan tetap konsisten). */
export interface DetailFilter {
  provinsi: string;
  status_siswa: string;
  status_beasiswa: string;
  jenjang_pendidikan: string;
  negara: string;
  /** Filter dimensi baru R21 — ikut diteruskan ke endpoint detail. */
  kabkota?: string;
  kampus?: string;
  jurusan?: string;
  gender?: string;
  program?: string;
}

interface DetailBaris {
  beasiswaId: string;
  siswaId: string | null;
  nama: string;
  universitas: string | null;
  jurusan: string | null;
  jenjang: string | null;
  statusSiswa: string | null;
  statusBeasiswa: string | null;
  negara: string | null;
  provinsi: string | null;
  ipk: number | null;
  /** Jenjang asal pada dimensi "kelanjutan" (mis. "S1" untuk S1→S2). */
  jenjangAwal?: string | null;
  /** Tahun mulai beasiswa pada jenjang baris ini; null bila kolomnya kosong. */
  tahunMasuk?: number | null;
}

interface FacetNilai {
  nilai: string | null;
  total: number;
}

interface DetailHasil {
  dimensi: DimensiDetail;
  nilai: string;
  total: number;
  tersaring: number;
  baris: DetailBaris[];
  dibatasi: boolean;
  facet: {
    jenjang: FacetNilai[];
    statusSiswa: FacetNilai[];
    statusBeasiswa: FacetNilai[];
    /** Server lama/irisan kelanjutan bisa mengirim tanpa bagian ini. */
    tahun?: FacetNilai[];
  };
}

const angka = new Intl.NumberFormat('id-ID');
const HALAMAN = 200;
/** Batas server untuk satu permintaan; ekspor meminta sejumlah ini sekaligus. */
const EKSPOR_MAKS = 1000;

/** Tunda nilai input agar pencarian tidak memanggil API tiap ketukan. */
function useKataTertunda(nilai: string, jeda = 300): string {
  const [tertunda, setTertunda] = useState(nilai);
  useEffect(() => {
    const id = window.setTimeout(() => setTertunda(nilai), jeda);
    return () => window.clearTimeout(id);
  }, [nilai, jeda]);
  return tertunda;
}

function inisial(nama: string): string {
  const bagian = nama.trim().split(/\s+/).filter(Boolean);
  if (bagian.length === 0) return '?';
  return `${bagian[0][0] ?? ''}${bagian.length > 1 ? (bagian[bagian.length - 1][0] ?? '') : ''}`.toUpperCase();
}

/**
 * Panel kanan berisi daftar peserta di balik satu angka grafik.
 *
 * Angka `total` berasal dari endpoint yang memakai filter & row-scope sama
 * dengan agregasi, jadi selalu sama dengan label pada baris yang diklik.
 * Pencarian, chip facet, dan "muat lebih banyak" hanya mempersempit halaman —
 * angka irisan dan jumlah facet tetap utuh.
 */
export function AnalisisDetailPanel({
  target,
  filter,
  onClose,
  onTerapkanFilter,
}: {
  target: DetailTarget | null;
  filter: DetailFilter;
  onClose: () => void;
  onTerapkanFilter: (dimensi: DimensiDetail, nilai: string) => void;
}) {
  const { t } = useI18n();

  const [kata, setKata] = useState('');
  const kataTertunda = useKataTertunda(kata);
  /** Saat kolom dikosongkan (termasuk ganti irisan), saringan langsung lepas. */
  const cariAktif = kata === '' ? '' : kataTertunda;
  const [fJenjang, setFJenjang] = useState('');
  const [fStatusSiswa, setFStatusSiswa] = useState('');
  const [fStatusBeasiswa, setFStatusBeasiswa] = useState('');
  const [fTahun, setFTahun] = useState('');
  const [batas, setBatas] = useState(HALAMAN);
  const [ekspor, setEkspor] = useState<'csv' | 'pdf' | null>(null);
  const [eksporGalat, setEksporGalat] = useState(false);

  const dimensi = target?.dimensi ?? 'provinsi';
  const nilai = target?.nilai ?? '';

  /**
   * Ganti irisan harus mengosongkan saringan sebelum kueri baru jalan.
   * Reset lewat useEffect terlambat satu render: kueri irisan baru sempat
   * terkirim membawa kata kunci lama. Jadi reset dilakukan saat render.
   */
  const [irisan, setIrisan] = useState({ dimensi, nilai });
  if (irisan.dimensi !== dimensi || irisan.nilai !== nilai) {
    setIrisan({ dimensi, nilai });
    setKata('');
    setFJenjang('');
    setFStatusSiswa('');
    setFStatusBeasiswa('');
    setFTahun('');
    setBatas(HALAMAN);
    setEksporGalat(false);
  }

  useEffect(() => {
    setBatas(HALAMAN);
  }, [cariAktif, fJenjang, fStatusSiswa, fStatusBeasiswa, fTahun]);

  /**
   * Satu sumber parameter untuk kueri layar dan untuk ekspor: berkas yang
   * diunduh memakai pencarian + chip yang sama dengan daftar yang tampil.
   */
  const parameterDetail = (limit: number) =>
    new URLSearchParams({
      dimensi,
      nilai,
      limit: String(limit),
      ...(cariAktif.trim() ? { q: cariAktif.trim() } : {}),
      ...(fJenjang ? { f_jenjang: fJenjang } : {}),
      ...(fStatusSiswa ? { f_status_siswa: fStatusSiswa } : {}),
      ...(fStatusBeasiswa ? { f_status_beasiswa: fStatusBeasiswa } : {}),
      ...(fTahun ? { f_tahun: fTahun } : {}),
      ...(filter.provinsi ? { provinsi: filter.provinsi } : {}),
      ...(filter.status_siswa ? { status_siswa: filter.status_siswa } : {}),
      ...(filter.status_beasiswa ? { status_beasiswa: filter.status_beasiswa } : {}),
      ...(filter.jenjang_pendidikan ? { jenjang_pendidikan: filter.jenjang_pendidikan } : {}),
      ...(filter.negara ? { negara: filter.negara } : {}),
      ...(filter.kabkota ? { kabkota: filter.kabkota } : {}),
      ...(filter.kampus ? { kampus: filter.kampus } : {}),
      ...(filter.jurusan ? { jurusan: filter.jurusan } : {}),
      ...(filter.gender ? { gender: filter.gender } : {}),
      ...(filter.program ? { program: filter.program } : {}),
    });

  const detailQuery = useQuery({
    queryKey: [
      'analisis-detail',
      dimensi,
      nilai,
      filter,
      cariAktif,
      fJenjang,
      fStatusSiswa,
      fStatusBeasiswa,
      fTahun,
      batas,
    ],
    enabled: target !== null,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await apiGet<DetailHasil>(
        `/api/dashboard/analytics/detail?${parameterDetail(batas).toString()}`,
      );
      return response.data;
    },
  });

  const hasil = detailQuery.data;
  const baris = useMemo(() => hasil?.baris ?? [], [hasil]);
  const adaChip = Boolean(fJenjang || fStatusSiswa || fStatusBeasiswa || fTahun);
  const adaSaringan = cariAktif.trim() !== '' || adaChip;
  const hasilKosong = detailQuery.isSuccess && baris.length === 0;
  const mengekspor = ekspor !== null;

  const labelDimensi = target
    ? t(`analisis.dimensi.${target.dimensi}` as 'analisis.dimensi.provinsi')
    : '';

  /** Chip menyimpan sentinel "__kosong"; ekspor perlu label yang terbaca. */
  const labelFacet = (v: string) => (v === '__kosong' ? t('analisis.tidakDiisi') : v);

  const hapusSaringan = () => {
    setKata('');
    setFJenjang('');
    setFStatusSiswa('');
    setFStatusBeasiswa('');
    setFTahun('');
    setEksporGalat(false);
  };

  /** Keterangan saringan yang ikut tercetak di PDF, sama dengan chip di layar. */
  const saringanAktif = [
    ...(cariAktif.trim() ? [t('analisis.pdfSaringKata', { kata: cariAktif.trim() })] : []),
    ...(fJenjang ? [t('analisis.pdfSaringJenjang', { nilai: labelFacet(fJenjang) })] : []),
    ...(fTahun ? [t('analisis.pdfSaringTahun', { nilai: labelFacet(fTahun) })] : []),
    ...(fStatusSiswa
      ? [t('analisis.pdfSaringStatusSiswa', { nilai: labelFacet(fStatusSiswa) })]
      : []),
    ...(fStatusBeasiswa
      ? [t('analisis.pdfSaringStatusBeasiswa', { nilai: labelFacet(fStatusBeasiswa) })]
      : []),
  ];

  /**
   * Ekspor meminta ulang daftar dengan parameter yang sama pada batas server,
   * jadi berkas memuat seluruh hasil saringan — bukan hanya halaman yang sudah
   * dimuat lewat "muat lagi".
   */
  const ambilBarisEkspor = async (): Promise<DetailBaris[]> => {
    const response = await apiGet<DetailHasil>(
      `/api/dashboard/analytics/detail?${parameterDetail(EKSPOR_MAKS).toString()}`,
    );
    return response.data.baris;
  };

  const judulBerkas = (ext: string) =>
    `rincian-${dimensi}-${nilai.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${new Date()
      .toISOString()
      .slice(0, 10)}.${ext}`;

  const kolomEkspor = () => [
    t('analisis.csvNama'),
    t('analisis.csvUniversitas'),
    t('analisis.csvJurusan'),
    t('analisis.csvJenjang'),
    ...(dimensi === 'kelanjutan' ? [t('analisis.csvJenjangAwal')] : []),
    t('analisis.csvTahun'),
    t('analisis.csvStatusSiswa'),
    t('analisis.csvStatusBeasiswa'),
    t('analisis.csvProvinsi'),
    t('analisis.csvNegara'),
    t('analisis.csvIpk'),
  ];

  const barisEkspor = (rows: DetailBaris[]) =>
    rows.map((row) => [
      row.nama,
      row.universitas ?? '',
      row.jurusan ?? '',
      row.jenjang ?? '',
      ...(dimensi === 'kelanjutan' ? [row.jenjangAwal ?? ''] : []),
      row.tahunMasuk === null || row.tahunMasuk === undefined ? '' : String(row.tahunMasuk),
      row.statusSiswa ?? '',
      row.statusBeasiswa ?? '',
      row.provinsi ?? '',
      row.negara ?? '',
      row.ipk === null ? '' : row.ipk.toFixed(2),
    ]);

  const unduhCsvDaftar = async () => {
    if (!hasil || mengekspor) return;
    setEksporGalat(false);
    setEkspor('csv');
    try {
      const rows = await ambilBarisEkspor();
      unduhCsv(judulBerkas('csv'), kolomEkspor(), barisEkspor(rows));
    } catch {
      setEksporGalat(true);
    } finally {
      setEkspor(null);
    }
  };

  const unduhPdfDaftar = async () => {
    if (!hasil || mengekspor) return;
    setEksporGalat(false);
    setEkspor('pdf');
    try {
      const rows = await ambilBarisEkspor();
      unduhPdf(
        judulBerkas('pdf'),
        buatPdfDaftar({
          judul: t('analisis.pdfDaftarJudul'),
          subjudul: `${labelDimensi}: ${nilai}`,
          meta: [
            t('analisis.pdfDaftarMetaBaris', {
              tampil: angka.format(rows.length),
              total: angka.format(hasil.tersaring),
            }),
            t('analisis.laporanMetaWaktu', {
              waktu: new Intl.DateTimeFormat('id-ID', {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date()),
            }),
          ],
          judulRingkasan: t('analisis.pdfDaftarRingkasan'),
          ringkasan: [
            { label: t('analisis.detailTotalIrisan'), nilai: angka.format(hasil.total) },
            { label: t('analisis.detailCocokSaringan'), nilai: angka.format(hasil.tersaring) },
            { label: t('analisis.pdfDaftarBarisBerkas'), nilai: angka.format(rows.length) },
          ],
          judulDaftar: t('analisis.pdfDaftarBagian'),
          saringan:
            saringanAktif.length > 0
              ? [saringanAktif.join(' · ')]
              : [t('analisis.pdfTanpaSaring', { jumlah: angka.format(hasil.tersaring) })],
          kolom: [
            { judul: t('analisis.csvNama'), lebar: 1.7 },
            { judul: t('analisis.csvUniversitas'), lebar: 1.5 },
            { judul: t('analisis.csvJurusan'), lebar: 1.2 },
            { judul: t('analisis.csvJenjang'), lebar: 0.55 },
            { judul: t('analisis.csvTahun'), lebar: 0.6 },
            { judul: t('analisis.csvStatusBeasiswa'), lebar: 0.9 },
            { judul: t('analisis.csvProvinsi'), lebar: 0.95 },
            { judul: t('analisis.csvIpk'), lebar: 0.45 },
          ],
          baris: rows.map((row) => [
            row.nama,
            row.universitas ?? '—',
            row.jurusan ?? '—',
            row.jenjang ?? '—',
            row.tahunMasuk ? String(row.tahunMasuk) : '—',
            row.statusBeasiswa ?? '—',
            row.provinsi ?? '—',
            row.ipk === null ? '—' : row.ipk.toFixed(2),
          ]),
          judulCatatan: t('analisis.laporanBagianCatatan'),
          catatan: [
            t('analisis.pdfDaftarCatatan1'),
            t('analisis.pdfDaftarCatatan2'),
            t('analisis.pdfDaftarCatatan3'),
          ],
          kaki: t('analisis.pdfDaftarKaki', { dimensi: labelDimensi }),
        }),
      );
    } catch {
      setEksporGalat(true);
    } finally {
      setEkspor(null);
    }
  };

  const chipFacet = (
    daftar: FacetNilai[],
    aktif: string,
    setAktif: (v: string) => void,
  ) =>
    daftar.map((f) => {
      // Facet dari server memakai null untuk kolom kosong; chip mengirim
      // sentinel "__kosong" agar baris tanpa isi pun bisa disaring.
      const nilaiChip = f.nilai ?? '__kosong';
      const dipilih = aktif === nilaiChip;
      const label = f.nilai ?? t('analisis.tidakDiisi');
      return (
        <Chip
          key={nilaiChip}
          clickable
          label={`${label} · ${angka.format(f.total)}`}
          aria-pressed={dipilih}
          onClick={() => setAktif(dipilih ? '' : nilaiChip)}
          sx={{
            height: 38,
            flexShrink: 0,
            borderRadius: '999px',
            fontSize: 12.5,
            fontWeight: 600,
            color: dipilih ? '#FFFFFF' : PETA.text,
            bgcolor: dipilih ? PETA.accent : PETA.surface,
            border: `1px solid ${dipilih ? PETA.accent : PETA.border}`,
            '&:hover': { bgcolor: dipilih ? PETA.accent : PETA.accentSoft },
            '&.Mui-focusVisible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
          }}
        />
      );
    });

  const barisChip = (label: string, isi: ReactNode) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <Typography
        sx={{ fontSize: 11, fontWeight: 700, color: PETA.faint, minWidth: 52, flexShrink: 0 }}
      >
        {label}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          gap: 0.75,
          flexWrap: { xs: 'nowrap', sm: 'wrap' },
          overflowX: { xs: 'auto', sm: 'visible' },
          pb: { xs: 0.25, sm: 0 },
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {isi}
      </Box>
    </Box>
  );

  return (
    <Drawer
      anchor="right"
      open={target !== null}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 520, md: 580 },
            bgcolor: PETA.bg,
            borderLeft: `1px solid ${PETA.border}`,
            boxShadow: PETA_SHADOW.md,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          },
        },
      }}
    >
      <Box
        component="header"
        sx={{
          flexShrink: 0,
          px: 2.5,
          pt: 2,
          pb: 1.5,
          bgcolor: PETA.surface,
          borderBottom: `1px solid ${PETA.border}`,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              component="p"
              sx={{
                fontSize: 10.5,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                fontWeight: 700,
                color: PETA.accentDark,
              }}
            >
              {t('analisis.rincianDimensi', { dimensi: labelDimensi })}
            </Typography>
            <Typography
              component="h2"
              sx={{
                mt: 0.25,
                fontSize: 24,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: PETA.text,
                lineHeight: 1.15,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {hasil
                ? t('analisis.detailJumlahPenerima', { jumlah: angka.format(hasil.total) })
                : '—'}
            </Typography>
            <Typography
              sx={{
                mt: 0.25,
                fontSize: 13,
                fontWeight: 600,
                color: PETA.text,
                lineHeight: 1.35,
                overflowWrap: 'anywhere',
              }}
            >
              {target?.nilai || '—'}
            </Typography>
            {hasil && adaSaringan ? (
              <Typography sx={{ mt: 0.5, fontSize: 12.5, color: PETA.muted }}>
                {t('analisis.detailCocok', {
                  jumlah: angka.format(hasil.tersaring),
                  total: angka.format(hasil.total),
                })}
              </Typography>
            ) : null}
          </Box>
          <IconButton
            onClick={onClose}
            aria-label={t('umum.tutup')}
            sx={{ color: PETA.muted, minWidth: 44, minHeight: 44 }}
          >
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, mt: 1.25, flexWrap: 'wrap' }}>
          <Button
            onClick={() => target && onTerapkanFilter(target.dimensi, target.nilai)}
            startIcon={<FilterAltOutlinedIcon sx={{ fontSize: 18 }} />}
            sx={{
              textTransform: 'none',
              fontSize: 12.5,
              fontWeight: 600,
              color: PETA.accentDark,
              bgcolor: PETA.accentSoft,
              borderRadius: `${PETA_RADIUS.control}px`,
              minHeight: 44,
              px: 1.5,
              '&:hover': { bgcolor: PETA.accentLine },
            }}
          >
            {t('analisis.detailTerapkan')}
          </Button>
          <Button
            onClick={unduhCsvDaftar}
            disabled={baris.length === 0 || mengekspor}
            startIcon={
              ekspor === 'csv' ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <DownloadOutlinedIcon sx={{ fontSize: 18 }} />
              )
            }
            sx={{
              textTransform: 'none',
              fontSize: 12.5,
              fontWeight: 600,
              color: PETA.muted,
              borderRadius: `${PETA_RADIUS.control}px`,
              minHeight: 44,
              px: 1.25,
              '&:hover': { color: PETA.accentDark, bgcolor: PETA.accentSoft },
            }}
          >
            {t('analisis.detailUnduhCsv')}
          </Button>
          <Button
            onClick={unduhPdfDaftar}
            disabled={baris.length === 0 || mengekspor}
            startIcon={
              ekspor === 'pdf' ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <PictureAsPdfOutlinedIcon sx={{ fontSize: 18 }} />
              )
            }
            sx={{
              textTransform: 'none',
              fontSize: 12.5,
              fontWeight: 600,
              color: PETA.accentDark,
              border: `1px solid ${PETA.accentLine}`,
              borderRadius: `${PETA_RADIUS.control}px`,
              minHeight: 44,
              px: 1.25,
              '&:hover': { bgcolor: PETA.accentSoft, borderColor: PETA.accent },
            }}
          >
            {t('analisis.detailUnduhPdf')}
          </Button>
        </Box>
        {eksporGalat ? (
          <Typography role="alert" sx={{ mt: 0.75, fontSize: 12, color: PETA.danger }}>
            {t('analisis.detailEksporGalat')}
          </Typography>
        ) : null}

        <TextField
          value={kata}
          onChange={(e) => setKata(e.target.value)}
          placeholder={t('analisis.detailCariPlaceholder')}
          size="small"
          fullWidth
          slotProps={{
            htmlInput: {
              'aria-label': t('analisis.detailCariLabel'),
              inputMode: 'search',
              autoComplete: 'off',
            },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlinedIcon sx={{ fontSize: 19, color: PETA.muted }} />
                </InputAdornment>
              ),
              endAdornment: kata ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label={t('analisis.detailHapusCari')}
                    onClick={() => setKata('')}
                    sx={{ minWidth: 32, minHeight: 32, color: PETA.muted }}
                  >
                    <ClearOutlinedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
          sx={{
            mt: 1.25,
              '& .MuiOutlinedInput-root': {
              bgcolor: PETA.bg,
              borderRadius: `${PETA_RADIUS.control}px`,
              fontSize: 13.5,
              minHeight: 44,
              '& fieldset': { borderColor: PETA.border },
              '&:hover fieldset': { borderColor: PETA.borderStrong },
              '&.Mui-focused fieldset': { borderColor: PETA.accent, borderWidth: 1.5 },
            },
          }}
        />

        {hasil ? (
          <Box sx={{ mt: 1.25, display: 'grid', gap: 1 }}>
            {dimensi !== 'jenjang' && hasil.facet.jenjang.length > 0
              ? barisChip(
                  t('analisis.detailFacetJenjang'),
                  chipFacet(hasil.facet.jenjang, fJenjang, setFJenjang),
                )
              : null}
            {dimensi !== 'status_siswa' && hasil.facet.statusSiswa.length > 0
              ? barisChip(
                  t('analisis.detailFacetStatusSiswa'),
                  chipFacet(hasil.facet.statusSiswa, fStatusSiswa, setFStatusSiswa),
                )
              : null}
            {dimensi !== 'status_beasiswa' && hasil.facet.statusBeasiswa.length > 0
              ? barisChip(
                  t('analisis.detailFacetStatusBeasiswa'),
                  chipFacet(hasil.facet.statusBeasiswa, fStatusBeasiswa, setFStatusBeasiswa),
                )
              : null}
            {(hasil.facet.tahun ?? []).length > 0
              ? barisChip(
                  t('analisis.detailFacetTahun'),
                  chipFacet(
                    // Tahun terbaru dulu; baris tanpa tahun ditaruh paling akhir
                    // karena angkanya bukan tahun masuk.
                    [...(hasil.facet.tahun ?? [])].sort(
                      (a, b) =>
                        (b.nilai === null ? -1 : Number(b.nilai)) -
                        (a.nilai === null ? -1 : Number(a.nilai)),
                    ),
                    fTahun,
                    setFTahun,
                  ),
                )
              : null}
          </Box>
        ) : null}
      </Box>

      <Box
        component="div"
        sx={{
          flexShrink: 0,
          px: 2.5,
          py: 1,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          borderBottom: `1px solid ${PETA.border}`,
          bgcolor: PETA.bg,
        }}
      >
        <Typography sx={{ fontSize: 12, color: PETA.muted, flex: 1, ...PETA_NUMERIC }}>
          {hasil &&
          baris.length > 0 &&
          baris.length < (adaSaringan ? hasil.tersaring : hasil.total)
            ? t('analisis.detailMenampilkan', {
                tampil: angka.format(baris.length),
                total: angka.format(adaSaringan ? hasil.tersaring : hasil.total),
              })
            : null}
        </Typography>
        {adaSaringan ? (
          <Button
            onClick={hapusSaringan}
            sx={{
              textTransform: 'none',
              fontSize: 12,
              fontWeight: 600,
              color: PETA.accentDark,
              minHeight: 36,
              px: 1,
              '&:hover': { bgcolor: PETA.accentSoft },
            }}
          >
            {t('analisis.detailHapusSaringan')}
          </Button>
        ) : null}
      </Box>

      <Box
        component="div"
        sx={{ flex: 1, overflowY: 'auto', px: 2.5, py: 1.5, overscrollBehavior: 'contain' }}
      >
        {detailQuery.isLoading ? (
          <Box sx={{ display: 'grid', gap: 1.25 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton
                key={i}
                variant="rounded"
                height={86}
                sx={{ borderRadius: `${PETA_RADIUS.card}px` }}
              />
            ))}
          </Box>
        ) : detailQuery.isError ? (
          <Box
            sx={{
              p: 2.5,
              borderRadius: `${PETA_RADIUS.card}px`,
              border: `1px solid ${PETA.border}`,
              bgcolor: PETA.surface,
            }}
          >
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: PETA.text }}>
              {t('analisis.detailGalat')}
            </Typography>
            <Typography sx={{ mt: 0.5, fontSize: 12.5, color: PETA.muted }}>
              {detailQuery.error instanceof Error ? detailQuery.error.message : ''}
            </Typography>
            <Button
              onClick={() => void detailQuery.refetch()}
              sx={{ mt: 1, textTransform: 'none', minHeight: 40, color: PETA.accentDark }}
            >
              {t('umum.cobaLagi')}
            </Button>
          </Box>
        ) : hasilKosong ? (
          <Box
            sx={{
              p: 3,
              textAlign: 'center',
              borderRadius: `${PETA_RADIUS.card}px`,
              border: `1px dashed ${PETA.borderStrong}`,
              bgcolor: PETA.surface,
            }}
          >
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: PETA.text }}>
              {t('analisis.detailKosongSaringan')}
            </Typography>
            <Typography sx={{ mt: 0.5, fontSize: 12.5, color: PETA.muted }}>
              {t('analisis.detailKosongSaringanCatatan')}
            </Typography>
            {adaSaringan ? (
              <Button
                onClick={hapusSaringan}
                sx={{
                  mt: 1.5,
                  textTransform: 'none',
                  fontWeight: 600,
                  minHeight: 44,
                  color: PETA.accentDark,
                  bgcolor: PETA.accentSoft,
                  px: 2,
                  borderRadius: `${PETA_RADIUS.control}px`,
                }}
              >
                {t('analisis.detailHapusSaringan')}
              </Button>
            ) : null}
          </Box>
        ) : (
          <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
            {baris.map((row) => (
              <Box
                component="li"
                key={row.beasiswaId}
                sx={{
                  borderRadius: `${PETA_RADIUS.card}px`,
                  border: `1px solid ${PETA.border}`,
                  bgcolor: PETA.surface,
                  transition: 'border-color 160ms ease, background-color 160ms ease',
                  '&:hover': { borderColor: PETA.borderStrong, bgcolor: '#FCFAF5' },
                  '&:focus-within': { borderColor: PETA.accent },
                }}
              >
                {/* Rute /beasiswa/:id menerima id SISWA; beasiswaId hanya kunci baris. */}
                <Box
                  {...(row.siswaId
                    ? { component: Link, to: `/beasiswa/${row.siswaId}` }
                    : {})}
                  sx={{
                    display: 'flex',
                    gap: 1.25,
                    alignItems: 'flex-start',
                    p: 1.5,
                    textDecoration: 'none',
                    color: 'inherit',
                    borderRadius: `${PETA_RADIUS.card}px`,
                    '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
                  }}
                >
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 34,
                      height: 34,
                      flexShrink: 0,
                      borderRadius: '10px',
                      bgcolor: PETA.accentSoft,
                      color: PETA.accentDark,
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {inisial(row.nama)}
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      sx={{
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: PETA.text,
                        overflowWrap: 'anywhere',
                        lineHeight: 1.35,
                      }}
                    >
                      {row.nama}
                    </Typography>
                    <Typography
                      sx={{
                        mt: 0.25,
                        fontSize: 12,
                        color: PETA.muted,
                        overflowWrap: 'anywhere',
                        lineHeight: 1.45,
                      }}
                    >
                      {[row.universitas, row.jurusan].filter(Boolean).join(' · ') ||
                        t('analisis.detailTanpaKampus')}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.75 }}>
                      {row.jenjangAwal ? (
                        <Chip
                          size="small"
                          label={t('analisis.detailJenjangAwal', { jenjang: row.jenjangAwal })}
                          sx={{ height: 22, fontSize: 11, bgcolor: PETA.accentSoft, color: PETA.accent }}
                        />
                      ) : null}
                      {dimensi !== 'jenjang' && row.jenjang ? (
                        <Chip
                          size="small"
                          label={row.jenjang}
                          sx={{ height: 22, fontSize: 11, bgcolor: PETA.surfaceMuted }}
                        />
                      ) : null}
                      {dimensi !== 'status_siswa' && row.statusSiswa ? (
                        <Chip
                          size="small"
                          label={row.statusSiswa}
                          sx={{ height: 22, fontSize: 11, bgcolor: PETA.surfaceMuted }}
                        />
                      ) : null}
                      {dimensi !== 'status_beasiswa' && row.statusBeasiswa ? (
                        <Chip
                          size="small"
                          label={row.statusBeasiswa}
                          sx={{ height: 22, fontSize: 11, bgcolor: PETA.surfaceMuted }}
                        />
                      ) : null}
                      {row.ipk === null ? null : (
                        <Chip
                          size="small"
                          label={`IPK ${row.ipk.toFixed(2)}`}
                          sx={{
                            height: 22,
                            fontSize: 11,
                            ...PETA_NUMERIC,
                            bgcolor: PETA.accentSoft,
                            color: PETA.accentDark,
                          }}
                        />
                      )}
                    </Box>
                  </Box>
                  <Box
                    component="span"
                    aria-hidden="true"
                    sx={{
                      width: 28,
                      height: 28,
                      flexShrink: 0,
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: '8px',
                      color: PETA.faint,
                      mt: 0.25,
                    }}
                  >
                    <NorthEastOutlinedIcon sx={{ fontSize: 16 }} />
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
        )}

        {hasil?.dibatasi && baris.length > 0 ? (
          <Button
            fullWidth
            onClick={() => setBatas((n) => n + HALAMAN)}
            sx={{
              mt: 1.5,
              minHeight: 44,
              textTransform: 'none',
              fontWeight: 600,
              fontSize: 13,
              color: PETA.accentDark,
              bgcolor: PETA.surface,
              border: `1px solid ${PETA.border}`,
              borderRadius: `${PETA_RADIUS.control}px`,
              '&:hover': { bgcolor: PETA.accentSoft, borderColor: PETA.accentLine },
            }}
          >
            {t('analisis.detailMuatLagi', {
              jumlah: angka.format(Math.min(HALAMAN, hasil.tersaring - baris.length)),
            })}
          </Button>
        ) : null}
        <Box sx={{ height: 12 }} />
      </Box>
    </Drawer>
  );
}
