import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import { apiGet } from '../../api/client';
import { useI18n } from '../../i18n/I18nProvider';
import { unduhCsv, unduhPdf } from '../../lib/unduh';
import { PETA, PETA_DISPLAY_FONT, PETA_NUMERIC, PETA_RADIUS, PETA_SHADOW } from '../../theme/petaTenang';
import {
  FILTER_AWAL,
  kunciFilterLembar,
  type DimensiLembar,
  type FilterLembar,
  type LembarProvinsi,
  type ModeLembar,
  type Sebaran,
} from './lembarProvinsi';
import { susunWawasanProvinsi } from './wawasanProvinsi';
import { buatPdfProvinsi } from './laporanProvinsi';
import {
  AnalisisDetailPanel,
  type DetailTarget,
} from './AnalisisDetailPanel';
import {
  BarisKelengkapan,
  BarisSebaran,
  KartuKpi,
  Panel,
} from './komponenProvinsi';

/**
 * Halaman "lembar analisis provinsi" (R21).
 *
 * Alurnya: pilih provinsi pada strip di atas → seluruh panel di bawah berubah
 * menjadi isi province itu. Semua angka berasal dari SATU request
 * (`/api/dashboard/analytics/provinsi`) sehingga tidak ada permintaan yang
 * saling balok dan angka antar-panel selalu konsisten.
 *
 * Batas akses ditegakkan di server (row-scope). UI hanya menampilkan apa
 * yang server kirimkan; provinsi di luar wilayah akun datang sebagai
 * `dalamScope: false` dengan angka nol (fail-closed, bukan error).
 */

const fmt = new Intl.NumberFormat('id-ID');

export function LembarProvinsiPage() {
  const { t } = useI18n();
  const [provinsi, setProvinsi] = useState<string>('');
  const [mode, setMode] = useState<ModeLembar>('provinsi');
  const [filterLain, setFilterLain] = useState<FilterLembar>(FILTER_AWAL);
  const [detail, setDetail] = useState<DetailTarget | null>(null);

  /** Filter gabungan: provinsi terpilih + filter dimensi lain. */
  const filter = useMemo<FilterLembar>(
    () => ({ ...filterLain, provinsi, mode }),
    [filterLain, provinsi, mode],
  );

  const query = useQuery({
    queryKey: ['lembar-provinsi', filter],
    queryFn: async () => {
      const kunci = kunciFilterLembar(filter);
      const response = await apiGet<LembarProvinsi>(
        `/api/dashboard/analytics/provinsi${kunci ? `?${kunci}` : ''}`,
      );
      return response.data;
    },
  });

  const lembar = query.data;
  const daftarProvinsi = lembar?.daftarProvinsi ?? [];
  const insights = useMemo(() => (lembar ? susunWawasanProvinsi(lembar) : []), [lembar]);

  /**
   * Filter yang diteruskan ke panel rincian.
   *
   * Bedanya dengan `filter`: provinsi di sini memakai nama KANONIK hasil
   * resolusi server (`lembar.provinsi`), bukan nilai mentah yang diketik
   * pengguna. Tanpa itu, drill-down tak ikut ter-scope ke provinsi yang
   * sedang ditampilkan — klik "Kabupaten Yapen" bisa memunculkan baris dari
   * provinsi lain.
   */
  const filterRincian = useMemo<FilterLembar>(
    () => ({ ...filterLain, provinsi: lembar?.provinsi ?? provinsi, mode }),
    [filterLain, lembar?.provinsi, provinsi, mode],
  );

  /**
   * Ganti provinsi terpilih.
   *
   * Filter dimensi (kab/kota, kampus, jurusan, …) DIBERSIHKAN saat pindah
   * provinsi. Tanpa itu, filter "Kota Jayapura" masih menempel saat pengguna
   * memilih "Papua Pegunungan" — hasilnya nol semua dan terlihat seperti
   * data hilang, padahal itu sisa filter milik provinsi sebelumnya.
   */
  const gantiProvinsi = (nama: string) => {
    setProvinsi(nama);
    setMode('provinsi');
    setFilterLain(FILTER_AWAL);
    setDetail(null);
  };

  /**
   * Beralih ke ringkasan lintas provinsi (mode `semua`, D7).
   *
   * Filter dimensi TIDAK ikut dibuang saat berpindah mode — bedanya dengan
   * ganti provinsi, di sini pengguna sengaja menyaring seluruh wilayah
   * (mis. hanya status "Aktif") lalu ingin melihat perbandingannya.
   */
  const keModeSemua = () => {
    setMode('semua');
    setProvinsi('');
    setDetail(null);
  };

  /** Buka panel rincian untuk satu nilai pada satu dimensi. */
  const bukaDetail = (dimensi: DimensiLembar, nilai: string) => {
    setDetail({ dimensi: dimensi as DetailTarget['dimensi'], nilai });
  };

  /** Jadikan nilai yang diklik menjadi filter halaman. */
  const terapkanFilter = (dimensi: DetailTarget['dimensi'], nilai: string) => {
    setFilterLain((kini) => ({ ...kini, [dimensi]: nilai }));
    setDetail(null);
  };

  /** Unduh PDF laporan provinsi terpilih. */
  const unduhLaporan = () => {
    if (!lembar) return;
    const byte = buatPdfProvinsi(lembar, t);
    const nama = `laporan-provinsi-${lembar.provinsi.replace(/\s+/g, '-').toLowerCase()}.pdf`;
    unduhPdf(nama, byte);
  };

  /** Unduh CSV sebaran satu provinsi (baris per label). */
  const unduhCsvProvinsi = () => {
    if (!lembar) return;
    const kepala = ['dimensi', 'label', 'total', 'porsi_persen'];
    const baris = [
      ...sebaranKeCsv('kabkota', lembar.perKabkota),
      ...sebaranKeCsv('kampus', lembar.perKampus),
      ...sebaranKeCsv('jurusan', lembar.perJurusan),
      ...sebaranKeCsv('gender', lembar.perGender),
      ...sebaranKeCsv('status_siswa', lembar.perStatusSiswa),
      ...sebaranKeCsv('status_beasiswa', lembar.perStatusBeasiswa),
      ...sebaranKeCsv('negara', lembar.perNegara),
      ...sebaranKeCsv('jenjang', lembar.perJenjang.map((item) => ({
        label: item.jenjang,
        total: item.total,
        porsi: item.porsi,
      }))),
      ...sebaranKeCsv('program', lembar.perProgram),
    ];
    unduhCsv(`sebaran-provinsi-${lembar.provinsi.replace(/\s+/g, '-').toLowerCase()}.csv`, kepala, baris);
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, background: PETA.bg, minHeight: '100%' }}>
      {/* ——— Kepala halaman ——— */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
          mb: 2.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            sx={{
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: PETA.accent,
            }}
          >
            {t('analisis.provinsi.eyebrow')}
          </Typography>
          <Typography
            component="h1"
            sx={{
              fontFamily: PETA_DISPLAY_FONT,
              fontSize: { xs: 24, md: 30 },
              fontWeight: 700,
              letterSpacing: '-0.02em',
              color: PETA.text,
              mt: '4px',
            }}
          >
            {t('analisis.provinsi.judul')}
          </Typography>
          <Typography sx={{ fontSize: 13, color: PETA.muted, mt: '6px', maxWidth: '68ch' }}>
            {t('analisis.provinsi.catatan')}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap', gap: '8px' }}>
          <Button
            size="small"
            onClick={unduhLaporan}
            disabled={!lembar}
            startIcon={<PictureAsPdfOutlinedIcon sx={{ fontSize: 18 }} />}
            sx={{
              textTransform: 'none',
              fontSize: 12,
              fontWeight: 600,
              color: PETA.text,
              border: `1px solid ${PETA.border}`,
              borderRadius: `${PETA_RADIUS.control}px`,
              minHeight: 40,
              '&:hover': { bgcolor: PETA.hover },
            }}
          >
            {t('analisis.provinsi.laporanUnduhPdf')}
          </Button>
          <Button
            size="small"
            onClick={unduhCsvProvinsi}
            disabled={!lembar}
            startIcon={<FileDownloadOutlinedIcon sx={{ fontSize: 18 }} />}
            sx={{
              textTransform: 'none',
              fontSize: 12,
              fontWeight: 600,
              color: PETA.text,
              border: `1px solid ${PETA.border}`,
              borderRadius: `${PETA_RADIUS.control}px`,
              minHeight: 40,
              '&:hover': { bgcolor: PETA.hover },
            }}
          >
            {t('analisis.provinsi.laporanUnduhCsv')}
          </Button>
        </Stack>
      </Box>

      {/* ——— Strip provinsi ——— */}
      <Box
        sx={{
          background: PETA.surface,
          border: `1px solid ${PETA.border}`,
          borderRadius: `${PETA_RADIUS.card}px`,
          boxShadow: PETA_SHADOW.sm,
          p: { xs: 1.5, md: 2 },
          mb: 2.5,
        }}
      >
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: PETA.text }}>
          {t('analisis.provinsi.stripJudul')}
        </Typography>
        <Typography sx={{ fontSize: 12.5, color: PETA.muted, mt: '2px', mb: '12px' }}>
          {t('analisis.provinsi.stripCatatan')}
        </Typography>

        {query.isLoading ? (
          <Stack direction="row" spacing={1}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} variant="rounded" width={140} height={32} />
            ))}
          </Stack>
        ) : (
          <Box
            sx={{
              display: 'flex',
              gap: '8px',
              overflowX: 'auto',
              pb: '4px',
              scrollbarWidth: 'thin',
            }}
          >
            {daftarProvinsi.map((item) => {
              const aktif = mode === 'provinsi' && (lembar?.provinsi ?? '') === item.provinsi;
              return (
                <Chip
                  key={item.provinsi}
                  clickable
                  label={`${item.provinsi} · ${fmt.format(item.total)}`}
                  onClick={() => gantiProvinsi(item.provinsi)}
                  sx={{
                    height: 34,
                    flexShrink: 0,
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
            {/* Tab "Semua provinsi" (D7) — tetap di depan daftar chips. */}
            <Chip
              clickable
              label={t('analisis.provinsi.semua')}
              onClick={keModeSemua}
              sx={{
                height: 34,
                flexShrink: 0,
                fontSize: 12,
                fontWeight: mode === 'semua' ? 700 : 500,
                bgcolor: mode === 'semua' ? PETA.accent : PETA.surfaceMuted,
                color: mode === 'semua' ? '#FFFFFF' : PETA.text,
                border: `1px solid ${mode === 'semua' ? PETA.accent : PETA.border}`,
                borderRadius: '999px',
                '&:hover': { bgcolor: mode === 'semua' ? PETA.accentDark : PETA.hover },
              }}
            />
            {daftarProvinsi.length === 0 ? (
              <Typography sx={{ fontSize: 12.5, color: PETA.muted }}>
                {t('analisis.provinsi.semuaCatatan')}
              </Typography>
            ) : null}
          </Box>
        )}
      </Box>

      {/* ——— Province di luar scope ——— */}
      {lembar && !lembar.dalamScope ? (
        <Box
          role="status"
          sx={{
            background: PETA.warningSoft,
            border: `1px solid ${PETA.warning}`,
            borderRadius: `${PETA_RADIUS.card}px`,
            p: '16px',
            mb: 2.5,
          }}
        >
          <Typography sx={{ fontSize: 13, color: PETA.text }}>
            {t('analisis.provinsi.dalamScope')}
          </Typography>
        </Box>
      ) : null}

      {query.isLoading ? (
        <Skeleton variant="rounded" height={220} sx={{ borderRadius: 3, mb: 2.5 }} />
      ) : null}

      {query.isError ? (
        <Box
          role="alert"
          sx={{
            background: PETA.dangerSoft,
            border: `1px solid ${PETA.danger}`,
            borderRadius: `${PETA_RADIUS.card}px`,
            p: '16px',
          }}
        >
          <Typography sx={{ fontSize: 13, color: PETA.text }}>{t('analisis.galatServer')}</Typography>
          <Button
            size="small"
            onClick={() => query.refetch()}
            startIcon={<RefreshOutlinedIcon sx={{ fontSize: 18 }} />}
            sx={{ mt: '12px', textTransform: 'none', fontSize: 12, fontWeight: 600 }}
          >
            {t('umum.cobaLagi')}
          </Button>
        </Box>
      ) : null}

      {lembar ? (
        <>
          {/* ——— Hero: judul + KPI ——— */}
          <Box
            sx={{
              background: PETA.surface,
              border: `1px solid ${PETA.border}`,
              borderRadius: `${PETA_RADIUS.card}px`,
              boxShadow: PETA_SHADOW.sm,
              p: { xs: 2, md: 2.5 },
              mb: 2.5,
            }}
          >
            {mode === 'semua' ? (
              <Typography
                component="h2"
                sx={{
                  fontFamily: PETA_DISPLAY_FONT,
                  fontSize: { xs: 22, md: 28 },
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: PETA.text,
                }}
              >
                {t('analisis.provinsi.semua')}
              </Typography>
            ) : (
              <Typography
                component="h2"
                sx={{
                  fontFamily: PETA_DISPLAY_FONT,
                  fontSize: { xs: 22, md: 28 },
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: PETA.text,
                }}
              >
                {lembar.provinsi}
              </Typography>
            )}
            <Typography sx={{ fontSize: 12.5, color: PETA.muted, mt: '4px', mb: '16px' }}>
              {mode === 'semua'
                ? t('analisis.provinsi.semuaCatatan')
                : t('analisis.provinsi.kpi')}
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'repeat(2, minmax(0, 1fr))',
                  sm: 'repeat(3, minmax(0, 1fr))',
                  lg: 'repeat(4, minmax(0, 1fr))',
                  xl: 'repeat(8, minmax(0, 1fr))',
                },
                gap: '12px',
              }}
            >
              <KartuKpi label={t('analisis.provinsi.kpiPeserta')} nilai={fmt.format(lembar.kpi.peserta)} />
              <KartuKpi label={t('analisis.provinsi.kpiBaris')} nilai={fmt.format(lembar.kpi.barisBeasiswa)} />
              <KartuKpi label={t('analisis.provinsi.kpiKampus')} nilai={fmt.format(lembar.kpi.kampus)} />
              <KartuKpi label={t('analisis.provinsi.kpiJurusan')} nilai={fmt.format(lembar.kpi.jurusan)} />
              <KartuKpi
                label={t('analisis.provinsi.kpiIpk')}
                nilai={lembar.kpi.ipk === null ? '-' : lembar.kpi.ipk.toFixed(2)}
              />
              <KartuKpi label={t('analisis.provinsi.kpiBiaya')} nilai={fmt.format(lembar.kpi.biaya)} />
              <KartuKpi label={t('analisis.provinsi.kpiRealisasi')} nilai={fmt.format(lembar.kpi.realisasi)} />
              <KartuKpi label={t('analisis.provinsi.kpiTunggakan')} nilai={fmt.format(lembar.kpi.tunggakan)} />
            </Box>
          </Box>

          {/* ——— Panel perbandingan lintas provinsi (mode `semua`, D7) ——— */}
          {mode === 'semua' ? (
            <Box sx={{ mb: '20px' }}>
              <Panel
                judul={t('analisis.provinsi.perbandinganJudul')}
                catatan={t('analisis.provinsi.perbandinganCatatan')}
                testId="panel-perbandingan"
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {lembar.perProvinsi.map((item) => (
                    <BarisSebaran
                      key={item.provinsi}
                      label={item.provinsi}
                      total={item.barisBeasiswa}
                      porsi={item.porsi}
                      onClick={() => gantiProvinsi(item.provinsi)}
                    />
                  ))}
                  {lembar.perProvinsi.length === 0 ? (
                    <Typography sx={{ fontSize: 12.5, color: PETA.muted }}>
                      {t('analisis.kosongRincian')}
                    </Typography>
                  ) : null}
                </Box>
              </Panel>
            </Box>
          ) : null}

          {/* ——— Grid 2 kolom ——— */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.5fr) minmax(320px, 1fr)' },
              gap: '20px',
              alignItems: 'start',
            }}
          >
            {/* ——— Kolom kiri ——— */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
              <Panel
                judul={t('analisis.provinsi.perKabkota')}
                catatan={t('analisis.provinsi.perKabkotaCatatan')}
                testId="panel-kabkota"
              >
                <SebaranBaris
                  sebaran={lembar.perKabkota}
                  onKlik={(nilai) => bukaDetail('kabkota', nilai)}
                  kosong={t('analisis.kosongRincian')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perKampus')}
                catatan={t('analisis.provinsi.perKampusCatatan')}
                testId="panel-kampus"
              >
                <SebaranBaris
                  sebaran={lembar.perKampus}
                  onKlik={(nilai) => bukaDetail('kampus', nilai)}
                  kosong={t('analisis.kosongRincian')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perJurusan')}
                catatan={t('analisis.provinsi.perJurusanCatatan')}
                testId="panel-jurusan"
              >
                <SebaranBaris
                  sebaran={lembar.perJurusan}
                  onKlik={(nilai) => bukaDetail('jurusan', nilai)}
                  kosong={t('analisis.kosongRincian')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perGender')}
                catatan={t('analisis.provinsi.perGenderCatatan')}
                testId="panel-gender"
              >
                <SebaranBaris
                  sebaran={lembar.perGender}
                  onKlik={(nilai) => bukaDetail('gender', nilai)}
                  kosong={t('analisis.kosongRincian')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perStatus')}
                catatan={t('analisis.provinsi.perStatusCatatan')}
                testId="panel-status"
              >
                <Typography sx={{ fontSize: 12.5, color: PETA.faint, mt: '4px' }}>
                  {t('analisis.dimensi.status_siswa')}
                </Typography>
                <SebaranBaris
                  sebaran={lembar.perStatusSiswa}
                  onKlik={(nilai) => bukaDetail('status_siswa', nilai)}
                  kosong={t('analisis.kosongStatus')}
                />
                <Typography sx={{ fontSize: 12.5, color: PETA.faint, mt: '8px' }}>
                  {t('analisis.dimensi.status_beasiswa')}
                </Typography>
                <SebaranBaris
                  sebaran={lembar.perStatusBeasiswa}
                  onKlik={(nilai) => bukaDetail('status_beasiswa', nilai)}
                  kosong={t('analisis.kosongStatus')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perNegara')}
                catatan={t('analisis.provinsi.perNegaraCatatan')}
                testId="panel-negara"
              >
                <SebaranBaris
                  sebaran={lembar.perNegara}
                  onKlik={(nilai) => bukaDetail('negara', nilai)}
                  kosong={t('analisis.kosongRincian')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perJenjang')}
                catatan={t('analisis.provinsi.perJenjangCatatan')}
                testId="panel-jenjang"
              >
                <SebaranBaris
                  sebaran={lembar.perJenjang.map((item) => ({
                    label: item.jenjang,
                    total: item.total,
                    porsi: item.porsi,
                  }))}
                  onKlik={(nilai) => bukaDetail('jenjang', nilai)}
                  kosong={t('analisis.kosongJenjang')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.perProgram')}
                catatan={t('analisis.provinsi.perProgramCatatan')}
                testId="panel-program"
              >
                <SebaranBaris
                  sebaran={lembar.perProgram}
                  onKlik={(nilai) => bukaDetail('program', nilai)}
                  kosong={t('analisis.kosongRincian')}
                />
              </Panel>
            </Box>

            {/* ——— Kolom kanan ——— */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
              <Panel
                judul={t('analisis.provinsi.tren')}
                catatan={t('analisis.provinsi.trenCatatan')}
                testId="panel-tren"
              >
                <TrenMini
                  tren={lembar.trenBulanan}
                  kosong={t('analisis.kosongTren')}
                />
              </Panel>

              <Panel
                judul={t('analisis.provinsi.kelanjutan')}
                catatan={t('analisis.provinsi.kelanjutanCatatan')}
                testId="panel-kelanjutan"
              >
                <Typography sx={{ fontSize: 13, color: PETA.text, ...PETA_NUMERIC }}>
                  {fmt.format(lembar.kelanjutan.totalLanjut)} dari{' '}
                  {fmt.format(lembar.kelanjutan.totalMahasiswa)} peserta melanjutkan ke jenjang
                  lebih tinggi ({lembar.kelanjutan.persenLanjut}%)
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', mt: '8px' }}>
                  {lembar.kelanjutan.transisi.map((item) => (
                    <Typography key={`${item.dari}-${item.ke}`} sx={{ fontSize: 12.5, color: PETA.muted, ...PETA_NUMERIC }}>
                      {item.dari} → {item.ke}: {fmt.format(item.total)}
                    </Typography>
                  ))}
                </Box>
              </Panel>

              <Panel
                judul={t('analisis.provinsi.kelengkapan')}
                catatan={t('analisis.provinsi.kelengkapanCatatan')}
                testId="panel-kelengkapan"
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <BarisKelengkapan
                    label={t('analisis.provinsi.kelengkapanLabel.kabkota')}
                    persen={lembar.kelengkapan.kabkota.persen}
                    terisi={lembar.kelengkapan.kabkota.terisi}
                    total={lembar.kelengkapan.kabkota.total}
                  />
                  <BarisKelengkapan
                    label={t('analisis.provinsi.kelengkapanLabel.gender')}
                    persen={lembar.kelengkapan.gender.persen}
                    terisi={lembar.kelengkapan.gender.terisi}
                    total={lembar.kelengkapan.gender.total}
                  />
                  <BarisKelengkapan
                    label={t('analisis.provinsi.kelengkapanLabel.ipk')}
                    persen={lembar.kelengkapan.ipk.persen}
                    terisi={lembar.kelengkapan.ipk.terisi}
                    total={lembar.kelengkapan.ipk.total}
                  />
                  <BarisKelengkapan
                    label={t('analisis.provinsi.kelengkapanLabel.tahunMulai')}
                    persen={lembar.kelengkapan.tahunMulai.persen}
                    terisi={lembar.kelengkapan.tahunMulai.terisi}
                    total={lembar.kelengkapan.tahunMulai.total}
                  />
                  <BarisKelengkapan
                    label={t('analisis.provinsi.kelengkapanLabel.kelulusanTepatWaktu')}
                    persen={lembar.kelengkapan.kelulusanTepatWaktu.persen}
                    terisi={lembar.kelengkapan.kelulusanTepatWaktu.terisi}
                    total={lembar.kelengkapan.kelulusanTepatWaktu.total}
                  />
                </Box>
              </Panel>

              <Panel
                judul={t('analisis.provinsi.wawasanJudul')}
                catatan={t('analisis.provinsi.wawasanCatatan')}
                testId="panel-wawasan"
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {insights.map((item) => (
                    <Box
                      key={item.id}
                      sx={{
                        borderLeft: `3px solid ${
                          item.tingkat === 'risiko'
                            ? PETA.danger
                            : item.tingkat === 'perhatian'
                              ? PETA.warning
                              : PETA.success
                        }`,
                        pl: '12px',
                      }}
                    >
                      <Typography sx={{ fontSize: 13, fontWeight: 600, color: PETA.text }}>
                        {t(item.judul.kunci, item.judul.vars)}
                      </Typography>
                      <Typography sx={{ fontSize: 12.5, color: PETA.muted, mt: '2px' }}>
                        {t(item.uraian.kunci, item.uraian.vars)}
                      </Typography>
                      <Typography sx={{ fontSize: 12, color: PETA.accentDark, mt: '4px' }}>
                        {t('analisis.insight.saranLabel')}: {t(item.rekomendasi.kunci, item.rekomendasi.vars)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Panel>
            </Box>
          </Box>
        </>
      ) : null}

      <AnalisisDetailPanel
        target={detail}
        filter={filterRincian}
        onClose={() => setDetail(null)}
        onTerapkanFilter={terapkanFilter}
      />
    </Box>
  );
}

/** Daftar baris sebaran — atau pesan kosong. */
function SebaranBaris({
  sebaran,
  onKlik,
  kosong,
}: {
  sebaran: Sebaran[];
  onKlik: (nilai: string) => void;
  kosong: string;
}) {
  if (sebaran.length === 0) {
    return (
      <Typography sx={{ fontSize: 12.5, color: PETA.muted }}>{kosong}</Typography>
    );
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      {sebaran.map((item) => (
        <BarisSebaran
          key={item.label}
          label={item.label}
          total={item.total}
          porsi={item.porsi}
          onClick={() => onKlik(item.label)}
        />
      ))}
    </Box>
  );
}

/** Mini grafik tren — batang sederhana, tanpa dependensi chart. */
function TrenMini({
  tren,
  kosong,
}: {
  tren: { bulan: string; total: number }[];
  kosong: string;
}) {
  if (tren.length === 0) {
    return <Typography sx={{ fontSize: 12.5, color: PETA.muted }}>{kosong}</Typography>;
  }
  const maks = Math.max(...tren.map((item) => item.total), 1);
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: 96 }}>
      {tren.map((item) => (
        <Box
          key={item.bulan}
          title={`${item.bulan}: ${item.total}`}
          sx={{
            flex: 1,
            minWidth: 0,
            height: `${Math.max(4, (item.total / maks) * 100)}%`,
            background: PETA.accentLine,
            borderRadius: '3px 3px 0 0',
          }}
        />
      ))}
    </Box>
  );
}

/** Bentuk baris CSV dari satu dimensi sebaran. */
function sebaranKeCsv(dimensi: string, sebaran: Sebaran[]): string[][] {
  return sebaran.map((item) => [dimensi, item.label, String(item.total), String(item.porsi)]);
}
