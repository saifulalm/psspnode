import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Snackbar } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { FilterBar, type FilterField } from '../../components/modern/FilterBar';
import { ModernTable, type ModernColumn } from '../../components/modern/ModernTable';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernJenjangChip } from '../../components/modern/ModernJenjangChip';
import { ModernStatusTabs } from '../../components/modern/ModernStatusTabs';
import { LegacyActionMenu } from '../../components/LegacyActionMenu';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../auth/AuthContext';
import { apiDelete, apiGet, apiPatch, apiPost, apiUpload } from '../../api/client';
import { MODERN, MODERN_GRADIENT } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';
import { STATUS_PEMBAYARAN } from './pembayaran.schema';
import { PembayaranDetailDrawer } from './PembayaranDetailDrawer';
import { PembayaranFormModal } from './PembayaranFormModal';
import type { PembayaranUploadKey } from './PembayaranUploadField';
import { unduhPdf } from '../../lib/unduh';
import {
  buatPdfInvoice,
  buatPdfRekapInvoice,
  namaBerkasInvoice,
  namaBerkasRekap,
  type BarisInvoicePdf,
  type RincianInvoicePdf,
} from './invoicePdf';

/** Unggah berkas yang dipilih setelah baris pembayaran tersimpan. */
async function unggahBerkasPembayaran(
  pembayaranId: number,
  files: Record<PembayaranUploadKey, File | null>,
): Promise<void> {
  const urutan: PembayaranUploadKey[] = ['invoice', 'transcript', 'bukti'];
  for (const field of urutan) {
    const file = files[field];
    if (!file) continue;
    const formData = new FormData();
    formData.append('file', file);
    await apiUpload(`/api/uploads/pembayaran/${pembayaranId}/${field}`, formData);
  }
}

/**
 * Halaman "Invoice & Transkrip" — redesign R13.
 *
 * Halaman ini **BARU** di Node: legacy punya modul `pembayaran` dengan
 * tabel yang sama, tapi Node belum punya endpoint-nya — menu sidebar
 * "Invoice & Transkrip" berakhir di catch-all (redirect ke dashboard).
 *
 * Yang dibuat di sini:
 * - daftar invoice & transkrip dengan filter kustom (search, status,
 *   tahun akademik, semester, provinsi),
 * - tab status cepat (Belum/Siap/Sudah Dibayar) — padanan modern dari 3
 *   sub-halaman legacy,
 * - KPI strip (total, sudah dibayar, belum dibayar, total nominal),
 * - detail drawer per baris,
 * - tambah / edit / hapus (soft delete).
 *
 * Filter `provinsi` sengaja TIDAK lewat kolom snapshot `pembayaran.Provinsi`
 * — data itu bisa stale. Server sudah meneruskan filter ini lewat relasi
 * `siswa` (lihat `relationFilters` di `pembayaran.service.ts`).
 */

/** Bentuk baris pembayaran dari API. */
export interface PembayaranRow {
  id: number;
  siswa_id: number;
  tahun_akademik: number | null;
  semester: string | null;
  /** Jenjang studi invoice/transkrip ini (S1, S2, D3, Profesi, ...). */
  jenjang: string | null;
  nama_siswa: string | null;
  provinsi: string | null;
  /**
   * Snapshot kab/kota.
   *
   * Kolom ini TIDAK ADA di tabel `pembayaran` — nilainya hanya tersedia
   * lewat relasi `siswa.kabkota`. Field ini di sini supaya renderer bisa
   * fallback ke relasi (sama seperti kolom `kabkota` di halaman Beasiswa).
   */
  kabkota: string | null;
  transcript_link: string | null;
  tanggal_rilis_transcript: string | null;
  invoice_link: string | null;
  tanggal_rilis_invoice: string | null;
  total_invoice: number | null;
  keterangan_invoice: string | null;
  tanggal_pembayaran: string | null;
  bukti_pembayaran: string | null;
  status_pembayaran: string | null;
  aktif_record: boolean;
  dientry_oleh: string | null;
  /** Relasi siswa — sumber NIK, kab/kota, kontak. */
  siswa?: {
    id?: number;
    nama: string | null;
    provinsi: string | null;
    kabkota: string | null;
    nik?: string | null;
    email?: string | null;
    notelp?: string | null;
    jkelamin?: string | null;
  } | null;
}

/** Bentuk opsi dropdown dari `GET /api/pembayaran/options`. */
export interface PembayaranOptions {
  tahun_akademik: string[];
  semester: string[];
  jenjang: string[];
  provinsi: string[];
  kabkota: string[];
}

/**
 * Format nominal invoice untuk tampilan.
 *
 * @param nilai Nominal mentah.
 */
function formatNominal(nilai: number | null | undefined): string {
  if (nilai === null || nilai === undefined) return '—';
  const angka = Number(nilai);
  if (Number.isNaN(angka)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(angka);
}

/**
 * Format tanggal `YYYY-MM-DD` (atau ISO) menjadi `DD MMM YYYY`.
 *
 * @param nilai Tanggal mentah.
 */
function formatTanggal(nilai: string | null | undefined): string {
  if (!nilai) return '—';
  const parsed = new Date(nilai);
  if (Number.isNaN(parsed.getTime())) return nilai;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Nama berkas dari path relatif (atau URL absolut legacy).
 *
 * @param nilai Path / URL berkas.
 */
function namaBerkas(nilai: string | null | undefined): string {
  if (!nilai) return '—';
  const potong = nilai.split('/').pop() ?? nilai;
  return potong.length > 0 ? potong : '—';
}

/** Halaman list Pembayaran. */
export function PembayaranListPage() {
  const { can } = useAuth();
  const { t, bahasa } = useI18n();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [tahunAkademik, setTahunAkademik] = useState('');
  const [semester, setSemester] = useState('');
  const [jenjang, setJenjang] = useState('');
  const [provinsi, setProvinsi] = useState('');
  const [page, setPage] = useState(1);
  // Legacy memakai `MAX_RECORD_COUNT` = 100 baris per halaman.
  const [limit, setLimit] = useState(100);
  const [sortField, setSortField] = useState<string | null>('tahun_akademik');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Id baris yang drawer detailnya terbuka.
  const [detailId, setDetailId] = useState<number | null>(null);
  // Form tambah / edit.
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editValues, setEditValues] = useState<Record<string, unknown> | null>(null);
  // Target soft delete.
  const [hapusTarget, setHapusTarget] = useState<PembayaranRow | null>(null);
  // Id baris yang sedang diunduh (menyorot aksi tersebut).
  const [unduhId, setUnduhId] = useState<number | null>(null);
  // Status unduh gabungan.
  const [unduhSemua, setUnduhSemua] = useState(false);
  // Pesan galat unduh (snackbar).
  const [galatUnduh, setGalatUnduh] = useState<string | null>(null);

  /**
   * Opsi dropdown.
   *
   * Diambil dari `GET /api/pembayaran/options` — sumber **tak terfilter**
   * supaya daftar opsi tak menyusut jadi satu nilai saat filter aktif.
   */
  const optionsQuery = useQuery({
    queryKey: ['pembayaran-options'],
    queryFn: async () => {
      const response = await apiGet<PembayaranOptions>('/api/pembayaran/options');
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const listQuery = useQuery({
    queryKey: [
      'pembayaran',
      { search, status, tahunAkademik, semester, jenjang, provinsi, page, limit, sortField, sortDirection },
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      params.set('orderby', sortField ?? 'tahun_akademik');
      params.set('ordertype', sortDirection);

      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status_pembayaran_exact', status);
      if (tahunAkademik) params.set('tahun_akademik', tahunAkademik);
      if (semester) params.set('semester', semester);
      if (jenjang) params.set('jenjang', jenjang);
      if (provinsi) params.set('provinsi', provinsi);

      const response = await apiGet<PembayaranRow[]>('/api/pembayaran?' + params.toString());
      return {
        rows: response.data ?? [],
        meta: response.meta ?? { total: 0, page, limit, pages: 1 },
      };
    },
  });

  /** Mutasi tambah. */
  const simpanBaru = useMutation({
    mutationFn: async ({
      values,
      files,
    }: {
      values: Record<string, unknown>;
      files: Record<PembayaranUploadKey, File | null>;
    }) => {
      const respons = await apiPost<{ id: number | string }>('/api/pembayaran', values);
      await unggahBerkasPembayaran(Number(respons.data.id), files);
    },
    onSuccess: async () => {
      setFormOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['pembayaran'] });
    },
  });

  /** Mutasi edit. */
  const simpanEdit = useMutation({
    mutationFn: async ({
      values,
      files,
    }: {
      values: Record<string, unknown>;
      files: Record<PembayaranUploadKey, File | null>;
    }) => {
      if (editId === null) throw new Error('Baris yang diedit tidak diketahui');
      await apiPatch(`/api/pembayaran/${editId}`, values);
      await unggahBerkasPembayaran(editId, files);
    },
    onSuccess: async () => {
      setEditId(null);
      setEditValues(null);
      await queryClient.invalidateQueries({ queryKey: ['pembayaran'] });
    },
  });

  /** Mutasi soft delete. */
  const hapusBaris = useMutation({
    mutationFn: async (id: number) => {
      await apiDelete(`/api/pembayaran/${id}`);
    },
    onSuccess: async () => {
      setHapusTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['pembayaran'] });
    },
  });

  const baris = listQuery.data?.rows ?? [];
  const total = listQuery.data?.meta.total ?? 0;

  /**
   * Ambil rincian invoice untuk beberapa id.
   *
   * Permintaan berjalan paralel dengan batas 6 agar tak membanjiri
   * server saat "Unduh Semua" untuk banyak baris. Baris yang gagal
   * diambil DILEWATI — PDF tetap dibuat dengan bagian rincian kosong,
   * bukan gagal seluruhnya.
   */
  const ambilRincian = useCallback(
    async (ids: number[]): Promise<Map<number, RincianInvoicePdf>> => {
      const peta = new Map<number, RincianInvoicePdf>();
      const BATCH = 6;
      for (let i = 0; i < ids.length; i += BATCH) {
        const potongan = ids.slice(i, i + BATCH);
        const hasil = await Promise.all(
          potongan.map(async (id) => {
            try {
              const response = await apiGet<RincianInvoicePdf>(`/api/pembayaran/${id}/rincian`);
              return [id, response.data] as const;
            } catch {
              // Rincian tak terbaca / endpoint gagal — biarkan PDF tetap
              // dibuat dengan penanda "Tidak terbaca".
              return null;
            }
          }),
        );
        for (const item of hasil) {
          if (item) peta.set(item[0], item[1]);
        }
      }
      return peta;
    },
    [],
  );

  /**
   * Unduh PDF satu invoice.
   *
   * Rincian diambil dari API invoice (angka asli di dalam PDF), lalu
   * seluruh label mengikuti bahasa aktif.
   */
  const unduhSatu = useCallback(
    async (baris: PembayaranRow) => {
      setUnduhId(baris.id);
      try {
        const rincian = await ambilRincian([baris.id]);
        const byte = buatPdfInvoice(
          baris as unknown as BarisInvoicePdf,
          rincian.get(baris.id),
          t,
          bahasa,
        );
        const nama = namaBerkasInvoice(baris.id, baris.nama_siswa ?? baris.siswa?.nama, bahasa);
        unduhPdf(nama, byte);
      } catch (galat) {
        setGalatUnduh(galat instanceof Error ? galat.message : t('bayar.pdf.gagalUnduh'));
      } finally {
        setUnduhId(null);
      }
    },
    [ambilRincian, bahasa, t],
  );

  /**
   * Ringkasan filter aktif untuk ditulis di meta PDF rekap.
   *
   * Menghasilkan kalimat pendek seperti "Status: Sudah Dibayar ·
   * Provinsi: Papua" — atau "Tanpa filter" bila tak ada filter aktif.
   */
  const deskripsiFilter = useCallback((): string => {
    const bagian: string[] = [];
    if (status) bagian.push(`${t('bayar.pdf.filterStatus')}: ${status}`);
    if (tahunAkademik) bagian.push(`${t('bayar.pdf.filterTahun')}: ${tahunAkademik}`);
    if (semester) bagian.push(`${t('bayar.pdf.filterSemester')}: ${semester}`);
    if (jenjang) bagian.push(`${t('bayar.pdf.filterJenjang')}: ${jenjang}`);
    if (provinsi) bagian.push(`${t('bayar.pdf.filterProvinsi')}: ${provinsi}`);
    if (search.trim()) bagian.push(`${t('bayar.pdf.filterCari')}: ${search.trim()}`);
    return bagian.length > 0 ? bagian.join(' · ') : t('bayar.pdf.tanpaFilter');
  }, [status, tahunAkademik, semester, jenjang, provinsi, search, t]);

  /**
   * Unduh PDF gabungan seluruh baris yang sedang termuat.
   *
   * Cakupannya = baris di halaman ini dengan filter aktif (bukan
   * seluruh tabel) — seperti KPI di halaman, nilainya berdiri pada
   * tampilan yang sedang dibuka.
   */
  const unduhRekap = useCallback(async () => {
    if (baris.length === 0) return;
    setUnduhSemua(true);
    try {
      const rincian = await ambilRincian(baris.map((b) => b.id));
      const konteks = {
        filter: deskripsiFilter(),
        waktu: new Intl.DateTimeFormat(bahasa === 'en' ? 'en-GB' : 'id-ID', {
          dateStyle: 'long',
          timeStyle: 'short',
        }).format(new Date()),
      };
      const byte = buatPdfRekapInvoice(
        baris as unknown as BarisInvoicePdf[],
        rincian,
        t,
        bahasa,
        konteks,
      );
      unduhPdf(namaBerkasRekap(baris.length, bahasa), byte);
    } catch (galat) {
      setGalatUnduh(galat instanceof Error ? galat.message : t('bayar.pdf.gagalUnduh'));
    } finally {
      setUnduhSemua(false);
    }
  }, [ambilRincian, baris, bahasa, t]);

  const kolom = useMemo<ModernColumn<PembayaranRow>[]>(
    () => [
      {
        field: 'nama_siswa',
        header: 'Nama Siswa',
        sortable: true,
        render: (row) => row.nama_siswa ?? row.siswa?.nama ?? '—',
      },
      {
        field: 'tahun_akademik',
        header: 'Th. Akademik',
        sortable: true,
        render: (row) => (row.tahun_akademik ? String(row.tahun_akademik) : '—'),
      },
      { field: 'semester', header: 'Semester', sortable: true },
      {
        field: 'jenjang',
        header: 'Jenjang',
        sortable: true,
        render: (row) => <ModernJenjangChip value={row.jenjang} withDegree />,
      },
      {
        field: 'provinsi',
        header: 'Provinsi',
        sortable: true,
        render: (row) => row.provinsi ?? row.siswa?.provinsi ?? '—',
      },
      {
        // Kolom `kabkota` TIDAK ADA di tabel `pembayaran` — nilainya hanya
        // tersedia lewat relasi `siswa.kabkota`. Sama seperti halaman
        // Beasiswa (R11), kolom ini fallback ke relasi.
        field: 'kabkota',
        header: 'Kab/Kota',
        render: (row) => row.kabkota ?? row.siswa?.kabkota ?? '—',
      },
      {
        field: 'status_pembayaran',
        header: 'Status',
        sortable: true,
        render: (row) => <ModernStatusChip value={row.status_pembayaran} />,
      },
      {
        field: 'total_invoice',
        header: 'Total Invoice',
        sortable: true,
        render: (row) => formatNominal(row.total_invoice),
      },
      {
        field: 'tanggal_rilis_invoice',
        header: 'Rilis Invoice',
        sortable: true,
        render: (row) => formatTanggal(row.tanggal_rilis_invoice),
      },
      {
        field: 'tanggal_rilis_transcript',
        header: 'Rilis Transkrip',
        sortable: true,
        render: (row) => formatTanggal(row.tanggal_rilis_transcript),
      },
      {
        field: 'dokumen',
        header: 'Dokumen',
        render: (row) =>
          row.invoice_link || row.transcript_link ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span
                className="material-icons"
                aria-hidden="true"
                style={{ fontSize: 15, color: MODERN.primary }}
              >
                attachment
              </span>
              <span>{namaBerkas(row.invoice_link ?? row.transcript_link)}</span>
            </Box>
          ) : (
            '—'
          ),
      },
    ],
    [],
  );

  /**
   * KPI dihitung dari baris yang DIMUAT (bukan seluruh tabel).
   *
   * Ini bukan agregat server — nilainya berdiri pada halaman yang sedang
   * dibuka. Caption ditulis eksplisit ("pada halaman ini") supaya angka
   * tak menyesatkan.
   */
  const kpi = useMemo(() => {
    const sudah = baris.filter((row) => row.status_pembayaran === 'Sudah Dibayar').length;
    const belum = baris.filter((row) => row.status_pembayaran === 'Belum Dibayar').length;
    const nominal = baris.reduce((totalRow, row) => totalRow + (row.total_invoice ?? 0), 0);
    return { sudah, belum, nominal, count: baris.length };
  }, [baris]);

  const filterValue = useMemo(
    () => ({
      search,
      status_pembayaran: status,
      tahun_akademik: tahunAkademik,
      semester,
      jenjang,
      provinsi,
    }),
    [search, status, tahunAkademik, semester, jenjang, provinsi],
  );

  const fields = useMemo<FilterField[]>(
    () => [
      { name: 'search', label: 'Search', placeholder: 'Cari nama, keterangan…', minWidth: 240 },
      {
        name: 'status_pembayaran',
        label: 'Status Pembayaran',
        options: [...STATUS_PEMBAYARAN],
        minWidth: 180,
      },
      {
        name: 'tahun_akademik',
        label: 'Tahun Akademik',
        options: optionsQuery.data?.tahun_akademik ?? [],
        minWidth: 170,
      },
      {
        name: 'semester',
        label: 'Semester',
        options: optionsQuery.data?.semester ?? [],
        minWidth: 150,
      },
      {
        name: 'jenjang',
        label: 'Jenjang',
        options: optionsQuery.data?.jenjang ?? [],
        minWidth: 160,
      },
      {
        name: 'provinsi',
        label: 'Provinsi',
        options: optionsQuery.data?.provinsi ?? [],
        minWidth: 170,
      },
    ],
    [optionsQuery.data],
  );

  /** Handler perubahan filter — reset halaman ke 1. */
  function ubahFilter(name: string, nilai: string) {
    if (name === 'search') setSearch(nilai);
    if (name === 'status_pembayaran') setStatus(nilai);
    if (name === 'tahun_akademik') setTahunAkademik(nilai);
    if (name === 'semester') setSemester(nilai);
    if (name === 'jenjang') setJenjang(nilai);
    if (name === 'provinsi') setProvinsi(nilai);
    setPage(1);
  }

  /** Reset semua filter. */
  function resetFilter() {
    setSearch('');
    setStatus('');
    setTahunAkademik('');
    setSemester('');
    setJenjang('');
    setProvinsi('');
    setPage(1);
  }

  return (
    <ModernPage>
      <ModernPageHeader
        title="Invoice & Transkrip"
        subtitle="Rincian invoice dan dokumen transkrip peserta beasiswa"
        actions={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="outlined"
              disableElevation
              disabled={unduhSemua || baris.length === 0}
              onClick={() => void unduhRekap()}
              startIcon={
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                  file_download
                </span>
              }
              sx={{
                borderColor: MODERN.border,
                color: MODERN.text,
                px: '14px',
              }}
            >
              {unduhSemua ? t('bayar.pdf.menyusun') : t('bayar.pdf.unduhSemua', { total: baris.length })}
            </Button>
            {can('pembayaran', 'add') ? (
              <Button
                type="button"
                variant="contained"
                disableElevation
                onClick={() => {
                  setEditId(null);
                  setEditValues(null);
                  setFormOpen(true);
                }}
                startIcon={
                  <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                    add
                  </span>
                }
                sx={{
                  background: MODERN.primary,
                  '&:hover': { background: MODERN.primaryDark },
                  px: '14px',
                }}
              >
                Tambah
              </Button>
            ) : null}
          </Box>
        }
      />

      {/* KPI strip — ringkasan data pada halaman yang sedang dibuka. */}
      <Box
        data-testid="pembayaran-kpi"
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '12px',
          mb: '16px',
        }}
      >
        <ModernStatCard
          label={t('bayar.kpiTotal')}
          value={String(kpi.count)}
          icon="receipt"
          caption={t('siswa.kpiHalaman')}
          accent={MODERN.primary}
          background={MODERN_GRADIENT.neutralSoft}
        />
        <ModernStatCard
          label={t('bayar.kpiSudah')}
          value={String(kpi.sudah)}
          icon="done_all"
          caption={t('bayar.kpiLunas')}
          accent={MODERN.success}
          background={MODERN_GRADIENT.successSoft}
        />
        <ModernStatCard
          label={t('bayar.kpiBelum')}
          value={String(kpi.belum)}
          icon="schedule"
          caption={t('bayar.kpiMenunggu')}
          accent={MODERN.warning}
          background={MODERN_GRADIENT.warningSoft}
        />
        <ModernStatCard
          label={t('bayar.kpiInvoice')}
          value={formatNominal(kpi.nominal)}
          icon="account_balance_wallet"
          caption={t('bayar.kpiAkumulasi')}
          accent={MODERN.info}
          background={MODERN_GRADIENT.primarySoft}
        />
      </Box>

      <FilterBar
        fields={fields}
        value={filterValue}
        onChange={ubahFilter}
        onReset={resetFilter}
        summary={total > 0 ? t('bayar.ringkasan', { total }) : t('bayar.kosong')}
      />

      {/* Tab filter status cepat — padanan 3 sub-halaman legacy. */}
      <Box sx={{ mb: '12px' }}>
        <ModernStatusTabs
          label={t('bayar.status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          tabs={[
            { value: '', label: t('bayar.semua') },
            ...STATUS_PEMBAYARAN.map((nilai) => ({
              value: nilai,
              label: nilai,
              count: baris.filter((row) => row.status_pembayaran === nilai).length,
            })),
          ]}
        />
      </Box>

      <ModernTable
        rows={baris}
        columns={kolom}
        total={total}
        page={page}
        limit={limit}
        sortField={sortField}
        sortDirection={sortDirection}
        onPageChange={setPage}
        onLimitChange={(value) => {
          setLimit(value);
          setPage(1);
        }}
        onSortChange={(field, direction) => {
          setSortField(field);
          setSortDirection(direction);
          setPage(1);
        }}
        onRowClick={(row) => {
          if (can('pembayaran', 'view')) setDetailId(row.id);
        }}
        actionColumn={(row) => (
          <LegacyActionMenu
            ariaLabel={`Aksi ${row.nama_siswa ?? row.id}`}
            items={[
              ...(can('pembayaran', 'view')
                ? [
                    {
                      label: 'Lihat',
                      icon: 'visibility',
                      onSelect: () => setDetailId(row.id),
                    },
                  ]
                : []),
              {
                label: unduhId === row.id ? t('bayar.pdf.menyusun') : t('bayar.pdf.unduhInvoice'),
                icon: 'file_download',
                onSelect: () => void unduhSatu(row),
              },
              ...(can('pembayaran', 'edit')
                ? [
                    {
                      label: 'Edit',
                      icon: 'edit',
                      onSelect: () => {
                        setEditId(row.id);
                        setEditValues({
                          siswa_id: row.siswa_id,
                          tahun_akademik: row.tahun_akademik ? String(row.tahun_akademik) : '',
                          semester: row.semester ?? '',
                          transcript_link: row.transcript_link ?? '',
                          tanggal_rilis_transcript: row.tanggal_rilis_transcript
                            ? row.tanggal_rilis_transcript.slice(0, 10)
                            : '',
                          invoice_link: row.invoice_link ?? '',
                          tanggal_rilis_invoice: row.tanggal_rilis_invoice
                            ? row.tanggal_rilis_invoice.slice(0, 10)
                            : '',
                          total_invoice:
                            row.total_invoice !== null && row.total_invoice !== undefined
                              ? String(row.total_invoice)
                              : '',
                          keterangan_invoice: row.keterangan_invoice ?? '',
                          tanggal_pembayaran: row.tanggal_pembayaran
                            ? row.tanggal_pembayaran.slice(0, 10)
                            : '',
                          bukti_pembayaran: row.bukti_pembayaran ?? '',
                          status_pembayaran: row.status_pembayaran ?? '',
                          aktif_record: row.aktif_record,
                          dientry_oleh: row.dientry_oleh ?? '',
                        });
                        setFormOpen(true);
                      },
                    },
                  ]
                : []),
              ...(can('pembayaran', 'delete')
                ? [
                    {
                      label: 'Hapus',
                      icon: 'clear',
                      onSelect: () => setHapusTarget(row),
                    },
                  ]
                : []),
            ]}
          />
        )}
        loading={listQuery.isFetching}
        error={listQuery.error instanceof Error ? listQuery.error.message : undefined}
        emptyText="Tidak ada data invoice & transkrip"
      />

      <PembayaranFormModal
        open={formOpen}
        initialValues={editValues}
        title={editId !== null ? 'Edit Invoice & Transkrip' : 'Tambah Invoice & Transkrip'}
        options={optionsQuery.data}
        pembayaranId={editId}
        busy={editId !== null ? simpanEdit.isPending : simpanBaru.isPending}
        error={
          editId !== null
            ? simpanEdit.error instanceof Error
              ? simpanEdit.error.message
              : undefined
            : simpanBaru.error instanceof Error
              ? simpanBaru.error.message
              : undefined
        }
        onClose={() => {
          setFormOpen(false);
          setEditId(null);
          setEditValues(null);
        }}
        onSubmit={(values, files) => {
          if (editId !== null) {
            simpanEdit.mutate({ values, files });
          } else {
            simpanBaru.mutate({ values, files });
          }
        }}
      />

      <PembayaranDetailDrawer
        open={detailId !== null}
        id={detailId}
        onClose={() => setDetailId(null)}
      />

      <Snackbar
        open={galatUnduh !== null}
        autoHideDuration={6000}
        onClose={() => setGalatUnduh(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" onClose={() => setGalatUnduh(null)}>
          {galatUnduh}
        </Alert>
      </Snackbar>

      <ConfirmDialog
        open={hapusTarget !== null}
        title="Hapus Invoice & Transkrip"
        description={`Hapus data "${hapusTarget?.nama_siswa ?? ''}"? Data tidak dihapus permanen dari basis data.`}
        busy={hapusBaris.isPending}
        onCancel={() => setHapusTarget(null)}
        onConfirm={() => {
          if (hapusTarget) hapusBaris.mutate(hapusTarget.id);
        }}
      />
    </ModernPage>
  );
}
