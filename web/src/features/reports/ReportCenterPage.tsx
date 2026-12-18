import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { MODERN } from '../../theme/modernTokens';
import { pesanGalat } from '../../lib/pesanGalat';
import {
  ambilDaftarReport,
  ambilNilaiField,
  ambilSkemaDataset,
  duplikasiReport,
  hapusReport,
  jalankanQuery,
  simpanReport,
  ubahReport,
} from './reportApi';
import {
  formatAngka,
  labelField,
  labelMetrik,
  MAKS_ZONA,
  tambahKeZona,
  zonaFieldTerpakai,
  type FilterReport,
  type HasilPivot,
  type JenisChart,
  type KonfigurasiReport,
  type MetrikReport,
  type ReportTersimpan,
  type SkemaDataset,
  type ZonaField,
} from './reportData';
import { TabelPivot } from './TabelPivot';
import { Chart2D } from './chart/Chart2D';
import { Chart3DBar } from './chart/Chart3DBar';
import { ChartWaktu4D } from './chart/ChartWaktu4D';
import { ChartHeatmap } from './chart/ChartHeatmap';
import { ChartPeta } from './chart/ChartPeta';
import { eksporCsv, eksporPdf } from './reportExport';
import { PanelBuilder } from './PanelBuilder';
import { PanelField, ShelfZona } from './PanelDesain';
import { PanelReportTersimpan } from './PanelReportTersimpan';

/**
 * Halaman Report Center (R26).
 *
 * Prinsip:
 * - **Client tak menghitung ulang metrik.** Semua angka datang dari
 *   `/api/reports/query`; client hanya memformat.
 * - **Row-scope ditegakkan di server.** Role tanpa wilayah sees 0 baris,
 *   bukan error.
 * - **Report privat per user.** Daftar report hanya milik user yang login.
 */

/**
 * Halaman Report Center.
 */
export function ReportCenterPage() {
  const { bahasa, t } = useI18n();

  /** Skema dataset dari server. */
  const [skema, setSkema] = useState<SkemaDataset[]>([]);
  /** Report tersimpan milik user. */
  const [daftarReport, setDaftarReport] = useState<ReportTersimpan[]>([]);
  /** Hasil pivot terakhir. */
  const [hasil, setHasil] = useState<HasilPivot | null>(null);
  /** Sedang memuat pivot. */
  const [memuat, setMemuat] = useState(false);
  /** Pesan galat. */
  const [galat, setGalat] = useState<string | null>(null);

  /** Dataset aktif. */
  const [dataset, setDataset] = useState<string>('beasiswa');
  /** Dimensi baris (1–2). */
  const [dimensi, setDimensi] = useState<string[]>(['provinsi']);
  /** Dimensi kolom (0–1). */
  const [kolom, setKolom] = useState<string[]>([]);
  /** Metrik yang dipilih. */
  const [metrik, setMetrik] = useState<MetrikReport[]>([
    { field: '_baris', agregat: 'count' },
  ]);
  /** Filter aktif. */
  const [filter, setFilter] = useState<FilterReport[]>([]);
  /** Jenis chart. */
  const [chart, setChart] = useState<JenisChart>('bar3d');
  /** Limit baris. */
  const [limit, setLimit] = useState(50);
  /** Nama report untuk disimpan. */
  const [namaReport, setNamaReport] = useState('');
  /** Report yang sedang diedit (null = mode baru). */
  const [editId, setEditId] = useState<string | null>(null);

  /** Skema dataset aktif. */
  const skemaAktif = useMemo(
    () => skema.find((item) => item.kunci === dataset) ?? null,
    [skema, dataset],
  );

  /** Formatter angka sesuai bahasa aktif. */
  const format = useCallback(
    (nilai: number) => formatAngka(nilai, bahasa),
    [bahasa],
  );

  // Muat skema dataset + daftar report saat mount.
  useEffect(() => {
    let dibatalkan = false;

    ambilSkemaDataset()
      .then((hasilSkema) => {
        if (dibatalkan) return;
        setSkema(hasilSkema);
      })
      .catch((error) => {
        if (!dibatalkan) setGalat(pesanGalat(error, t('laporan.galat.umum')));
      });

    ambilDaftarReport()
      .then((daftar) => {
        if (!dibatalkan) setDaftarReport(daftar);
      })
      .catch((error) => {
        if (!dibatalkan) setGalat(pesanGalat(error, t('laporan.galat.umum')));
      });

    return () => {
      dibatalkan = true;
    };
  }, []);

  /** Jalankan pivot dengan konfigurasi saat ini. */
  const jalankan = useCallback(() => {
    setMemuat(true);
    setGalat(null);
    jalankanQuery({
      dataset,
      dimensi,
      kolom,
      metrik,
      filter,
      limit,
    })
      .then((hasilPivot) => {
        setHasil(hasilPivot);
      })
      .catch((error) => {
        setGalat(pesanGalat(error, t('laporan.galat.umum')));
        setHasil(null);
      })
      .finally(() => setMemuat(false));
  }, [dataset, dimensi, kolom, metrik, filter, limit]);

  // Jalankan pivot otomatis saat konfigurasi berubah.
  useEffect(() => {
    if (!skemaAktif) return;
    jalankan();
  }, [dataset, dimensi, kolom, metrik, filter, limit, skemaAktif?.kunci]);

  /** Ganti dataset — reset dimensi & metrik ke default yang valid. */
  const gantiDataset = (kunci: string) => {
    setDataset(kunci);
    const baru = skema.find((item) => item.kunci === kunci);
    const dimensiDefault = baru?.dimensi[0]?.alamat ?? '';
    setDimensi(dimensiDefault ? [dimensiDefault] : []);
    setKolom([]);
    setMetrik([{ field: '_baris', agregat: 'count' }]);
    setFilter([]);
  };

  /** Konfigurasi pivot saat ini (dipakai helper zona). */
  const konfigurasiZona = useMemo(
    () => ({ dimensi, kolom, metrik, filter }),
    [dimensi, kolom, metrik, filter],
  );

  /** Zona yang sudah penuh — field tak boleh ditambah lagi ke sana. */
  const zonaPenuh = useMemo(
    () =>
      (Object.keys(MAKS_ZONA) as ZonaField[]).filter(
        (zona) =>
          (zona === 'baris' && dimensi.length >= MAKS_ZONA.baris) ||
          (zona === 'kolom' && kolom.length >= MAKS_ZONA.kolom) ||
          (zona === 'nilai' && metrik.length >= MAKS_ZONA.nilai) ||
          (zona === 'filter' && filter.length >= MAKS_ZONA.filter),
      ),
    [dimensi, kolom, metrik, filter],
  );

  /** Tambahkan field ke zona (dipakai drag maupun klik). */
  const tambahKeZonaPilih = (alamat: string, zona: ZonaField) => {
    const meta = skemaAktif
      ? [...skemaAktif.dimensi, ...skemaAktif.metrik, ...skemaAktif.filter].find(
          (item) => item.alamat === alamat,
        )
      : undefined;
    const baru = tambahKeZona(konfigurasiZona, alamat, zona, meta);
    setDimensi(baru.dimensi);
    setKolom(baru.kolom);
    setMetrik(baru.metrik);
    setFilter(baru.filter);
  };

  /** Field yang dipakai sebuah zona (untuk badge di daftar field). */
  const terpakai = (alamat: string) =>
    zonaFieldTerpakai(alamat, konfigurasiZona);

  /** Konfigurasi report saat ini (untuk disimpan). */
  const konfigurasi: KonfigurasiReport = useMemo(
    () => ({
      dimensi,
      kolom,
      metrik,
      filter,
      chart,
      limit,
    }),
    [dimensi, kolom, metrik, filter, chart, limit],
  );

  /** Simpan report (baru atau ubah). */
  const simpan = async () => {
    const nama = namaReport.trim();
    if (!nama) {
      setGalat(t('laporan.galat.namaKosong'));
      return;
    }
    try {
      if (editId) {
        await ubahReport(editId, { nama, dataset, konfigurasi });
      } else {
        await simpanReport(nama, dataset, konfigurasi);
      }
      setDaftarReport(await ambilDaftarReport());
      setGalat(null);
    } catch (error) {
      setGalat(pesanGalat(error, t('laporan.galat.umum')));
    }
  };

  /** Muat report tersimpan ke builder. */
  const muatReport = (report: ReportTersimpan) => {
    setEditId(report.id);
    setNamaReport(report.nama);
    setDataset(report.dataset);
    setDimensi(report.konfigurasi.dimensi);
    setKolom(report.konfigurasi.kolom);
    setMetrik(report.konfigurasi.metrik);
    setFilter(report.konfigurasi.filter);
    setChart(report.konfigurasi.chart ?? 'bar3d');
    setLimit(report.konfigurasi.limit ?? 50);
  };

  /** Hapus report. */
  const hapus = async (id: string) => {
    try {
      await hapusReport(id);
      setDaftarReport(await ambilDaftarReport());
      if (editId === id) setEditId(null);
    } catch (error) {
      setGalat(pesanGalat(error, t('laporan.galat.umum')));
    }
  };

  /** Duplikasi report. */
  const duplikat = async (id: string) => {
    try {
      await duplikasiReport(id);
      setDaftarReport(await ambilDaftarReport());
    } catch (error) {
      setGalat(pesanGalat(error, t('laporan.galat.umum')));
    }
  };

  /** Label metrik utama untuk header tabel & chart. */
  const labelMetrikUtama = useMemo(() => {
    if (!hasil || hasil.metrik.length === 0) return '';
    return labelMetrik(hasil.metrik[0], bahasa, (kunci) =>
      t(kunci as never),
    );
  }, [hasil, bahasa, t]);

  /** Label dimensi baris pertama. */
  const labelDimensi = useMemo(() => {
    const field = skemaAktif?.dimensi.find((item) => item.alamat === dimensi[0]);
    if (!field) return dimensi[0] ?? '';
    return labelField(field, bahasa, (kunci) => t(kunci as never));
  }, [skemaAktif, dimensi, bahasa, t]);

  /** Data chart 2D/3D — dari metrik utama. */
  const dataChart = useMemo(
    () =>
      (hasil?.baris ?? []).map((baris) => ({
        label: baris.nilai.join(' / '),
        nilai: baris.sel[0]?.[0] ?? 0,
      })),
    [hasil],
  );

  /** Data peta — dari metrik utama. */
  const dataPeta = useMemo(
    () =>
      (hasil?.baris ?? []).map((baris) => ({
        label: baris.nilai[0] ?? baris.nilai.join(' / '),
        nilai: baris.sel[0]?.[0] ?? 0,
      })),
    [hasil],
  );

  /** Mode peta: dimensi geografis dari dimensi pertama. */
  const modePeta = useMemo(() => {
    const field = skemaAktif?.dimensi.find((item) => item.alamat === dimensi[0]);
    if (!field) return 'choropleth' as const;
    if (field.alamat.includes('kabkota')) return 'bubble' as const;
    return 'choropleth' as const;
  }, [skemaAktif, dimensi]);

  /** Opsi ekspor. */
  const opsiEkspor = useMemo(
    () => ({
      judul: namaReport.trim() || labelDimensi || 'report',
      // Label dataset ikut bahasa aktif (server kirim `label` + `labelEn`).
      subjudul: `${
        (bahasa === 'en' ? skemaAktif?.labelEn : skemaAktif?.label) ?? dataset
      } · ${labelDimensi}`,
      hasil: hasil ?? ({ dataset, kolom: [], baris: [], metrik: [], total: 0, basis: 'baris', meta: { barisTersaring: 0, barisDatar: 0, terpotong: false, took: 0 } } as HasilPivot),
      labelDimensi,
      labelMetrik: labelMetrikUtama,
      bahasa,
      // Wrapper harus meneruskan `vars` — kalau dibuang, placeholder
      // seperti {basis} tetap tampil mentah di PDF.
      t: (kunci: string, vars?: Record<string, string | number>) =>
        t(kunci as never, vars),
    }),
    [namaReport, skemaAktif, dataset, hasil, labelDimensi, labelMetrikUtama, bahasa, t],
  );

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow={t('laporan.eyebrow')}
        title={t('laporan.judul')}
        subtitle={t('laporan.subjudul')}
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Button
              variant="outlined"
              size="small"
              disabled={!hasil || hasil.baris.length === 0}
              onClick={() => eksporCsv(opsiEkspor)}
            >
              {t('laporan.aksi.csv')}
            </Button>
            <Button
              variant="outlined"
              size="small"
              disabled={!hasil || hasil.baris.length === 0}
              onClick={() => eksporPdf(opsiEkspor)}
            >
              {t('laporan.aksi.pdf')}
            </Button>
          </Stack>
        }
      />

      {galat ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setGalat(null)}>
          {galat}
        </Alert>
      ) : null}

      {/* ── Toolbar: dataset, chart, limit, jalankan ────────────────────── */}
      <Box sx={{ mb: 2 }}>
        <PanelBuilder
          skema={skema}
          dataset={dataset}
          chart={chart}
          limit={limit}
          memuat={memuat}
          onGantiDataset={gantiDataset}
          onGantiChart={setChart}
          onGantiLimit={setLimit}
          onJalankan={jalankan}
        />
      </Box>

      {/* ── Shelf zona: Baris / Kolom / Nilai / Filter (area drop) ──────── */}
      <Box sx={{ mb: 2 }}>
        <ShelfZona
          skema={skemaAktif}
          dimensi={dimensi}
          kolom={kolom}
          metrik={metrik}
          filter={filter}
          onJatuhkan={tambahKeZonaPilih}
          onGantiDimensi={setDimensi}
          onGantiKolom={setKolom}
          onGantiMetrik={setMetrik}
          onGantiFilter={setFilter}
          onMuatNilai={async (field) => (await ambilNilaiField(dataset, field)).nilai}
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '360px minmax(0, 1fr)' },
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {/* ── Kolom kiri: daftar field + report tersimpan ────────────────── */}
        <Stack spacing={2}>
          <PanelField
            skema={skemaAktif}
            zonaPenuh={zonaPenuh}
            terpakai={terpakai}
            onTambah={tambahKeZonaPilih}
          />

          <PanelReportTersimpan
            daftar={daftarReport}
            editId={editId}
            nama={namaReport}
            onGantiNama={setNamaReport}
            onSimpan={simpan}
            onMuat={muatReport}
            onHapus={hapus}
            onDuplikat={duplikat}
            onBaru={() => {
              setEditId(null);
              setNamaReport('');
            }}
          />
        </Stack>

        {/* ── Kolom kanan: hasil pivot + chart ───────────────────────────── */}
        <Stack spacing={2}>
          <ModernCard
            title={t('laporan.hasil.judul')}
            subtitle={
              hasil
                ? t('laporan.hasil.meta', {
                    total: format(hasil.total),
                    baris: format(hasil.meta.barisTersaring),
                    waktu: `${hasil.meta.took} ms`,
                  })
                : t('laporan.hasil.kosong')
            }
            action={
              memuat ? <CircularProgress size={18} /> : undefined
            }
          >
            {hasil && hasil.baris.length > 0 ? (
              <TabelPivot
                hasil={hasil}
                format={format}
                labelDimensi={labelDimensi}
                labelMetrik={labelMetrikUtama}
              />
            ) : (
              <Typography sx={{ fontSize: 13, color: MODERN.textMuted }}>
                {t('laporan.hasil.takAdaData')}
              </Typography>
            )}
          </ModernCard>

          {hasil && hasil.baris.length > 0 ? (
            <ModernCard title={t('laporan.chart.judul')} subtitle={labelMetrikUtama}>
              {chart === 'bar3d' ? (
                <Chart3DBar data={dataChart} format={format} />
              ) : chart === 'waktu4d' ? (
                <ChartWaktu4D hasil={hasil} format={format} />
              ) : chart === 'heatmap' ? (
                <ChartHeatmap hasil={hasil} format={format} />
              ) : chart === 'peta' ? (
                <ChartPeta
                  data={dataPeta}
                  mode={modePeta}
                  format={format}
                  kosong={t('laporan.chart.kosong')}
                />
              ) : (
                <Chart2D
                  data={dataChart}
                  jenis={chart}
                  format={format}
                  labelSumbu={labelMetrikUtama}
                />
              )}
            </ModernCard>
          ) : null}
        </Stack>
      </Box>
    </ModernPage>
  );
}