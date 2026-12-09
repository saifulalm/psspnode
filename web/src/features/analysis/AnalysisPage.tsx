import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  MenuItem,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import InsightsOutlinedIcon from '@mui/icons-material/InsightsOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import { STATUS_SISWA } from '@pssp/shared';
import { apiGet } from '../../api/client';
import { useI18n } from '../../i18n/I18nProvider';
import { RUTE } from '../../lib/rute';
import { formatUang } from '../beasiswa/RincianBiaya';
import {
  AnalisisDetailPanel,
  type DetailTarget,
  type DimensiDetail,
} from './AnalisisDetailPanel';
import {
  PETA,
  PETA_DISPLAY_FONT,
  PETA_MAP_RAMP,
  PETA_NUMERIC,
  PETA_RADIUS,
  PETA_SHADOW,
} from '../../theme/petaTenang';

/**
 * Halaman Analysis — pembacaan mendalam atas data program.
 *
 * Berbeda dari dashboard (ringkasan cepat), halaman ini menyusun data untuk
 * dibaca: komposisi status, jenjang, negara, tren 12 bulan, dan tabel porsi
 * per provinsi. Semua angka berasal dari `/api/dashboard/analytics` dengan
 * filter yang dapat diubah; setiap baris/angka bisa diklik untuk membuka
 * panel detail berisi peserta di balik angka itu
 * (`/api/dashboard/analytics/detail`).
 */

interface DashboardAnalytics {
  totalSiswa: number;
  totalBeasiswa: number;
  totalUniversitas: number;
  rerataIpk: number | null;
  totalBiaya: number;
  totalRealisasi: number;
  /** Mata uang angka biaya (USD untuk invoice PSSP). */
  mataUangBiaya?: string;
  /** Jumlah invoice yang menyumbang angka biaya. */
  jumlahInvoice?: number;
  /** Jumlah invoice yang nominalnya terbaca dari berkas PDF. */
  invoiceTerbaca?: number;
  perProvinsi: { provinsi: string; total: number }[];
  perStatusSiswa: { status_siswa: string; total: number }[];
  perStatusBeasiswa: { status_beasiswa: string; total: number }[];
  perJenjang: { jenjang: string; total: number }[];
  perNegara: { negara: string; total: number }[];
  trenBulanan: { bulan: string; total: number }[];
}

interface Filter {
  provinsi: string;
  status_siswa: string;
  status_beasiswa: string;
  jenjang_pendidikan: string;
  negara: string;
}

const FILTER_AWAL: Filter = {
  provinsi: '',
  status_siswa: '',
  status_beasiswa: '',
  jenjang_pendidikan: '',
  negara: '',
};

const angka = new Intl.NumberFormat('id-ID');

/** Gaya angka tabel yang bisa diklik untuk membuka detail. */
const SX_ANGKA_KLIK = {
  all: 'unset',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  minHeight: 28,
  minWidth: 44,
  px: 0.75,
  borderRadius: `${PETA_RADIUS.control}px`,
  borderBottom: `1px dashed ${PETA.borderStrong}`,
  transition: 'background-color 140ms ease, color 140ms ease',
  '&:hover': { bgcolor: PETA.accentSoft, color: PETA.accentDark, borderBottomColor: PETA.accent },
  '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
} as const;

function kunciFilter(filter: Filter): string {
  const bagian = Object.entries(filter).filter(([, nilai]) => nilai !== '');
  return bagian.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

export function AnalysisPage() {
  const [filter, setFilter] = useState<Filter>(FILTER_AWAL);
  const [provinsiPilihan, setProvinsiPilihan] = useState<string[]>([]);
  const [detail, setDetail] = useState<DetailTarget | null>(null);
  const { t, bahasa } = useI18n();

  /** Terapkan satu irisan grafik sebagai filter halaman (dipakai panel detail). */
  const terapkanDimensi = (dimensi: DimensiDetail, nilai: string) => {
    if (dimensi === 'provinsi') {
      setProvinsiPilihan((kini) => (kini.includes(nilai) ? kini : [...kini, nilai]));
      setFilter((kini) => ({ ...kini, provinsi: nilai }));
    } else if (dimensi === 'status_siswa') {
      setFilter((kini) => ({ ...kini, status_siswa: nilai }));
    } else if (dimensi === 'status_beasiswa') {
      setFilter((kini) => ({ ...kini, status_beasiswa: nilai }));
    } else if (dimensi === 'jenjang') {
      setFilter((kini) => ({ ...kini, jenjang_pendidikan: nilai }));
    } else {
      setFilter((kini) => ({ ...kini, negara: nilai }));
    }
    setDetail(null);
  };

  const ambilAnalitik = async (saringan: Filter) => {
    const query = kunciFilter(saringan);
    const response = await apiGet<DashboardAnalytics>(
      `/api/dashboard/analytics${query ? `?${query}` : ''}`,
    );
    return response.data;
  };

  const analitikQuery = useQuery({
    queryKey: ['analysis', filter],
    queryFn: () => ambilAnalitik(filter),
  });

  // Opsi filter diambil dari irisan TANPA filter supaya memilih satu filter
  // tidak menghapus pilihan lain dari dropdown. Angka tabel tetap memakai
  // `analitikQuery` (irisan aktif) — query dasar hanya memasok daftar opsi.
  // Saat filter kosong, kedua kunci query identik sehingga tidak ada request
  // ganda.
  const dasarQuery = useQuery({
    queryKey: ['analysis', FILTER_AWAL],
    queryFn: () => ambilAnalitik(FILTER_AWAL),
  });

  const data = analitikQuery.data;
  const dasar = dasarQuery.data;
  const provinsiOpsi = useMemo(
    () => [...new Set([...provinsiPilihan, ...(dasar?.perProvinsi ?? []).map((r) => r.provinsi)])],
    [provinsiPilihan, dasar?.perProvinsi],
  );
  const jenjangOpsi = useMemo(
    () =>
      [...new Set((dasar?.perJenjang ?? []).map((r) => r.jenjang))].filter(
        (nama) => nama !== '(Tidak Diisi)',
      ),
    [dasar?.perJenjang],
  );
  const statusBeasiswaOpsi = useMemo(
    () => [...new Set((dasar?.perStatusBeasiswa ?? []).map((r) => r.status_beasiswa))],
    [dasar?.perStatusBeasiswa],
  );
  const negaraOpsi = useMemo(
    () => [...new Set((dasar?.perNegara ?? []).map((r) => r.negara))].filter(Boolean),
    [dasar?.perNegara],
  );

  const maksProvinsi = Math.max(1, ...(data?.perProvinsi ?? []).map((r) => r.total));
  // API mengurutkan provinsi A–Z; daftar ini butuh urutan peringkat supaya
  // nomor, porsi bar, dan penanda "Terbanyak" menunjuk provinsi yang benar.
  const provinsiUrut = useMemo(
    () => [...(data?.perProvinsi ?? [])].sort((a, b) => b.total - a.total),
    [data?.perProvinsi],
  );
  const maksJenjang = Math.max(1, ...(data?.perJenjang ?? []).map((r) => r.total));
  const totalProvinsi = (data?.perProvinsi ?? []).reduce((n, r) => n + r.total, 0);

  const topProvinsi = data?.perProvinsi[0] ?? null;
  const topNegara = data?.perNegara[0] ?? null;
  const topStatus =
    data?.perStatusSiswa.length
      ? [...data.perStatusSiswa].sort((a, b) => b.total - a.total)[0]
      : null;
  const topJenjang =
    data?.perJenjang.length
      ? [...data.perJenjang].sort((a, b) => b.total - a.total)[0]
      : null;

  const unduhProvinsiCsv = () => {
    if (!data || data.perProvinsi.length === 0) return;
    const baris = [
      [t('analisis.csvProvinsi'), t('analisis.csvBeasiswa'), t('analisis.csvPorsi')],
      ...data.perProvinsi.map((item) => [
        item.provinsi,
        String(item.total),
        totalProvinsi > 0 ? String(Math.round((item.total / totalProvinsi) * 100)) : '0',
      ]),
    ];
    const csv = baris
      .map((kolom) => kolom.map((isi) => `"${isi.replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const tautan = document.createElement('a');
    tautan.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    tautan.download = `analisis-provinsi-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(tautan);
    tautan.click();
    document.body.removeChild(tautan);
    URL.revokeObjectURL(tautan.href);
  };

  const ubahFilter = (bidang: keyof Filter, isi: string) => {
    setFilter((lama) => ({ ...lama, [bidang]: isi }));
  };

  if (analitikQuery.isError) {
    return (
      <Kerangka eyebrow={t('analisis.eyebrow')} judul={t('analisis.judul')}>
        <Box
          sx={{
            mt: 3,
            p: 3,
            bgcolor: PETA.dangerSoft,
            border: `1px solid ${PETA.danger}`,
            borderRadius: `${PETA_RADIUS.card}px`,
            maxWidth: 560,
          }}
        >
          <Typography sx={{ fontSize: 15, fontWeight: 600, color: PETA.text }}>
            {t('analisis.galatJudul')}
          </Typography>
          <Typography sx={{ fontSize: 13.5, color: PETA.muted, mt: 0.5 }}>
            {analitikQuery.error instanceof Error
              ? analitikQuery.error.message
              : t('analisis.galatServer')}
          </Typography>
          <Button
            onClick={() => analitikQuery.refetch()}
            variant="contained"
            sx={{
              mt: 2,
              minHeight: 44,
              textTransform: 'none',
              fontWeight: 600,
              bgcolor: PETA.danger,
              borderRadius: `${PETA_RADIUS.control}px`,
              '&:hover': { bgcolor: '#8f1c13' },
            }}
          >
            {t('umum.cobaLagi')}
          </Button>
        </Box>
      </Kerangka>
    );
  }

  return (
    <Kerangka
      eyebrow={t('analisis.eyebrow')}
      judul={t('analisis.judul')}
      catatan={t('analisis.catatan')}
    >
      <Box
        sx={{
          mt: 3,
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' },
        }}
      >
        <PilihFilter
          label={t('analisis.filterProvinsi')}
          nilai={filter.provinsi}
          opsi={provinsiOpsi}
          onUbah={(v) => ubahFilter('provinsi', v)}
        />
        <PilihFilter
          label={t('analisis.filterStatusSiswa')}
          nilai={filter.status_siswa}
          opsi={[...STATUS_SISWA]}
          onUbah={(v) => ubahFilter('status_siswa', v)}
        />
        <PilihFilter
          label={t('analisis.filterStatusBeasiswa')}
          nilai={filter.status_beasiswa}
          opsi={statusBeasiswaOpsi}
          onUbah={(v) => ubahFilter('status_beasiswa', v)}
        />
        <PilihFilter
          label={t('analisis.filterJenjang')}
          nilai={filter.jenjang_pendidikan}
          opsi={jenjangOpsi}
          onUbah={(v) => ubahFilter('jenjang_pendidikan', v)}
        />
        <PilihFilter
          label={t('analisis.filterNegara')}
          nilai={filter.negara}
          opsi={negaraOpsi}
          onUbah={(v) => ubahFilter('negara', v)}
        />
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, mt: 1 }}>
        <Button
          onClick={() => setFilter(FILTER_AWAL)}
          disabled={kunciFilter(filter) === ''}
          sx={{
            textTransform: 'none',
            fontSize: 13,
            fontWeight: 600,
            color: PETA.muted,
            minHeight: 44,
            px: 1,
            '&:hover': { color: PETA.accentDark, bgcolor: PETA.accentSoft },
          }}
        >
          {t('analisis.reset')}
        </Button>
        {kunciFilter(filter) !== '' ? (
          <Typography sx={{ fontSize: 12.5, color: PETA.faint }}>
            {t('analisis.filterAktif')}
          </Typography>
        ) : null}
      </Box>

      <Box
        component="section"
        aria-label={t('analisis.angkaKunci')}
        sx={{
          mt: 2,
          display: 'grid',
          gap: 2,
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        }}
      >
        {analitikQuery.isLoading || !data ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={96} sx={{ borderRadius: `${PETA_RADIUS.card}px` }} />
          ))
        ) : (
          <>
            <Stat label={t('analisis.siswa')} nilai={angka.format(data.totalSiswa)} />
            <Stat label={t('analisis.beasiswa')} nilai={angka.format(data.totalBeasiswa)} />
            <Stat
              label={t('analisis.rerataIpk')}
              nilai={data.rerataIpk === null ? '—' : data.rerataIpk.toFixed(2)}
            />
            <Stat
              label={t('analisis.biaya')}
              nilai={formatUang(data.totalBiaya, data.mataUangBiaya ?? 'USD') ?? '—'}
              catatan={t('analisis.biayaCatatan', {
                nilai: formatUang(data.totalRealisasi, data.mataUangBiaya ?? 'USD') ?? '—',
              })}
            />
          </>
        )}
      </Box>

      {data ? (
        <Panel judul={t('analisis.wawasan')} catatan={t('analisis.wawasanCatatan')} mt={2.5}>
          <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
            {[
              topProvinsi
                ? t('analisis.wawasanProvinsi', {
                    nama: topProvinsi.provinsi,
                    jumlah: angka.format(topProvinsi.total),
                    porsi: totalProvinsi > 0 ? Math.round((topProvinsi.total / totalProvinsi) * 100) : 0,
                  })
                : null,
              topNegara
                ? t('analisis.wawasanNegara', {
                    nama: topNegara.negara,
                    jumlah: angka.format(topNegara.total),
                  })
                : null,
              topStatus
                ? t('analisis.wawasanStatus', {
                    nama: topStatus.status_siswa || t('analisis.tidakDiisi'),
                    jumlah: angka.format(topStatus.total),
                  })
                : null,
              topJenjang
                ? t('analisis.wawasanJenjang', {
                    nama: topJenjang.jenjang || t('analisis.tidakDiisi'),
                    jumlah: angka.format(topJenjang.total),
                  })
                : null,
            ]
              .filter((baris): baris is string => Boolean(baris))
              .map((baris) => (
                <Box component="li" key={baris} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                  <Box
                    aria-hidden="true"
                    sx={{ mt: '6px', width: 6, height: 6, borderRadius: '50%', bgcolor: PETA.accent, flexShrink: 0 }}
                  />
                  <Typography sx={{ fontSize: 13, lineHeight: 1.55, color: PETA.text }}>{baris}</Typography>
                </Box>
              ))}
          </Box>
        </Panel>
      ) : null}

      <Box
        sx={{
          mt: 2.5,
          display: 'grid',
          gap: 2.5,
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.35fr) minmax(0, 1fr)' },
          alignItems: 'start',
        }}
      >
        <Panel judul={t('analisis.sebaranProvinsi')} catatan={t('analisis.sebaranCatatan')}>
          {analitikQuery.isLoading || !data ? (
            <SkeletonBaris baris={6} />
          ) : data.perProvinsi.length === 0 ? (
            <Kosong teks={t('analisis.kosongProvinsi')} />
          ) : (
            <Box sx={{ display: 'grid', gap: 1 }}>
              {provinsiUrut.map((item, i) => {
                const aktif = filter.provinsi === item.provinsi;
                const porsi = maksProvinsi > 0 ? item.total / maksProvinsi : 0;
                const teratas = i === 0 && item.total > 0;
                return (
                  <Box
                    key={item.provinsi}
                    role="button"
                    tabIndex={0}
                    aria-label={t('analisis.bukaDetail', { nilai: item.provinsi })}
                    onClick={() => setDetail({ dimensi: 'provinsi', nilai: item.provinsi })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetail({ dimensi: 'provinsi', nilai: item.provinsi });
                      }
                    }}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '24px minmax(96px, 150px) minmax(0, 1fr) 44px',
                      gap: 1.5,
                      alignItems: 'center',
                      p: 0.75,
                      borderRadius: `${PETA_RADIUS.control}px`,
                      cursor: 'pointer',
                      outline: 'none',
                      transition: 'background-color 140ms ease',
                      '&:hover': { bgcolor: PETA.surfaceMuted },
                      '&:focus-visible': {
                        boxShadow: `inset 0 0 0 2px ${PETA.accent}`,
                      },
                    }}
                  >
                    <Typography
                      sx={{
                        ...PETA_NUMERIC,
                        fontSize: 11,
                        color: teratas ? PETA.accentDark : PETA.faint,
                        fontWeight: teratas ? 700 : 500,
                        textAlign: 'right',
                      }}
                      aria-label={t('analisis.peringkat')}
                    >
                      {i + 1}
                    </Typography>
                    <Box sx={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      <Typography
                        sx={{
                          fontSize: 13,
                          color: aktif ? PETA.accentDark : PETA.text,
                          fontWeight: aktif || teratas ? 700 : 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.provinsi}
                      </Typography>
                      {teratas ? (
                        <Box
                          component="span"
                          sx={{
                            flexShrink: 0,
                            fontSize: 9.5,
                            fontWeight: 700,
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            color: PETA.accentDark,
                            bgcolor: PETA.accentSoft,
                            borderRadius: '999px',
                            px: 0.875,
                            py: 0.25,
                          }}
                        >
                          {t('analisis.teratas')}
                        </Box>
                      ) : null}
                    </Box>
                    <Box
                      aria-hidden="true"
                      sx={{ height: 10, bgcolor: PETA.surfaceMuted, borderRadius: '999px', overflow: 'hidden' }}
                    >
                      <Box
                        sx={{
                          width: `${Math.max(4, porsi * 100)}%`,
                          height: '100%',
                          bgcolor: aktif ? PETA.accentDark : PETA_MAP_RAMP[3],
                          borderRadius: '999px',
                          transition: 'width 320ms cubic-bezier(0.22,1,0.36,1)',
                        }}
                      />
                    </Box>
                    <Typography
                      sx={{
                        ...PETA_NUMERIC,
                        fontSize: 13,
                        fontWeight: 600,
                        color: PETA.text,
                        textAlign: 'right',
                      }}
                    >
                      {angka.format(item.total)}
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          )}
        </Panel>

        <Panel judul={t('analisis.komposisi')} catatan={t('analisis.komposisiCatatan')}>
          {analitikQuery.isLoading || !data ? (
            <SkeletonBaris baris={4} />
          ) : data.perStatusSiswa.length === 0 ? (
            <Kosong teks={t('analisis.kosongStatus')} />
          ) : (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {data.perStatusSiswa.map((item, urutan) => {
                const total = data.perStatusSiswa.reduce((n, r) => n + r.total, 0);
                const porsi = total > 0 ? Math.round((item.total / total) * 100) : 0;
                return (
                  <Box
                    key={item.status_siswa}
                    role="button"
                    tabIndex={0}
                    aria-label={t('analisis.bukaDetail', {
                      nilai: item.status_siswa || t('analisis.tidakDiisi'),
                    })}
                    onClick={() =>
                      setDetail({
                        dimensi: 'status_siswa',
                        nilai: item.status_siswa || '(Tidak Diisi)',
                      })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetail({
                          dimensi: 'status_siswa',
                          nilai: item.status_siswa || '(Tidak Diisi)',
                        });
                      }
                    }}
                    sx={{
                      cursor: 'pointer',
                      borderRadius: `${PETA_RADIUS.control}px`,
                      px: 0.75,
                      py: 0.5,
                      mx: -0.75,
                      my: -0.5,
                      transition: 'background-color 140ms ease',
                      '&:hover': { bgcolor: PETA.accentSoft },
                      '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                      <Typography sx={{ fontSize: 13, color: PETA.text, fontWeight: 500 }}>
                        {item.status_siswa || t('analisis.tidakDiisi')}
                      </Typography>
                      <Typography sx={{ ...PETA_NUMERIC, fontSize: 13, fontWeight: 600 }}>
                        {angka.format(item.total)} · {porsi}%
                      </Typography>
                    </Box>
                    <Box
                      aria-hidden="true"
                      sx={{
                        mt: 0.5,
                        height: 8,
                        bgcolor: PETA.surfaceMuted,
                        borderRadius: '999px',
                        overflow: 'hidden',
                      }}
                    >
                      <Box
                        sx={{
                          width: `${porsi}%`,
                          height: '100%',
                          bgcolor: PETA_MAP_RAMP[Math.min(4, 2 + urutan)] ?? PETA.accent,
                        }}
                      />
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </Panel>

        <Panel judul={t('analisis.jenjang')} catatan={t('analisis.jenjangCatatan')}>
          {analitikQuery.isLoading || !data ? (
            <SkeletonBaris baris={4} />
          ) : data.perJenjang.length === 0 ? (
            <Kosong teks={t('analisis.kosongJenjang')} />
          ) : (
            <Box sx={{ display: 'grid', gap: 1 }}>
              {data.perJenjang.map((item) => (
                <Box
                  key={item.jenjang}
                  role="button"
                  tabIndex={0}
                  aria-label={t('analisis.bukaDetail', {
                    nilai: item.jenjang || t('analisis.tidakDiisi'),
                  })}
                  onClick={() =>
                    setDetail({ dimensi: 'jenjang', nilai: item.jenjang || '(Tidak Diisi)' })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetail({ dimensi: 'jenjang', nilai: item.jenjang || '(Tidak Diisi)' });
                    }
                  }}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '64px minmax(0, 1fr) 40px',
                    alignItems: 'center',
                    gap: 1.5,
                    cursor: 'pointer',
                    borderRadius: `${PETA_RADIUS.control}px`,
                    px: 0.75,
                    py: 0.5,
                    mx: -0.75,
                    my: -0.5,
                    transition: 'background-color 140ms ease',
                    '&:hover': { bgcolor: PETA.accentSoft },
                    '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
                  }}
                >
                  <Typography sx={{ fontSize: 13, color: PETA.text }}>
                    {item.jenjang || '—'}
                  </Typography>
                  <Box sx={{ height: 8, bgcolor: PETA.surfaceMuted, borderRadius: '999px' }}>
                    <Box
                      sx={{
                        width: `${Math.max(4, (item.total / maksJenjang) * 100)}%`,
                        height: '100%',
                        bgcolor: PETA_MAP_RAMP[3],
                        borderRadius: '999px',
                      }}
                    />
                  </Box>
                  <Typography sx={{ ...PETA_NUMERIC, fontSize: 13, textAlign: 'right' }}>
                    {angka.format(item.total)}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
        </Panel>

        <Panel judul={t('analisis.tren')} catatan={t('analisis.trenCatatan')}>
          {analitikQuery.isLoading || !data ? (
            <Skeleton variant="rounded" height={150} />
          ) : data.trenBulanan.length === 0 ? (
            <Kosong teks={t('analisis.kosongTren')} />
          ) : (
            <Tren data={data.trenBulanan} />
          )}
        </Panel>

        <Panel judul={t('analisis.negara')} catatan={t('analisis.negaraCatatan')}>
          {analitikQuery.isLoading || !data ? (
            <SkeletonBaris baris={3} />
          ) : data.perNegara.length === 0 ? (
            <Kosong teks={t('analisis.kosongNegara')} />
          ) : (
            <Box sx={{ display: 'grid', gap: 1 }}>
              {data.perNegara.slice(0, 6).map((item) => (
                <Box
                  key={item.negara}
                  role="button"
                  tabIndex={0}
                  aria-label={t('analisis.bukaDetail', {
                    nilai: item.negara || t('analisis.tidakDiisi'),
                  })}
                  onClick={() =>
                    setDetail({ dimensi: 'negara', nilai: item.negara || '(Tidak Diisi)' })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetail({ dimensi: 'negara', nilai: item.negara || '(Tidak Diisi)' });
                    }
                  }}
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 2,
                    cursor: 'pointer',
                    borderRadius: `${PETA_RADIUS.control}px`,
                    px: 0.75,
                    py: 0.5,
                    mx: -0.75,
                    my: -0.5,
                    transition: 'background-color 140ms ease',
                    '&:hover': { bgcolor: PETA.accentSoft },
                    '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
                  }}
                >
                  <Typography sx={{ fontSize: 13, color: PETA.text }}>
                    {item.negara || t('analisis.tidakDiisi')}
                  </Typography>
                  <Typography sx={{ ...PETA_NUMERIC, fontSize: 13, fontWeight: 600 }}>
                    {angka.format(item.total)}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
        </Panel>
      </Box>

      <Panel
        judul={t('analisis.rincianProvinsi')}
        catatan={t('analisis.rincianCatatan', { jumlah: angka.format(totalProvinsi) })}
        mt={2.5}
      >
        {data && data.perProvinsi.length > 0 ? (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
            <Button
              size="small"
              onClick={unduhProvinsiCsv}
              startIcon={<FileDownloadOutlinedIcon sx={{ fontSize: 17 }} />}
              sx={{ textTransform: 'none', fontSize: 12.5, minHeight: 40, color: PETA.accentDark }}
            >
              {t('analisis.unduhCsv')}
            </Button>
          </Box>
        ) : null}
        {analitikQuery.isLoading || !data ? (
          <SkeletonBaris baris={4} />
        ) : data.perProvinsi.length === 0 ? (
          <Kosong teks={t('analisis.kosongRincian')} />
        ) : (
          <Box sx={{ overflowX: 'auto', mx: { xs: -1, sm: 0 } }}>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', minWidth: 260 }}>
            <Box component="caption" sx={{ captionSide: 'top', textAlign: 'left', pb: 0.5 }}>
              <Typography sx={{ fontSize: 12, color: PETA.faint }}>
                {t('analisis.klikDetail')}
              </Typography>
            </Box>
            <Box component="thead">
              <Box component="tr">
                {[t('analisis.kolomProvinsi'), t('analisis.kolomBeasiswa'), t('analisis.kolomPorsi')].map((judul, i) => (
                  <Box
                    component="th"
                    key={judul}
                    scope="col"
                    sx={{
                      textAlign: i === 0 ? 'left' : 'right',
                      fontSize: 11.5,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: PETA.faint,
                      fontWeight: 600,
                      py: 1,
                      borderBottom: `1px solid ${PETA.border}`,
                    }}
                  >
                    {judul}
                  </Box>
                ))}
              </Box>
            </Box>
            <Box component="tbody">
              {data.perProvinsi.map((item) => (
                <Box component="tr" key={item.provinsi}>
                  <Box
                    component="td"
                    sx={{ py: 1, fontSize: 13, color: PETA.text, borderBottom: `1px solid ${PETA.border}` }}
                  >
                    {item.provinsi}
                  </Box>
                  <Box
                    component="td"
                    sx={{
                      ...PETA_NUMERIC,
                      py: 1,
                      fontSize: 13,
                      textAlign: 'right',
                      borderBottom: `1px solid ${PETA.border}`,
                    }}
                  >
                    <Box
                      component="button"
                      type="button"
                      onClick={() => setDetail({ dimensi: 'provinsi', nilai: item.provinsi })}
                      aria-label={t('analisis.bukaDetail', { nilai: item.provinsi })}
                      sx={SX_ANGKA_KLIK}
                    >
                      {angka.format(item.total)}
                    </Box>
                  </Box>
                  <Box
                    component="td"
                    sx={{
                      ...PETA_NUMERIC,
                      py: 1,
                      fontSize: 13,
                      textAlign: 'right',
                      color: PETA.muted,
                      borderBottom: `1px solid ${PETA.border}`,
                    }}
                  >
                    <Box
                      component="button"
                      type="button"
                      onClick={() => setDetail({ dimensi: 'provinsi', nilai: item.provinsi })}
                      aria-label={t('analisis.bukaDetail', { nilai: item.provinsi })}
                      sx={{ ...SX_ANGKA_KLIK, color: PETA.muted }}
                    >
                      {totalProvinsi > 0
                        ? `${Math.round((item.total / totalProvinsi) * 100)}%`
                        : '—'}
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
          </Box>
        )}
      </Panel>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2.5 }}>
        <Button
          component={Link}
          to={RUTE.sebaran}
          endIcon={<ArrowForwardOutlinedIcon sx={{ fontSize: 18 }} />}
          sx={{
            textTransform: 'none',
            fontSize: 13.5,
            fontWeight: 600,
            minHeight: 44,
            color: PETA.accentDark,
            '&:hover': { bgcolor: PETA.accentSoft },
          }}
        >
          Buka peta sebaran
        </Button>
        <Button
          component={Link}
          to={RUTE.siswaBaru}
          sx={{
            textTransform: 'none',
            fontSize: 13.5,
            fontWeight: 600,
            minHeight: 44,
            color: PETA.muted,
            '&:hover': { color: PETA.text, bgcolor: PETA.surfaceMuted },
          }}
        >
          Tambah data peserta
        </Button>
      </Box>

      <AnalisisDetailPanel
        target={detail}
        filter={filter}
        onClose={() => setDetail(null)}
        onTerapkanFilter={terapkanDimensi}
      />
    </Kerangka>
  );
}

function Kerangka({
  eyebrow,
  judul,
  catatan,
  children,
}: {
  eyebrow: string;
  judul: string;
  catatan?: string;
  children: ReactNode;
}) {
  return (
    <Box sx={{ maxWidth: 1160, mx: 'auto', px: { xs: 2, md: 3 }, py: { xs: 3, md: 4 } }}>
      <Typography
        sx={{
          fontSize: 11,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: PETA.accent,
          fontWeight: 700,
        }}
      >
        {eyebrow}
      </Typography>
      <Typography
        component="h1"
        sx={{
          fontFamily: PETA_DISPLAY_FONT,
          fontSize: { xs: 26, md: 34 },
          fontWeight: 600,
          letterSpacing: '-0.025em',
          lineHeight: 1.15,
          color: PETA.text,
          mt: 0.5,
          maxWidth: '30ch',
        }}
      >
        {judul}
      </Typography>
      {catatan ? (
        <Typography sx={{ fontSize: 14, color: PETA.muted, mt: 1, maxWidth: '68ch', lineHeight: 1.6 }}>
          {catatan}
        </Typography>
      ) : null}
      {children}
    </Box>
  );
}

function Panel({
  judul,
  catatan,
  children,
  mt,
}: {
  judul: string;
  catatan?: string;
  children: ReactNode;
  mt?: number;
}) {
  return (
    <Box
      component="section"
      sx={{
        mt,
        p: { xs: 2, md: 2.5 },
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: PETA_SHADOW.sm,
        minWidth: 0,
      }}
    >
      <Typography component="h2" sx={{ fontSize: 15, fontWeight: 600, color: PETA.text }}>
        {judul}
      </Typography>
      {catatan ? (
        <Typography sx={{ fontSize: 12.5, color: PETA.muted, mt: 0.25, mb: 1.5 }}>{catatan}</Typography>
      ) : null}
      {children}
    </Box>
  );
}

function Stat({ label, nilai, catatan }: { label: string; nilai: string; catatan?: string }) {
  return (
    <Box
      sx={{
        p: 2,
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
      }}
    >
      <Typography sx={{ fontSize: 11.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: PETA.faint, fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          ...PETA_NUMERIC,
          fontFamily: PETA_DISPLAY_FONT,
          fontSize: 26,
          fontWeight: 600,
          color: PETA.text,
          letterSpacing: '-0.02em',
          mt: 0.5,
        }}
      >
        {nilai}
      </Typography>
      {catatan ? (
        <Typography sx={{ fontSize: 12, color: PETA.muted, mt: 0.25 }}>{catatan}</Typography>
      ) : null}
    </Box>
  );
}

function PilihFilter({
  label,
  nilai,
  opsi,
  onUbah,
}: {
  label: string;
  nilai: string;
  opsi: string[];
  onUbah: (nilai: string) => void;
}) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={nilai}
      onChange={(e) => onUbah(e.target.value)}
      sx={{
        '& .MuiOutlinedInput-root': {
          borderRadius: `${PETA_RADIUS.control}px`,
          bgcolor: PETA.surface,
          fontSize: 13.5,
          '& fieldset': { borderColor: PETA.border },
          '&:hover fieldset': { borderColor: PETA.borderStrong },
          '&.Mui-focused fieldset': { borderColor: PETA.accent, borderWidth: 1.5 },
        },
        '& .MuiInputLabel-root': { fontSize: 13.5, color: PETA.muted },
      }}
    >
      <MenuItem value="">Semua</MenuItem>
      {opsi
        .filter(Boolean)
        .map((item) => (
          <MenuItem key={item} value={item}>
            {item}
          </MenuItem>
        ))}
    </TextField>
  );
}

function Kosong({ teks }: { teks: string }) {
  return (
    <Box sx={{ py: 2.5, display: 'flex', gap: 1, alignItems: 'center', color: PETA.muted }}>
      <InsightsOutlinedIcon sx={{ fontSize: 18, color: PETA.faint }} />
      <Typography sx={{ fontSize: 13 }}>{teks}</Typography>
    </Box>
  );
}

function SkeletonBaris({ baris }: { baris: number }) {
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      {Array.from({ length: baris }).map((_, i) => (
        <Skeleton key={i} variant="rounded" height={22} />
      ))}
    </Box>
  );
}

/** Grafik area sederhana — SVG, tanpa pustaka chart. */
function Tren({ data }: { data: { bulan: string; total: number }[] }) {
  const lebar = 320;
  const tinggi = 120;
  const pad = 6;
  const maks = Math.max(1, ...data.map((r) => r.total));
  const titik = data.map((r, i) => {
    const x = pad + (i / Math.max(1, data.length - 1)) * (lebar - pad * 2);
    const y = tinggi - pad - (r.total / maks) * (tinggi - pad * 2 - 12);
    return { x, y, ...r };
  });
  const garis = titik.map((t, i) => `${i === 0 ? 'M' : 'L'}${t.x.toFixed(1)},${t.y.toFixed(1)}`).join(' ');
  const area = `${garis} L${titik[titik.length - 1].x.toFixed(1)},${tinggi - pad} L${titik[0].x.toFixed(1)},${tinggi - pad} Z`;

  return (
    <Box>
      <Box
        component="svg"
        role="img"
        aria-label={`Tren beasiswa 12 bulan, tertinggi ${maks}`}
        viewBox={`0 0 ${lebar} ${tinggi}`}
        sx={{ width: '100%', height: 'auto', display: 'block' }}
      >
        <defs>
          <linearGradient id="tren-analisis" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PETA.accent} stopOpacity="0.22" />
            <stop offset="100%" stopColor={PETA.accent} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#tren-analisis)" />
        <path d={garis} fill="none" stroke={PETA.accent} strokeWidth="1.8" strokeLinejoin="round" />
        {titik.map((t) => (
          <circle key={t.bulan} cx={t.x} cy={t.y} r="2.4" fill={PETA.accentDark} />
        ))}
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
        <Typography sx={{ fontSize: 11.5, color: PETA.faint }}>{data[0]?.bulan}</Typography>
        <Typography sx={{ fontSize: 11.5, color: PETA.faint }}>
          {data[data.length - 1]?.bulan}
        </Typography>
      </Box>
    </Box>
  );
}

export default AnalysisPage;
