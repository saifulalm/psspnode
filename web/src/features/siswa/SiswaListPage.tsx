import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Button, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { FilterBar } from '../../components/modern/FilterBar';
import { type LegacyColumn } from '../../components/DataTable';
import { ModernTable } from '../../components/modern/ModernTable';
import { LegacyActionMenu } from '../../components/LegacyActionMenu';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../auth/AuthContext';
import { apiDelete, apiGet, apiPatch, apiPost, apiUpload } from '../../api/client';
import { SiswaFormModal, type PesertaFormValues } from './SiswaFormModal';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Halaman Data Siswa — redesign "Presisi Terang".
 *
 * Satu layar untuk membaca dan mengurus peserta: ringkasan angka di atas,
 * filter provinsi/kabupaten dalam satu baris, lalu tabel padat dengan
 * identitas peserta, wilayah, dan foto. Pencarian, pagination, serta
 * sorting tetap dijalankan di server (paritas legacy `siswa/list.php`).
 */

/** Bentuk baris siswa dari API. */
export interface SiswaRow {
  id: number;
  nama: string;
  nik: string | null;
  jkelamin: string | null;
  email: string;
  notelp: string | null;
  provinsi: string | null;
  kabkota: string | null;
  alamat: string | null;
  profilephoto: string | null;
  dientry_oleh: string | null;
}

/** Opsi filter wilayah dari `/api/siswa/options`. */
interface WilayahOptions {
  provinsi: string[];
  kabkota: string[];
}

/**
 * Inisial nama untuk avatar tanpa foto.
 *
 * @param nama Nama lengkap peserta.
 */
function inisial(nama: string): string {
  const bagian = nama.trim().split(/\s+/).filter(Boolean);
  if (bagian.length === 0) return '?';
  const depan = bagian[0]?.charAt(0) ?? '';
  const belakang = bagian.length > 1 ? (bagian[bagian.length - 1]?.charAt(0) ?? '') : '';
  return (depan + belakang).toUpperCase();
}

/** Halaman list Siswa. */
export function SiswaListPage() {
  const { can } = useAuth();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState({ search: '', provinsi: '', kabkota: '', jkelamin: '' });
  const [page, setPage] = useState(1);
  // Legacy memakai `MAX_RECORD_COUNT` = 100 baris per halaman.
  const [limit, setLimit] = useState(100);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SiswaRow | null>(null);
  const [hapusTarget, setHapusTarget] = useState<SiswaRow | null>(null);

  // Query list — seluruh pagination/search/filter/sorting dijalankan di server.
  const listQuery = useQuery({
    queryKey: ['siswa', { filter, page, limit, sortField, sortDirection }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      const kataKunci = filter.search.trim();
      if (kataKunci) params.set('search', kataKunci);
      if (sortField) {
        params.set('orderby', sortField);
        params.set('ordertype', sortDirection);
      }
      if (filter.provinsi) params.set('provinsi', filter.provinsi);
      if (filter.kabkota) params.set('kabkota', filter.kabkota);
      if (filter.jkelamin) params.set('jkelamin', filter.jkelamin.toLowerCase());

      const response = await apiGet<Partial<SiswaRow>[]>('/api/siswa?' + params.toString());
      return {
        rows: (response.data ?? []) as SiswaRow[],
        meta: response.meta ?? { total: 0, page, limit, pages: 1 },
      };
    },
  });

  // Opsi filter wilayah — hanya provinsi/kabkota yang terlihat user.
  const wilayahQuery = useQuery({
    queryKey: ['siswa', 'options'],
    queryFn: async () => {
      const response = await apiGet<WilayahOptions>('/api/siswa/options');
      const data = response.data;
      if (!data || Array.isArray(data)) return { provinsi: [], kabkota: [] };
      return {
        provinsi: Array.isArray(data.provinsi) ? data.provinsi : [],
        kabkota: Array.isArray(data.kabkota) ? data.kabkota : [],
      };
    },
    staleTime: 5 * 60 * 1000,
  });

  /**
   * Mutasi create/update.
   *
   * Bila ada berkas foto dipilih, ia diunggah SETELAH baris `siswa`
   * disimpan — endpoint upload butuh id siswa yang sudah ada.
   */
  const simpan = useMutation({
    mutationFn: async (values: PesertaFormValues & { id?: number }) => {
      const payload = {
        nama: values.nama,
        nik: values.nik || undefined,
        jkelamin: values.jkelamin || undefined,
        email: values.email,
        notelp: values.notelp || undefined,
        provinsi: values.provinsi,
        kabkota: values.kabkota || undefined,
        alamat: values.alamat || undefined,
        profilephoto: values.profilephoto || undefined,
        dientry_oleh: values.dientry_oleh || undefined,
      };

      if (values.id) {
        await apiPatch(`/api/siswa/${values.id}`, payload);

        // Upload foto (mode edit) — id siswa sudah ada.
        if (values.__fotoFile) {
          const formData = new FormData();
          formData.append('photo', values.__fotoFile);
          await apiUpload(`/api/uploads/siswa/${values.id}/photo`, formData);
        }
        return;
      }

      const dibuat = await apiPost<{ id: number }>('/api/siswa', payload);
      const siswaId = dibuat.data?.id;

      // Upload foto (mode create) — harus setelah baris `siswa` dibuat.
      if (values.__fotoFile && typeof siswaId === 'number') {
        const formData = new FormData();
        formData.append('photo', values.__fotoFile);
        await apiUpload(`/api/uploads/siswa/${siswaId}/photo`, formData);
      }
    },
    onSuccess: async () => {
      setFormOpen(false);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ['siswa'] });
    },
  });

  /** Mutasi hapus tunggal (soft delete di server). */
  const hapusSatu = useMutation({
    mutationFn: async (id: number) => {
      await apiDelete(`/api/siswa/${id}`);
    },
    onSuccess: async () => {
      setHapusTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['siswa'] });
    },
  });

  const kolom = useMemo<LegacyColumn<SiswaRow>[]>(
    () => [
      {
        field: 'nama',
        header: 'Nama',
        sortable: true,
        render: (row) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: MODERN.primaryLight,
                color: MODERN.primary,
                fontSize: '0.75rem',
                fontWeight: 700,
                letterSpacing: '0.02em',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                border: `1px solid ${MODERN.border}`,
              }}
            >
              {inisial(row.nama)}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                component="span"
                sx={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: MODERN.text }}
              >
                {row.nama}
              </Typography>
              <Typography
                component="span"
                sx={{
                  display: 'block',
                  fontSize: '0.75rem',
                  color: MODERN.textMuted,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.email || '—'}
              </Typography>
            </Box>
          </Box>
        ),
      },
      {
        field: 'jkelamin',
        header: 'Kelamin',
        sortable: true,
        render: (row) =>
          row.jkelamin ? (
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                px: '8px',
                py: '2px',
                borderRadius: `${MODERN_RADIUS.chip}px`,
                fontSize: '0.75rem',
                fontWeight: 500,
                color: row.jkelamin === 'Pria' ? MODERN.info : MODERN.primary,
                background: row.jkelamin === 'Pria' ? MODERN.infoLight : MODERN.primaryLight,
              }}
            >
              {row.jkelamin}
            </Box>
          ) : (
            <Typography component="span" sx={{ color: MODERN.textMuted, fontSize: '0.875rem' }}>
              —
            </Typography>
          ),
      },
      {
        field: 'kabkota',
        header: 'Kabkota',
        sortable: true,
        render: (row) => (
          <Typography component="span" sx={{ fontSize: '0.875rem', color: row.kabkota ? MODERN.text : MODERN.textMuted }}>
            {row.kabkota || '—'}
          </Typography>
        ),
      },
      {
        field: 'provinsi',
        header: 'Provinsi',
        sortable: true,
        render: (row) => (
          <Typography component="span" sx={{ fontSize: '0.875rem', color: row.provinsi ? MODERN.text : MODERN.textMuted }}>
            {row.provinsi || '—'}
          </Typography>
        ),
      },
      {
        field: 'profilephoto',
        header: 'Profilephoto',
        render: (row) =>
          row.profilephoto ? (
            <Box
              component="img"
              src={row.profilephoto}
              alt={`Foto ${row.nama}`}
              loading="lazy"
              sx={{
                width: 36,
                height: 36,
                borderRadius: `${MODERN_RADIUS.control}px`,
                objectFit: 'cover',
                border: `1px solid ${MODERN.border}`,
                display: 'block',
              }}
            />
          ) : (
            <Typography component="span" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
              Belum ada
            </Typography>
          ),
      },
    ],
    [],
  );

  const baris = listQuery.data?.rows ?? [];
  const total = listQuery.data?.meta.total ?? 0;
  const pria = baris.filter((row) => row.jkelamin === 'Pria').length;
  const wanita = baris.filter((row) => row.jkelamin === 'Wanita').length;
  const wilayahLengkap = baris.filter((row) => row.provinsi && row.kabkota).length;

  const filterAktif =
    filter.search.trim() !== '' ||
    filter.provinsi !== '' ||
    filter.kabkota !== '' ||
    filter.jkelamin !== '';

  const gantiFilter = (name: string, value: string) => {
    setFilter((sebelum) => ({ ...sebelum, [name]: value }));
    setPage(1);
  };

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow={t('siswa.eyebrow')}
        title={t('siswa.judul')}
        headingLevel={4}
        subtitle={t('siswa.sub')}
        actions={
          can('siswa', 'add') ? (
            <Button
              variant="contained"
              disableElevation
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.875rem',
                borderRadius: `${MODERN_RADIUS.control}px`,
                px: '16px',
                minHeight: 40,
              }}
              startIcon={
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                  add
                </span>
              }
            >
              {t('siswa.tambah')}
            </Button>
          ) : null
        }
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
          gap: '12px',
          mb: '20px',
        }}
      >
        <ModernStatCard label={t('siswa.kpiTotal')} value={String(total)} icon="group" caption={t('siswa.kpiTotalCatatan')} />
        <ModernStatCard
          label={t('siswa.kpiPria')}
          value={String(pria)}
          icon="person_outline"
          accent={MODERN.info}
          caption={t('siswa.kpiHalaman')}
        />
        <ModernStatCard
          label={t('siswa.kpiWanita')}
          value={String(wanita)}
          icon="person"
          accent={MODERN.primary}
          caption={t('siswa.kpiHalaman')}
        />
        <ModernStatCard
          label={t('siswa.kpiWilayah')}
          value={`${baris.length === 0 ? 0 : Math.round((wilayahLengkap / baris.length) * 100)}%`}
          icon="map"
          accent={MODERN.success}
          caption={t('siswa.kpiDari', { lengkap: wilayahLengkap, total: baris.length })}
        />
      </Box>

      <FilterBar
        fields={[
          { name: 'search', label: t('siswa.cari'), placeholder: t('siswa.cariPlaceholder'), minWidth: 260 },
          { name: 'provinsi', label: t('siswa.provinsi'), options: wilayahQuery.data?.provinsi ?? [], minWidth: 190 },
          { name: 'kabkota', label: t('siswa.kabkota'), options: wilayahQuery.data?.kabkota ?? [], minWidth: 190 },
          { name: 'jkelamin', label: 'Jenis kelamin', options: ['Pria', 'Wanita'], minWidth: 150 },
        ]}
        value={filter}
        onChange={gantiFilter}
        onReset={() => {
          setFilter({ search: '', provinsi: '', kabkota: '', jkelamin: '' });
          setPage(1);
        }}
        summary={
          <Box component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            <Box component="span" sx={{ color: MODERN.text, fontWeight: 600 }}>
              {baris.length}
            </Box>{' '}
            dari {total} peserta
          </Box>
        }
      />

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
        actionColumn={(row) => (
          <LegacyActionMenu
            ariaLabel={`Aksi ${row.nama}`}
            items={[
              ...(can('siswa', 'view')
                ? [
                    {
                      label: 'Lihat',
                      icon: 'visibility',
                      onSelect: () => {
                        setEditing(row);
                        setFormOpen(true);
                      },
                    },
                  ]
                : []),
              ...(can('siswa', 'edit')
                ? [
                    {
                      label: 'Edit',
                      icon: 'edit',
                      onSelect: () => {
                        setEditing(row);
                        setFormOpen(true);
                      },
                    },
                  ]
                : []),
              ...(can('siswa', 'delete')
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
        onRetry={() => listQuery.refetch()}
        emptyText={
          filterAktif
            ? 'Tidak ada peserta yang cocok dengan filter. Coba longgarkan wilayah atau kata kunci.'
            : 'Belum ada data peserta. Mulai dengan menambah peserta pertama.'
        }
      />

      <SiswaFormModal
        open={formOpen}
        initialValues={
          editing
            ? {
                nama: editing.nama,
                nik: editing.nik ?? undefined,
                jkelamin: (editing.jkelamin ?? undefined) as PesertaFormValues['jkelamin'],
                email: editing.email,
                notelp: editing.notelp ?? undefined,
                provinsi: editing.provinsi ?? '',
                kabkota: editing.kabkota ?? undefined,
                alamat: editing.alamat ?? undefined,
                profilephoto: editing.profilephoto ?? undefined,
                dientry_oleh: editing.dientry_oleh ?? undefined,
                id: editing.id,
              }
            : null
        }
        busy={simpan.isPending}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={(values) => {
          simpan.mutate({ ...values, id: editing?.id });
        }}
      />

      <ConfirmDialog
        open={hapusTarget !== null}
        title="Hapus Siswa"
        description={`Hapus data siswa "${hapusTarget?.nama ?? ''}"? Data tidak dihapus permanen dari basis data.`}
        busy={hapusSatu.isPending}
        onCancel={() => setHapusTarget(null)}
        onConfirm={() => {
          if (hapusTarget) hapusSatu.mutate(hapusTarget.id);
        }}
      />
    </ModernPage>
  );
}
