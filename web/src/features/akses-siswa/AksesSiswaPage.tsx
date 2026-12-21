import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Stack,
  Typography,
} from '@mui/material';
import { apiGet, apiPut } from '../../api/client';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { FilterBar } from '../../components/modern/FilterBar';
import { ModernTable } from '../../components/modern/ModernTable';
import { ModernRowButton } from '../../components/modern/ModernRowButton';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { type LegacyColumn } from '../../components/DataTable';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';

/**
 * Akses Siswa — pengaturan fitur per siswa oleh administrator.
 *
 * Redesign: kartu per siswa diganti **tabel** supaya 1.600+ peserta bisa
 * dipindai cepat (cari, filter wilayah, filter status, pagination).
 * Rincian per siswa dibuka lewat drawer, di situ administrator mengubah
 * centang fitur.
 *
 * Indikator kekurangan data dihitung server sebagai **panduan**; centang
 * administrator yang menentukan. Fitur yang belum pernah diatur memakai
 * default paritas legacy (boleh).
 *
 * Setiap siswa berdiri sendiri: mengubah centang siswa A tidak menyentuh B.
 * Server menolak selain administrator dan mencatatnya pada `audit_log` +
 * `app_logs`.
 */

/** Fitur yang dapat diatur. */
export type FiturSiswa = 'beasiswa' | 'pembayaran' | 'dokumen' | 'universitas';

/** Satu baris fitur beserta asal keputusannya. */
export interface FiturEfektif {
  fitur: FiturSiswa;
  diizinkan: boolean;
  diatur: boolean;
}

/** Baris tabel Akses Siswa — `id` dipakai ModernTable sebagai kunci baris. */
export interface BarisSiswa {
  /** Kunci baris tabel. */
  id: number;
  siswa_id: number;
  nama: string;
  provinsi: string | null;
  kabkota: string | null;
  email: string | null;
  nik: string | null;
  punya_akun: boolean;
  jumlah_beasiswa: number;
  jumlah_pembayaran: number;
  jumlah_dokumen: number;
  jumlah_dimatikan: number;
  jumlah_diatur: number;
  kurang: string[];
  akses: FiturEfektif[];
}

/** Label fitur yang tampil di UI. */
export const LABEL_FITUR: Record<FiturSiswa, string> = {
  beasiswa: 'Profil Beasiswa',
  pembayaran: 'Invoice & Transkrip',
  dokumen: 'Arsip & Dokumen',
  universitas: 'Profil Universitas',
};

/** Filter status akses. */
const STATUS_AKSES = [
  { value: 'semua', label: 'Semua' },
  { value: 'diatur', label: 'Sudah Diatur' },
  { value: 'otomatis', label: 'Otomatis' },
  { value: 'dimatikan', label: 'Ada yang Dimatikan' },
];

/** Ringkasan angka untuk kartu statistik. */
interface Ringkasan {
  total_siswa: number;
  dengan_akun: number;
  dengan_beasiswa: number;
  tanpa_dokumen: number;
}

/** Opsi wilayah untuk filter. */
interface WilayahOptions {
  provinsi: string[];
}

/**
 * Chip status akses per siswa.
 *
 * @param baris Baris siswa.
 */
function ChipStatus({ baris }: { baris: BarisSiswa }) {
  if (baris.jumlah_dimatikan > 0) {
    return <ModernStatusChip value={`${baris.jumlah_dimatikan} fitur dimatikan`} />;
  }
  if (baris.jumlah_diatur > 0) {
    return <ModernStatusChip value="Diatur administrator" />;
  }
  return <ModernStatusChip value="Otomatis" />;
}

/** Drawer rincian satu siswa + centang fitur. */
function DrawerSiswa({ baris, onTutup }: { baris: BarisSiswa; onTutup: () => void }) {
  const client = useQueryClient();
  const [centang, setCentang] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(baris.akses.map((item) => [item.fitur, item.diizinkan])),
  );
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<string | null>(null);

  const simpan = useMutation({
    mutationFn: (body: Record<string, boolean>) =>
      apiPut<FiturEfektif[]>(`/api/akses-siswa/${baris.siswa_id}`, body),
    onSuccess: async () => {
      setGalat(null);
      setSukses('Akses tersimpan.');
      await client.invalidateQueries({ queryKey: ['akses-siswa'] });
    },
    onError: (error: Error) => {
      setSukses(null);
      setGalat(pesanGalat(error, 'Akses gagal disimpan'));
    },
  });

  return (
    <Box
      role="dialog"
      aria-label={`Rincian akses ${baris.nama}`}
      sx={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: { xs: '100%', sm: 460 },
        background: MODERN.surface,
        borderLeft: `1px solid ${MODERN.border}`,
        boxShadow: '-12px 0 32px rgba(15,23,42,.10)',
        zIndex: 1200,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '12px',
          px: '20px',
          py: '16px',
          borderBottom: `1px solid ${MODERN.border}`,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: '1rem', fontWeight: 700, color: MODERN.text }}>
            {baris.nama}
          </Typography>
          <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            {[baris.email, baris.provinsi].filter(Boolean).join(' · ') || 'Tanpa email'}
          </Typography>
        </Box>
        <Button size="small" onClick={onTutup} sx={{ textTransform: 'none' }}>
          Tutup
        </Button>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: '20px', py: '16px', display: 'grid', gap: '16px' }}>
        <Box>
          <Typography
            sx={{
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: MODERN.textMuted,
            }}
          >
            Data yang masih kurang
          </Typography>
          {baris.kurang.length === 0 ? (
            <Typography sx={{ mt: '6px', fontSize: '0.875rem', color: MODERN.success }}>
              Tidak ada kekurangan data yang terdeteksi.
            </Typography>
          ) : (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', mt: '8px' }}>
              {baris.kurang.map((label) => (
                <Box
                  key={label}
                  component="span"
                  sx={{
                    px: '8px',
                    py: '3px',
                    borderRadius: `${MODERN_RADIUS.control}px`,
                    border: `1px dashed ${MODERN.border}`,
                    bgcolor: MODERN.warningLight,
                    color: MODERN.warning,
                    fontSize: '0.8125rem',
                  }}
                >
                  {label}
                </Box>
              ))}
            </Box>
          )}
        </Box>

        <Box>
          <Typography
            sx={{
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: MODERN.textMuted,
            }}
          >
            Fitur yang diizinkan
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', mt: '6px' }}>
            {baris.akses.map((item) => (
              <FormControlLabel
                key={item.fitur}
                control={
                  <Checkbox
                    checked={centang[item.fitur] ?? false}
                    disabled={simpan.isPending}
                    onChange={(event) =>
                      setCentang((sebelum) => ({ ...sebelum, [item.fitur]: event.target.checked }))
                    }
                    slotProps={{
                      input: {
                        'aria-label': `${LABEL_FITUR[item.fitur]} untuk ${baris.nama}`,
                      },
                    }}
                  />
                }
                label={
                  <Box component="span" sx={{ fontSize: '0.875rem' }}>
                    {LABEL_FITUR[item.fitur]}
                    {!item.diatur && (
                      <Box component="span" sx={{ ml: '6px', fontSize: '0.75rem', color: MODERN.textMuted }}>
                        (otomatis)
                      </Box>
                    )}
                  </Box>
                }
              />
            ))}
          </Stack>
        </Box>

        <Box sx={{ display: 'grid', gap: '4px' }}>
          <Typography
            sx={{
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: MODERN.textMuted,
            }}
          >
            Rekap data
          </Typography>
          <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
            Beasiswa: {baris.jumlah_beasiswa} · Invoice &amp; Transkrip: {baris.jumlah_pembayaran} ·
            Arsip: {baris.jumlah_dokumen}
          </Typography>
          <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
            NIK: {baris.nik ?? '—'} · Akun login: {baris.punya_akun ? 'sudah ada' : 'belum ada'}
          </Typography>
        </Box>

        {galat && <Alert severity="error">{galat}</Alert>}
        {sukses && <Alert severity="success">{sukses}</Alert>}
      </Box>

      <Box sx={{ px: '20px', py: '14px', borderTop: `1px solid ${MODERN.border}` }}>
        <Button
          variant="contained"
          disableElevation
          disabled={simpan.isPending}
          onClick={() => {
            const body: Record<string, boolean> = {};
            for (const item of baris.akses) {
              if ((centang[item.fitur] ?? false) !== item.diizinkan) body[item.fitur] = centang[item.fitur] ?? false;
            }
            if (Object.keys(body).length === 0) {
              setSukses('Tidak ada perubahan untuk disimpan.');
              return;
            }
            simpan.mutate(body);
          }}
          sx={{ textTransform: 'none', width: '100%' }}
        >
          {simpan.isPending ? 'Menyimpan…' : 'Simpan perubahan akses'}
        </Button>
      </Box>
    </Box>
  );
}

/** Halaman pengaturan akses siswa. */
export function AksesSiswaPage() {
  const [filter, setFilter] = useState({ cari: '', provinsi: '', status: 'semua' });
  const [kata, setKata] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [terpilih, setTerpilih] = useState<BarisSiswa | null>(null);

  // Pencarian ditunda 300 ms supaya tidak memanggil API tiap ketikan.
  useEffect(() => {
    const timer = setTimeout(() => {
      setKata(filter.cari.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [filter.cari]);

  const daftar = useQuery({
    queryKey: ['akses-siswa', { kata, provinsi: filter.provinsi, status: filter.status, page, limit }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (kata) params.set('cari', kata);
      if (filter.provinsi) params.set('provinsi', filter.provinsi);
      if (filter.status !== 'semua') params.set('status', filter.status);
      params.set('page', String(page));
      params.set('limit', String(limit));
      const response = await apiGet<BarisSiswa[]>(`/api/akses-siswa?${params.toString()}`);
      return {
        rows: response.data ?? [],
        meta: response.meta ?? { total: 0, page, limit, pages: 1 },
      };
    },
  });

  const ringkasan = useQuery({
    queryKey: ['akses-siswa', 'ringkasan'],
    queryFn: async () => (await apiGet<Ringkasan>('/api/akses-siswa/ringkasan')).data,
  });

  const wilayah = useQuery({
    queryKey: ['akses-siswa', 'wilayah'],
    queryFn: async () => (await apiGet<WilayahOptions>('/api/siswa/options')).data,
    staleTime: 5 * 60 * 1000,
  });

  const kolom = useMemo<LegacyColumn<BarisSiswa>[]>(
    () => [
      {
        field: 'nama',
        header: 'Siswa',
        render: (row) => (
          <Box sx={{ minWidth: 0 }}>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: MODERN.text }}>
              {row.nama}
            </Typography>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.75rem', color: MODERN.textMuted }}>
              {row.email ?? 'Tanpa email'}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'provinsi',
        header: 'Wilayah',
        render: (row) => (
          <Box sx={{ minWidth: 0 }}>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.8125rem', color: MODERN.text }}>
              {row.provinsi ?? '—'}
            </Typography>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.75rem', color: MODERN.textMuted }}>
              {row.kabkota ?? '—'}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'akun',
        header: 'Akun',
        render: (row) =>
          row.punya_akun ? (
            <ModernStatusChip value="Aktif" />
          ) : (
            <ModernStatusChip value="Belum ada akun" />
          ),
      },
      {
        field: 'data',
        header: 'Data',
        render: (row) => (
          <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
            {row.jumlah_beasiswa} · {row.jumlah_pembayaran} · {row.jumlah_dokumen}
          </Typography>
        ),
      },
      {
        field: 'kurang',
        header: 'Data Kurang',
        render: (row) =>
          row.kurang.length === 0 ? (
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.success }}>
              Lengkap
            </Typography>
          ) : (
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.warning }}>
              {row.kurang.length} fitur
            </Typography>
          ),
      },
      {
        field: 'status',
        header: 'Status Akses',
        render: (row) => <ChipStatus baris={row} />,
      },
    ],
    [],
  );

  const rows = daftar.data?.rows ?? [];
  const total = daftar.data?.meta.total ?? 0;

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow="Administrasi"
        title="Akses Siswa"
        subtitle="Tentukan fitur yang boleh dipakai setiap siswa. Data yang masih kurang ditampilkan sebagai panduan."
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
          gap: '12px',
          mb: '20px',
        }}
      >
        <ModernStatCard label="Total siswa" value={String(ringkasan.data?.total_siswa ?? '—')} icon="group" caption="Data aktif" />
        <ModernStatCard label="Sudah punya akun" value={String(ringkasan.data?.dengan_akun ?? '—')} icon="person" accent={MODERN.success} caption="Bisa login portal" />
        <ModernStatCard label="Punya data beasiswa" value={String(ringkasan.data?.dengan_beasiswa ?? '—')} icon="school" accent={MODERN.info} caption="Profil terisi" />
        <ModernStatCard label="Tanpa arsip dokumen" value={String(ringkasan.data?.tanpa_dokumen ?? '—')} icon="folder_shared" accent={MODERN.warning} caption="Perlu dilengkapi" />
      </Box>

      <FilterBar
        fields={[
          { name: 'cari', label: 'Cari siswa', placeholder: 'Nama, email, atau NIK', minWidth: 260 },
          { name: 'provinsi', label: 'Provinsi', options: wilayah.data?.provinsi ?? [], minWidth: 200 },
          { name: 'status', label: 'Status akses', options: STATUS_AKSES.map((item) => item.label), minWidth: 190 },
        ]}
        value={{
          cari: filter.cari,
          provinsi: filter.provinsi,
          status: filter.status === 'semua' ? '' : (STATUS_AKSES.find((item) => item.value === filter.status)?.label ?? ''),
        }}
        onChange={(name, value) => {
          if (name === 'status') {
            const ditemukan = STATUS_AKSES.find((item) => item.label === value);
            setFilter((sebelum) => ({ ...sebelum, status: ditemukan?.value ?? 'semua' }));
            setPage(1);
            return;
          }
          setFilter((sebelum) => ({ ...sebelum, [name]: value }));
          if (name !== 'cari') setPage(1);
        }}
        onReset={() => {
          setFilter({ cari: '', provinsi: '', status: 'semua' });
          setKata('');
          setPage(1);
        }}
        summary={
          <Box component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            <Box component="span" sx={{ color: MODERN.text, fontWeight: 600 }}>
              {rows.length}
            </Box>{' '}
            dari {total} siswa
          </Box>
        }
      />

      <ModernTable
        rows={rows}
        columns={kolom}
        total={total}
        page={page}
        limit={limit}
        onPageChange={setPage}
        onLimitChange={(value) => {
          setLimit(value);
          setPage(1);
        }}
        onSortChange={() => {}}
        actionColumn={(row) => (
          <ModernRowButton
            icon="tune"
            label="Atur"
            ariaLabel={`Atur akses ${row.nama}`}
            onClick={() => setTerpilih(row)}
          />
        )}
        onRowClick={(row) => setTerpilih(row)}
        loading={daftar.isFetching}
        error={daftar.error instanceof Error ? pesanGalat(daftar.error, 'Daftar siswa belum dapat dimuat') : undefined}
        onRetry={() => void daftar.refetch()}
        emptyText="Tidak ada siswa yang cocok dengan filter."
      />

      {terpilih ? <DrawerSiswa baris={terpilih} onTutup={() => setTerpilih(null)} /> : null}
    </ModernPage>
  );
}
