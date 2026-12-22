import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Menu,
  MenuItem,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { apiGet } from '../../../api/client';
import { useI18n } from '../../../i18n/I18nProvider';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../../theme/modernTokens';
import { unduhCsv, unduhPdf } from '../../../lib/unduh';
import {
  FILTER_AWAL,
  kunciFilterDemografi,
  type DashboardDemografi,
  type FilterDemografi,
} from './demografiData';
import { DashboardHeader } from './DashboardHeader';
import { KpiRingkasan } from './KpiRingkasan';
import { FilterBarAnalisis } from './FilterBarAnalisis';
import { FilterChips } from './FilterChips';
import { PetaNegara } from './PetaNegara';
import { PetaKabkota } from './PetaKabkota';
import { PanelJenjang } from './PanelJenjang';
import { PanelGender } from './PanelGender';
import { PanelWilayah } from './PanelWilayah';
import { PanelIpk } from './PanelIpk';
import { PanelKeberlanjutan } from './PanelKeberlanjutan';
import {
  buatPdfDemografi,
  susunBarisCsvDemografi,
} from './laporanDemografi';

/**
 * Halaman "Dashboard Analisis & Demografi" (R25).
 *
 * Alurnya: SATU request ke `/api/dashboard/analytics/demografi` menghasilkan
 * seluruh angka di halaman ini. Tidak ada permintaan per-panel yang saling
 * balok, jadi angka antar-panel pasti konsisten.
 *
 * Batas akses ditegakkan di server (row-scope). UI hanya menampilkan apa
 * yang server kirimkan — tak ada angka yang dihitung ulang di client.
 */

/**
 * Format angka — locale mengikuti bahasa aktif, supaya label export dan
 * angka di layar sama jenisnya.
 */
function pemformat(bahasa: 'id' | 'en'): (nilai: number) => string {
  return new Intl.NumberFormat(bahasa === 'en' ? 'en-US' : 'id-ID').format;
}

export function DashboardAnalisisPage() {
  const { t, bahasa } = useI18n();
  const [filter, setFilter] = useState<FilterDemografi>(FILTER_AWAL);
  /** Nilai pencarian header — menyaring baris ringkasan, bukan angka server. */
  const [cari, setCari] = useState('');
  /** Anchor menu ekspor. */
  const [anchorEkspor, setAnchorEkspor] = useState<HTMLElement | null>(null);
  /** Status proses ekspor. */
  const [sibukEkspor, setSibukEkspor] = useState(false);

  const query = useQuery({
    queryKey: ['dashboard-demografi', filter],
    queryFn: async () => {
      const kunci = kunciFilterDemografi(filter);
      const respons = await apiGet<DashboardDemografi>(
        `/api/dashboard/analytics/demografi${kunci ? `?${kunci}` : ''}`,
      );
      return respons.data;
    },
  });

  const data = query.data;
  const format = useMemo(() => pemformat(bahasa), [bahasa]);

  /** Apakah ada filter aktif (menentukan status tombol reset). */
  const adaFilter = useMemo(
    () => Object.values(filter).some((nilai) => nilai !== undefined && nilai !== ''),
    [filter],
  );

  /**
   * Pasang/lepas satu dimensi filter dari klik panel (drill-down).
   *
   * Aturan:
   * - Memilih provinsi baru mengosongkan kab/kota (kab/kota lama bisa jadi
   *   di luar provinsi baru ⇒ filter yang selalu 0 baris).
   * - `nilai` undefined = lepas dimensi itu (klik ulang pada item yang aktif).
   */
  const saring = useCallback(
    (kunci: keyof FilterDemografi, nilai: string | number | undefined) => {
      setFilter((lama) => {
        const baru: FilterDemografi = { ...lama, [kunci]: nilai as never };
        if (kunci === 'provinsi' && nilai !== lama.provinsi) baru.kabkota = undefined;
        if (nilai === undefined) delete baru[kunci];
        return baru;
      });
    },
    [],
  );

  /** Hapus satu dimensi filter dari chip. */
  const hapusFilter = useCallback((kunci: keyof FilterDemografi) => {
    setFilter((lama) => {
      const baru = { ...lama };
      delete baru[kunci];
      // Kab/kota bergantung pada provinsi — kalau provinsi dilepas, ikut lepas.
      if (kunci === 'provinsi') delete baru.kabkota;
      return baru;
    });
  }, []);

  /**
   * Baris ringkasan yang cocok pencarian — dipakai peta (daftar negara &
   * kab/kota). Pencarian hanya menyaring DAFTAR, bukan angka server.
   */
  const daftarNegaraTersaring = useMemo(() => {
    if (!data) return [];
    const needle = cari.trim().toLowerCase();
    if (!needle) return data.petaNegara.daftar;
    return data.petaNegara.daftar.filter((item) =>
      item.nama.toLowerCase().includes(needle),
    );
  }, [data, cari]);

  const daftarKabkotaTersaring = useMemo(() => {
    if (!data) return [];
    const needle = cari.trim().toLowerCase();
    if (!needle) return data.petaKabkota.daftar;
    return data.petaKabkota.daftar.filter(
      (item) =>
        item.nama.toLowerCase().includes(needle) ||
        item.provinsi.toLowerCase().includes(needle),
    );
  }, [data, cari]);

  /** Jumlah baris yang cocok pencarian (untuk catatan header). */
  const jumlahCari = useMemo(
    () => daftarNegaraTersaring.length + daftarKabkotaTersaring.length,
    [daftarNegaraTersaring, daftarKabkotaTersaring],
  );

  /** Unduh PDF laporan demografi (label ikut bahasa aktif). */
  const unduhPdfLaporan = () => {
    if (!data) return;
    setSibukEkspor(true);
    try {
      const byte = buatPdfDemografi(data, t);
      const nama = `${t('demografi.export.namaFile', {
        waktu: new Date().toISOString().slice(0, 10),
      })}.pdf`;
      unduhPdf(nama, byte);
    } finally {
      setSibukEkspor(false);
      setAnchorEkspor(null);
    }
  };

  /** Unduh CSV semua dimensi di-stack (kolom `bagian,label,total,persen`). */
  const unduhCsvLaporan = () => {
    if (!data) return;
    setSibukEkspor(true);
    try {
      const kepala = [
        t('demografi.export.csvKepalaBagian'),
        t('demografi.export.csvKepalaLabel'),
        t('demografi.export.csvKepalaTotal'),
        t('demografi.export.csvKepalaPersen'),
      ];
      const baris = susunBarisCsvDemografi(data, t);
      const nama = `${t('demografi.export.namaFile', {
        waktu: new Date().toISOString().slice(0, 10),
      })}.csv`;
      unduhCsv(nama, kepala, baris);
    } finally {
      setSibukEkspor(false);
      setAnchorEkspor(null);
    }
  };

  return (
    <Box
      sx={{
        background: MODERN.canvas,
        minHeight: '100%',
        p: { xs: 2, md: 3 },
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {/* Header halaman (di dalam halaman, bukan shell) */}
      <DashboardHeader cari={cari} onCari={setCari}>
        {cari.trim() !== '' ? (
          <Box sx={{ mt: '8px' }}>
            <Typography sx={{ fontSize: 13, color: MODERN.textMuted }}>
              {jumlahCari > 0
                ? t('demografi.header.hasilCari', {
                    jumlah: format(jumlahCari),
                    cari: cari.trim(),
                  })
                : t('demografi.header.hasilCariKosong', { cari: cari.trim() })}
            </Typography>
          </Box>
        ) : null}
      </DashboardHeader>

      {query.isError ? (
        <Alert severity="error" sx={{ mb: '16px' }}>
          {t('demografi.gagalMuat')}
        </Alert>
      ) : null}

      {/* Baris filter */}
      {data ? (
        <Box sx={{ mb: '16px' }}>
          <FilterBarAnalisis
            filter={filter}
            opsi={data.opsi}
            onUbah={setFilter}
            onReset={() => setFilter(FILTER_AWAL)}
            onUnduh={(event) => setAnchorEkspor(event.currentTarget)}
            t={t}
            adaFilter={adaFilter}
            sibuk={query.isFetching || sibukEkspor}
          />
        </Box>
      ) : (
        <Skeleton
          variant="rounded"
          height={116}
          sx={{ mb: '16px', borderRadius: `${MODERN_RADIUS.card}px` }}
        />
      )}

      {/* Chip filter aktif — jalur drill-up dari klik panel */}
      {data && adaFilter ? (
        <Box sx={{ mb: '16px' }}>
          <FilterChips
            filter={filter}
            onHapus={hapusFilter}
            onHapusSemua={() => setFilter(FILTER_AWAL)}
            t={t}
          />
        </Box>
      ) : null}

      {/* Menu ekspor PDF/CSV */}
      <Menu
        anchorEl={anchorEkspor}
        open={Boolean(anchorEkspor)}
        onClose={() => setAnchorEkspor(null)}
      >
        <MenuItem onClick={unduhPdfLaporan} disabled={!data || sibukEkspor}>
          {t('demografi.export.pdf')}
        </MenuItem>
        <MenuItem onClick={unduhCsvLaporan} disabled={!data || sibukEkspor}>
          {t('demografi.export.csv')}
        </MenuItem>
      </Menu>

      {/* KPI */}
      {data ? (
        <Box sx={{ mb: '16px' }}>
          <KpiRingkasan
            kpi={data.kpi}
            t={t}
            format={format}
            filter={filter}
            onSaring={saring}
          />
        </Box>
      ) : (
        <Skeleton
          variant="rounded"
          height={104}
          sx={{ mb: '16px', borderRadius: `${MODERN_RADIUS.card}px` }}
        />
      )}

      {/* Peta: dunia + Indonesia */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: '16px',
          mb: '16px',
        }}
      >
        {data ? (
          <>
            <PetaNegara
              daftar={daftarNegaraTersaring}
              t={t}
              format={format}
              filter={filter}
              onSaring={saring}
            />
            <PetaKabkota
              daftar={daftarKabkotaTersaring}
              t={t}
              format={format}
              filter={filter}
              onSaring={saring}
            />
          </>
        ) : (
          <>
            <Skeleton
              variant="rounded"
              height={420}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
            <Skeleton
              variant="rounded"
              height={420}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
          </>
        )}
      </Box>

      {/* Panel demografi: jenjang, gender, provinsi */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
          gap: '16px',
          mb: '16px',
        }}
      >
        {data ? (
          <>
            <PanelJenjang
              judul={t('demografi.jenjang.judul')}
              catatan={t('demografi.jenjang.catatan')}
              daftar={data.perJenjang}
              kosong={t('demografi.kosong')}
              t={t}
              format={format}
              filter={filter}
              onSaring={saring}
            />
            <PanelGender
              judul={t('demografi.gender.judul')}
              catatan={t('demografi.gender.catatan')}
              daftar={data.perGender}
              kosong={t('demografi.kosong')}
              t={t}
              format={format}
              filter={filter}
              onSaring={saring}
            />
            <PanelWilayah
              judul={t('demografi.provinsi.judul')}
              catatan={t('demografi.provinsi.catatan')}
              provinsi={data.perProvinsi}
              kabkota={data.petaKabkota.daftar}
              kosong={t('demografi.kosong')}
              t={t}
              filter={filter}
              onSaring={saring}
            />
          </>
        ) : (
          <>
            <Skeleton
              variant="rounded"
              height={280}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
            <Skeleton
              variant="rounded"
              height={280}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
            <Skeleton
              variant="rounded"
              height={280}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
          </>
        )}
      </Box>

      {/* Panel akademik & keberlanjutan */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: '16px',
        }}
      >
        {data ? (
          <>
            <PanelIpk ipk={data.ipk} t={t} format={format} />
            <PanelKeberlanjutan
              keberlanjutan={data.keberlanjutan}
              t={t}
              format={format}
            />
          </>
        ) : (
          <>
            <Skeleton
              variant="rounded"
              height={340}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
            <Skeleton
              variant="rounded"
              height={340}
              sx={{ borderRadius: `${MODERN_RADIUS.card}px` }}
            />
          </>
        )}
      </Box>

      {/* Catatan satuan */}
      {data ? (
        <Box
          sx={{
            mt: '20px',
            p: '16px',
            background: MODERN.surface,
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN_RADIUS.card}px`,
            boxShadow: MODERN_SHADOW.sm,
          }}
        >
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: MODERN.text }}>
            {t('demografi.satuan.judul')}
          </Typography>
          <Stack spacing="4px" sx={{ mt: '6px' }}>
            <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
              {t('demografi.satuan.penerima', {
                peserta: format(data.kpi.penerimaBeasiswa),
                baris: format(data.kpi.barisBeasiswa),
              })}
            </Typography>
            <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
              {t('demografi.satuan.baris')}
            </Typography>
            <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
              {t('demografi.satuan.gender')}
            </Typography>
          </Stack>
        </Box>
      ) : null}
    </Box>
  );
}
