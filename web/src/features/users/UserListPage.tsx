import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Grid } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernRowButton } from '../../components/modern/ModernRowButton';
import { type LegacyColumn } from '../../components/DataTable';
import { ModernTable } from '../../components/modern/ModernTable';
import { apiGet } from '../../api/client';
import { pesanGalat } from '../../lib/pesanGalat';
import { formatWaktuLokal } from '../../lib/formatWaktu';
import { MODERN } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Halaman Manajemen User (R16) — READ-ONLY.
 *
 * Menampilkan seluruh akun beserta role & wilayahnya.
 *
 * **Kenapa read-only?** Endpoint `GET /api/users/:id` dan
 * `PATCH /api/users/:id` belum ada di server. Membuat form edit yang tak
 * bisa disimpan menghasilkan UI yang menipu — user mengisi form lalu
 * tidak terjadi apa-apa. Endpoint mutasi menyusul di R17; halaman ini
 * sudah siap untuk tombolnya saat itu (cukup buka `UserFormModal`).
 *
 * Row-scope: `listUsers()` di server **tak** memakai row-scope — sama
 * seperti legacy `UsersController::index` yang juga tak punya `CASE WHEN`.
 * Jadi semua role dengan izin `users` melihat seluruh akun.
 */

/** Bentuk baris user dari `GET /api/users`. */
export interface UserListRow {
  /** Id user. */
  id: number;
  /** Nama lengkap. */
  name: string | null;
  /** Email. */
  email: string | null;
  /** Role (nama tunggal, lowercase). */
  roles: string | null;
  /** Wilayah provinsi (role `provinsi`). */
  provinsi: string | null;
  /** Wilayah kabupaten/kota (role `kabkota`). */
  kabkota: string | null;
  /** Status akun: `active` / `inactive`. */
  account_status: string | null;
  /** Status verifikasi email. */
  email_status: string | null;
  /** Waktu dibuat (ISO). */
  created_at: string | null;
}

/**
 * Terjemahkan nama role DB ke label Bahasa Indonesia.
 *
 * @param role Nama role dari server (lowercase).
 */
function labelRole(role: string | null): string | null {
  if (!role) return null;

  const peta: Record<string, string> = {
    administrator: 'Administrator',
    kemendagri: 'Kemendagri',
    provinsi: 'Provinsi',
    kabkota: 'Kab/Kota',
    gubernur: 'Gubernur',
    kemenlu: 'Kemenlu',
    siswa: 'Siswa',
  };

  return peta[role.trim().toLowerCase()] ?? role;
}

/**
 * Terjemahkan nilai enum DB ke label Bahasa Indonesia.
 *
 * Kolom `users.account_status` & `users.email_status` menyimpan nilai
 * enum English (`active`, `inactive`, `verified`, `unverified`).
 * Menampilkannya mentahtak informatif untuk user — dan `ModernStatusChip`
 * tak memuat nilai itu di paletnya, jadi warnanya jadi netral (tak bisa
 * dibedakan sekilas).
 *
 * @param nilai Nilai enum dari server.
 */
function labelStatus(nilai: string | null): string | null {
  if (!nilai) return null;

  const peta: Record<string, string> = {
    active: 'Aktif',
    inactive: 'Tidak Aktif',
    pending: 'Menunggu',
    verified: 'Terverifikasi',
    unverified: 'Belum Terverifikasi',
  };

  return peta[nilai.trim().toLowerCase()] ?? nilai;
}

/** Halaman Manajemen User. */
export function UserListPage() {
  const { t } = useI18n();
  const [terpilih, setTerpilih] = useState<UserListRow | null>(null);

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const response = await apiGet<UserListRow[]>('/api/users');

      return response.data ?? [];
    },
  });

  const baris = usersQuery.data ?? [];

  const kolom: LegacyColumn<UserListRow>[] = [
    { field: 'name', header: 'Nama', render: (row) => row.name ?? '—' },
    { field: 'email', header: 'Email', render: (row) => row.email ?? '—' },
    {
      field: 'roles',
      header: 'Role',
      render: (row) => <ModernStatusChip value={labelRole(row.roles)} />,
    },
    { field: 'provinsi', header: 'Provinsi', render: (row) => row.provinsi ?? '—' },
    { field: 'kabkota', header: 'Kab/Kota', render: (row) => row.kabkota ?? '—' },
    {
      field: 'account_status',
      header: 'Status',
      render: (row) => <ModernStatusChip value={labelStatus(row.account_status)} />,
    },
  ];

  return (
    <ModernPage>
      <ModernPageHeader
        title={t('users.judul')}
        subtitle={t('users.sub')}
      />

      {usersQuery.error ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {pesanGalat(usersQuery.error, 'Gagal memuat pengguna')}
        </Alert>
      ) : null}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: terpilih ? 8 : 12 }}>
          <ModernCard title={t('users.daftar')} subtitle={t('users.daftarSub', { jumlah: baris.length })} fullHeight>
            <ModernTable
              rows={baris}
              columns={kolom}
              total={baris.length}
              page={1}
              limit={Math.max(baris.length, 1)}
              onPageChange={() => {}}
              onLimitChange={() => {}}
              onSortChange={() => {}}
              actionColumn={(row) => (
                <ModernRowButton
                  icon="visibility"
                  label="Lihat"
                  ariaLabel={`Lihat rincian akun ${row.name ?? row.id}`}
                  onClick={() => setTerpilih(row)}
                />
              )}
              emptyText="Belum ada pengguna"
              loading={usersQuery.isLoading}
            />
          </ModernCard>
        </Grid>

        {terpilih ? (
          <Grid size={{ xs: 12, md: 4 }}>
            <ModernCard title={t('users.rincian')} subtitle={terpilih.email ?? undefined} fullHeight>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <ModernInfoRow label="Nama" value={terpilih.name} />
                <ModernInfoRow label="Email" value={terpilih.email} />
                <ModernInfoRow label="Role" value={labelRole(terpilih.roles)} />
                <ModernInfoRow label="Provinsi" value={terpilih.provinsi} />
                <ModernInfoRow label="Kab/Kota" value={terpilih.kabkota} />
                <ModernInfoRow label="Status Akun" value={labelStatus(terpilih.account_status)} />
                <ModernInfoRow label="Status Email" value={labelStatus(terpilih.email_status)} />
                <ModernInfoRow label="Dibuat" value={formatWaktuLokal(terpilih.created_at, false)} />
              </Box>

              <Box
                sx={{
                  mt: '16px',
                  p: '10px',
                  background: MODERN.surfaceMuted,
                  border: `1px solid ${MODERN.border}`,
                  borderRadius: `${MODERN.radius.control}px`,
                }}
              >
                <Box
                  component="p"
                  sx={{ fontSize: '0.75rem', color: MODERN.textMuted, m: 0 }}
                >
                  Modul ini masih read-only. Pengubahan akun (nama, role,
                  wilayah, status) akan tersedia setelah endpoint
                  pembaruan pengguna ditambahkan.
                </Box>
              </Box>
            </ModernCard>
          </Grid>
        ) : null}
      </Grid>
    </ModernPage>
  );
}
