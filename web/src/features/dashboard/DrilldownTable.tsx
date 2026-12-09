import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from '../../components/StatusBadge';
import { ModernTable, type ModernColumn } from '../../components/modern/ModernTable';
import { apiGet } from '../../api/client';
import { useI18n } from '../../i18n/I18nProvider';
import type { DashboardFilterState } from './DashboardFilters';

/**
 * Tabel drill-down beasiswa terfilter.
 *
 * Sumber data: `GET /api/beasiswa` — endpoint yang sama dengan halaman
 * Profil Beasiswa. Memakai `ModernTable` (R11).
 *
 * Yang ditampilkan adalah baris **beasiswa**, bukan siswa: kolom status
 * (`status_siswa`, `status_beasiswa`), universitas, jurusan, dan IPK hanya
 * ada di tabel `beasiswa`. Konsekuensinya filter dashboard
 * (provinsi/status/jenjang) bisa diterapkan utuh di sini.
 *
 * Chip filter aktif TIDAK lagi dirender di sini — pindah ke `FilterBar`
 * di bagian atas halaman supaya tidak ada kontrol ganda.
 */

/** Bentuk baris beasiswa dari API. */
export interface DrilldownRow {
  id: number;
  nama_siswa: string | null;
  provinsi: string | null;
  kabkota: string | null;
  status_siswa: string | null;
  status_beasiswa: string | null;
  universitas: string | null;
  jurusan: string | null;
  ipk: number | null;
  /** Relasi siswa — sumber `kabkota` (kolom tabel `beasiswa` tak punya). */
  siswa?: {
    nama: string | null;
    provinsi: string | null;
    kabkota: string | null;
  } | null;
}

/** Props DrilldownTable. */
export interface DrilldownTableProps {
  /** Filter aktif dashboard. */
  filter: DashboardFilterState;
  /** Sembunyikan border/shadow tabel (saat dibungkus kartu). */
  flat?: boolean;
}

/**
 * Tabel drill-down beasiswa terfilter.
 *
 * @param props Props komponen.
 */
export function DrilldownTable({ filter, flat = false }: DrilldownTableProps) {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(100);
  const [sortField, setSortField] = useState<string | null>('nama_siswa');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Halaman di-reset ke 1 setiap filter berubah — kalau tidak, user yang
  // sedang di halaman 3 lalu mengganti filter bisa melihat tabel kosong
  // (halaman > jumlah halaman baru) dan mengira data hilang.
  useEffect(() => {
    setPage(1);
  }, [filter]);

  const listQuery = useQuery({
    queryKey: ['dashboard-drilldown', { filter, page, limit, sortField, sortDirection }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      params.set('orderby', sortField ?? 'nama_siswa');
      params.set('ordertype', sortDirection);

      if (filter.provinsi) params.set('provinsi', filter.provinsi);
      if (filter.statusSiswa) params.set('status_siswa', filter.statusSiswa);
      if (filter.statusBeasiswa) params.set('status_beasiswa', filter.statusBeasiswa);
      if (filter.jenjang) params.set('jenjang_pendidikan', filter.jenjang);

      const response = await apiGet<DrilldownRow[]>('/api/beasiswa?' + params.toString());

      return {
        rows: response.data ?? [],
        meta: response.meta ?? { total: 0, page, limit, pages: 1 },
      };
    },
  });

  const kolom = useMemo<ModernColumn<DrilldownRow>[]>(
    () => [
      { field: 'nama_siswa', header: t('tabel.namaSiswa'), sortable: true },
      { field: 'provinsi', header: t('tabel.provinsi'), sortable: true },
      {
        field: 'kabkota',
        header: t('tabel.kabkota'),
        // Kolom `kabkota` tidak ada di tabel `beasiswa` — nilainya hanya
        // tersedia lewat relasi `siswa`.
        render: (row) => row.kabkota ?? row.siswa?.kabkota ?? '',
      },
      {
        field: 'status_siswa',
        header: t('tabel.statusSiswa'),
        sortable: true,
        render: (row) => <StatusBadge value={row.status_siswa} />,
      },
      { field: 'status_beasiswa', header: t('tabel.statusBeasiswa'), sortable: true },
      { field: 'universitas', header: t('tabel.universitas'), sortable: true },
      { field: 'jurusan', header: t('tabel.jurusan'), sortable: true },
      {
        field: 'ipk',
        header: t('tabel.ipk'),
        render: (row) => {
          if (row.ipk === null || row.ipk === undefined) {
            return '-';
          }
          const nilai = Number(row.ipk);
          return Number.isNaN(nilai) ? '-' : nilai.toFixed(2);
        },
      },
    ],
    [t],
  );

  return (
    <ModernTable
      rows={listQuery.data?.rows ?? []}
      columns={kolom}
      total={listQuery.data?.meta.total ?? 0}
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
      loading={listQuery.isLoading}
      error={listQuery.error instanceof Error ? listQuery.error.message : undefined}
      onRetry={() => {
        void listQuery.refetch();
      }}
      flat={flat}
    />
  );
}
