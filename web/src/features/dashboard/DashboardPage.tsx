import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { Alert, Box, Grid, Typography } from '@mui/material';
import { STATUS_BEASISWA, STATUS_SISWA, canAccessDashboard } from '@pssp/shared';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { FilterBar, type FilterField } from '../../components/modern/FilterBar';
import { apiGet } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { MODERN } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';
import { StatCards } from './StatCards';
import { FILTER_KOSONG, type DashboardFilterState } from './DashboardFilters';
import { DrilldownTable } from './DrilldownTable';
import { GlobeCanvas } from './globe/GlobeCanvas';
import { ProvinceBarChart } from './chart/ProvinceBarChart';
import { StatusDonutChart } from './chart/StatusDonutChart';
import { TrendLineChart } from './chart/TrendLineChart';
import { formatUang } from '../beasiswa/RincianBiaya';
import {
  buildCostChart,
  buildDonutChart,
  buildTrendChart,

  formatUangRingkas,
} from './chart/chartData';

/**
 * Halaman dashboard analitik — desain modern R11.
 *
 * Struktur: header → filter (FilterBar) → 4 kartu KPI → grid chart
 * 2/3 : 1/3 dua baris (tinggi sebaris seimbang) → tabel drill-down.
 *
 * Perilaku tidak berubah dari R10: filter berjenjang, drill-down klik
 * marker globe, fallback 2D bila WebGL absen, dan gerbang isi
 * `requireDashboardAccess` tetap di sisi server.
 *
 * Catatan: endpoint `/api/dashboard/stats` masih dipakai sebagai sumber
 * angka KPI (backward compatible), `/api/dashboard/analytics` menyediakan
 * sebaran & agregasi lanjutan.
 */

/** Bentuk statistik dari API. */
export interface DashboardStats {
  totalSiswa: number;
  totalBeasiswa: number;
  totalUniversitas: number;
  perProvinsi: { provinsi: string; total: number }[];
  perStatusSiswa: { status_siswa: string; total: number }[];
}

/** Bentuk agregasi analytics dari API. */
export interface DashboardAnalytics {
  totalSiswa: number;
  totalBeasiswa: number;
  totalUniversitas: number;
  rerataIpk: number | null;
  totalBiaya: number;
  totalRealisasi: number;
  sumberBiaya: 'kolom' | 'invoice';
  mataUangBiaya: string;
  jumlahInvoice: number;
  invoiceTerbaca: number;
  invoiceLunas: number;
  perProvinsi: { provinsi: string; total: number }[];
  perStatusSiswa: { status_siswa: string; total: number }[];
  perStatusBeasiswa: { status_beasiswa: string; total: number }[];
  perJenjang: { jenjang: string; total: number }[];
  perNegara: { negara: string; total: number }[];
  trenBulanan: { bulan: string; total: number }[];
}

/**
 * Bangun query string filter untuk endpoint analytics.
 *
 * @param filter Filter aktif.
 */
function buildAnalyticsQuery(filter: DashboardFilterState): string {
  const params = new URLSearchParams();
  if (filter.provinsi) params.set('provinsi', filter.provinsi);
  if (filter.statusSiswa) params.set('status_siswa', filter.statusSiswa);
  if (filter.statusBeasiswa) params.set('status_beasiswa', filter.statusBeasiswa);
  if (filter.jenjang) params.set('jenjang_pendidikan', filter.jenjang);

  return params.toString();
}

/** Halaman dashboard analitik. */
export function DashboardPage() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<DashboardFilterState>(FILTER_KOSONG);
  const { user } = useAuth();
  const lokasi = useLocation();

  // R32: halaman ini dipindah ke menu "Analysis" (`/analysis`). Judul
  // mengikuti menu yang sedang dibuka supaya dua halaman berbeda tidak
  // memakai judul "Dashboard" yang sama.
  const judul = lokasi.pathname.startsWith('/analysis') ? t('nav.analysis') : t('nav.dashboard');

  // Role `siswa`/`gubernur`/`kemenlu` tak melihat isi dashboard.
  //
  // Paritas legacy: `app/views/partials/home/index.php` hanya menyisipkan
  // iframe Zoho untuk role Administrator/Kemendagri/Provinsi/KabKota — role
  // lain mendapat **kotak kosong**, bukan error. Legacy `HomeController`
  // sendiri tak menolak role mana pun, jadi user tetap masuk ke shell dan
  // bisa memakai menu.
  //
  // R14: server kini membalas 200 dengan agregat 0 baris (row-scope
  // fail-closed), jadi tak ada kebocoran lintas wilayah. Di frontend ini
  // ditampilkan sebagai empty state yang jelas, bukan tabel kosong yang
  // membingungkan.
  //
  // `enabled: false` dipakai supaya endpoint agregat global tak pernah
  // dipanggil untuk role ini — bukan sekadar disembunyikan di layar.
  const dashboardKosong = !canAccessDashboard(user?.roles);

  const statsQuery = useQuery({
    queryKey: ['dashboard-stats'],
    enabled: !dashboardKosong,
    queryFn: async () => {
      const response = await apiGet<DashboardStats>('/api/dashboard/stats');
      return response.data;
    },
  });

  const analyticsQuery = useQuery({
    queryKey: ['dashboard-analytics', filter],
    enabled: !dashboardKosong,
    queryFn: async () => {
      const query = buildAnalyticsQuery(filter);
      const response = await apiGet<DashboardAnalytics>(
        '/api/dashboard/analytics' + (query ? `?${query}` : ''),
      );
      return response.data;
    },
  });

  const analytics = analyticsQuery.data;
  const mataUang = analytics?.mataUangBiaya ?? 'USD';
  const sumberBiaya = analytics?.sumberBiaya ?? 'invoice';
  const labelBiaya = { biaya: t('dasbor.tagihan'), realisasi: t('dasbor.realisasi') };
  const chartStatus = useMemo(
    () => buildDonutChart(analytics?.perStatusSiswa ?? []),
    [analytics?.perStatusSiswa],
  );
  const chartTren = useMemo(
    () => buildTrendChart(analytics?.trenBulanan ?? []),
    [analytics?.trenBulanan],
  );

  // Opsi dropdown diambil dari agregasi TANPA filter (`/api/dashboard/stats`
  // & analytics tanpa query), bukan dari analytics yang sedang terfilter.
  //
  // Kalau opsi diambil dari analytics terfilter, begitu user memilih satu
  // provinsi, dropdown tinggal berisi provinsi itu saja — user terkunci dan
  // harus menekan Reset. Opsi yang lengkap membuat filter bisa diubah
  // langsung.
  const opsiProvinsi = useMemo(() => {
    const dariStats = (statsQuery.data?.perProvinsi ?? []).map((r) => r.provinsi);
    const dariAnalytics = (analytics?.perProvinsi ?? []).map((r) => r.provinsi);
    const gabungan = Array.from(new Set([...dariStats, ...dariAnalytics]));
    return gabungan;
  }, [statsQuery.data?.perProvinsi, analytics?.perProvinsi]);

  const opsiJenjang = useMemo(() => {
    const dariAnalytics = (analytics?.perJenjang ?? [])
      .map((r) => r.jenjang)
      .filter((nama) => nama !== '(Tidak Diisi)');
    return dariAnalytics;
  }, [analytics?.perJenjang]);

  // Field FilterBar — kunci objek SAMA dengan DashboardFilterState,
  // sehingga perubahan filter cukup dispread ke state.
  const fields = useMemo<FilterField[]>(
    () => [
      { name: 'provinsi', label: 'Provinsi', options: opsiProvinsi, minWidth: 180 },
      { name: 'statusSiswa', label: 'Status Siswa', options: [...STATUS_SISWA], minWidth: 160 },
      { name: 'statusBeasiswa', label: 'Status Beasiswa', options: [...STATUS_BEASISWA], minWidth: 175 },
      { name: 'jenjang', label: 'Jenjang', options: opsiJenjang, minWidth: 140 },
    ],
    [opsiProvinsi, opsiJenjang],
  );

  const galat = statsQuery.error ?? analyticsQuery.error;

  if (dashboardKosong) {
    return (
      <ModernPage>
        <ModernPageHeader
          title={judul}
          subtitle={t('dasbor.sub')}
        />
        <ModernCard title={judul} subtitle="Ringkasan tidak tersedia untuk peran Anda">
          <Box sx={{ textAlign: 'center', py: '32px' }}>
            <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
              Ringkasan dashboard hanya tersedia untuk Administrator, Kemendagri,
              Provinsi, dan Kabupaten/Kota.
            </Typography>
            <Typography variant="body2" sx={{ color: MODERN.textMuted, mt: '8px' }}>
              Gunakan menu di samping untuk membuka halaman yang tersedia untuk
              peran Anda.
            </Typography>
          </Box>
        </ModernCard>
      </ModernPage>
    );
  }

  return (
    <ModernPage>
      <ModernPageHeader
        title={judul}
        subtitle={t('dasbor.sub')}
      />

      {galat ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {galat instanceof Error ? galat.message : 'Gagal memuat data dashboard'}
        </Alert>
      ) : null}

      <FilterBar
        fields={fields}
        value={filter}
        onChange={(name, nilai) => setFilter((prev) => ({ ...prev, [name]: nilai }))}
        onReset={() => setFilter(FILTER_KOSONG)}
      />

      <StatCards
        data={{
          totalSiswa: analytics?.totalSiswa ?? statsQuery.data?.totalSiswa ?? 0,
          totalBeasiswa: analytics?.totalBeasiswa ?? statsQuery.data?.totalBeasiswa ?? 0,
          totalUniversitas: analytics?.totalUniversitas ?? statsQuery.data?.totalUniversitas ?? 0,
          rerataIpk: analytics?.rerataIpk ?? null,
          totalBiaya: analytics?.totalBiaya ?? 0,
          totalRealisasi: analytics?.totalRealisasi ?? 0,
        }}
      />

      {/* R15: satu kolom penuh. Sebelumnya dibagi 2/3 : 1/3 — kolom kanan
          (418px) terpisah dari kolom utama (853px) sehingga mata harus
          bolak-balik, dan kartu tren 853×458 berisi 90% ruang kosong.
          Sekarang semua chart stack vertikal selebar penuh. */}
      <Grid container spacing={2}>
        <Grid size={12} data-testid="chart-col-full">
          <ModernCard
            title={t('dasbor.sebaran')}
            subtitle={t('dasbor.sebaranSub')}
            fullHeight
          >
            <Box sx={{ height: 480 }}>
              <GlobeCanvas
                data={analytics?.perProvinsi ?? []}
                selected={filter.provinsi}
                onSelect={(label) =>
                  setFilter((f) => ({ ...f, provinsi: f.provinsi === label ? '' : label }))
                }
              />
            </Box>
          </ModernCard>
        </Grid>

        <Grid size={12} data-testid="chart-col-full">
          <ModernCard
            title={t('dasbor.status')}
            subtitle={t('dasbor.statusSub')}
            fullHeight
          >
            <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center' }}>
              <StatusDonutChart data={chartStatus} />
            </Box>
          </ModernCard>
        </Grid>

        <Grid size={12} data-testid="chart-col-full">
          <ModernCard
            title={t('dasbor.tren')}
            subtitle={t('dasbor.trenSub')}
            fullHeight
          >
            <TrendLineChart data={chartTren} />
          </ModernCard>
        </Grid>

        <Grid size={12} data-testid="chart-col-full">
          <ModernCard title={t('dasbor.biaya')} subtitle={t('dasbor.biayaSub')} fullHeight>
            <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
              {t('dasbor.tagihan')}: {formatUang(analytics?.totalBiaya ?? 0, mataUang)}
              {' · '}
              {t('dasbor.realisasi')}: {formatUang(analytics?.totalRealisasi ?? 0, mataUang)}
            </Typography>
            <Typography variant="body2" sx={{ color: MODERN.textMuted, mb: '8px' }}>
              {sumberBiaya === 'invoice'
                ? t('dasbor.sumberInvoice').replace(
                    '{jumlah}',
                    String(analytics?.invoiceTerbaca ?? 0),
                  )
                : t('dasbor.sumberKolom')}
              {' · '}
              {t('dasbor.invoiceLunas').replace('{jumlah}', String(analytics?.invoiceLunas ?? 0))}
            </Typography>
            <ProvinceBarChart
              data={buildCostChart(
                analytics?.totalBiaya ?? 0,
                analytics?.totalRealisasi ?? 0,
                labelBiaya,
              )}
              formatValue={(nilai) => formatUangRingkas(nilai, mataUang)}
            />
          </ModernCard>
        </Grid>
      </Grid>

      <Box sx={{ mt: '20px' }}>
        <ModernCard
          title={t('dasbor.rincian')}
          subtitle={t('dasbor.rincianSub')}
          fullHeight
        >
          <DrilldownTable filter={filter} flat />
        </ModernCard>
      </Box>
    </ModernPage>
  );
}
