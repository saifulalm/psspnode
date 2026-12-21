import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Grid, TextField, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernRowButton } from '../../components/modern/ModernRowButton';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { type LegacyColumn } from '../../components/DataTable';
import { ModernTable } from '../../components/modern/ModernTable';
import { pesanGalat } from '../../lib/pesanGalat';
import { formatWaktuLokal } from '../../lib/formatWaktu';
import { MODERN } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuthOptional } from '../../auth/AuthContext';
import { fetchUsers, labelRole, updateUserRole, ROLE_PILIHAN, type UserListRow } from './userApi';
import { AkunSiswaPanel } from './AkunSiswaPanel';
import { CredentialModal } from '../roles/CredentialModal';
import { resendCredentials, type CredentialDelivery } from '../roles/api';

/**
 * Halaman Manajemen User — daftar akun + pengelolaan role.
 *
 * Yang bisa dilakukan administrator di sini:
 * - membaca seluruh akun beserta role, wilayah, dan statusnya,
 * - mengubah role akun **petugas**,
 * - membuka rincian satu akun.
 *
 * **Role siswa tunggal.** Akun yang tertaut ke baris peserta terkunci pada
 * role `siswa` — dropdown role dinonaktifkan dan alasannya ditampilkan.
 * Server juga menolaknya (`ROLE_SISWA_LOCKED`), jadi proteksi tak hanya di
 * UI.
 *
 * Row-scope: `listUsers()` di server **tak** memakai row-scope — sama
 * seperti legacy `UsersController::index` yang juga tak punya `CASE WHEN`.
 * Jadi semua role dengan izin `users` melihat seluruh akun.
 */

/**
 * Terjemahkan nilai enum DB ke label Bahasa Indonesia.
 *
 * @param nilai Nilai enum dari server.
 */
function labelStatus(nilai: string | null | undefined): string | null {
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
  const auth = useAuthOptional();
  const user = auth?.user ?? null;
  const bolehUbahRole = auth ? auth.can('users', 'edit') : false;
  const client = useQueryClient();
  const [terpilih, setTerpilih] = useState<UserListRow | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [kredensialTarget, setKredensialTarget] = useState<UserListRow | null>(null);
  const [delivery, setDelivery] = useState<CredentialDelivery | null>(null);
  const [kredensialError, setKredensialError] = useState<string | null>(null);

  const credentialMutation = useMutation({
    mutationFn: (id: number) => resendCredentials(id),
    onSuccess: (response) => {
      setDelivery(response.data);
      setKredensialError(null);
    },
    onError: (error: Error) => setKredensialError(pesanGalat(error, 'Gagal menyiapkan kredensial')),
  });

  /** Buka lembar kredensial untuk satu akun. */
  function bukaKredensial(row: UserListRow) {
    setKredensialTarget(row);
    setDelivery(null);
    setKredensialError(null);
    credentialMutation.mutate(row.id);
  }

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await fetchUsers()).data ?? [],
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) => updateUserRole(id, role),
    onSuccess: async () => {
      setGalat(null);
      await client.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error: Error) => setGalat(pesanGalat(error, 'Gagal mengubah role akun')),
  });

  const baris = usersQuery.data ?? [];

  /** Akun yang tertaut ke baris peserta → role terkunci. */
  const terkunci = (row: UserListRow): boolean => Boolean(row.siswa) || row.roles?.trim().toLowerCase() === 'siswa';

  const kolom = useMemo<LegacyColumn<UserListRow>[]>(
    () => [
      {
        field: 'name',
        header: 'Nama',
        render: (row) => (
          <Box sx={{ minWidth: 0 }}>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: MODERN.text }}>
              {row.name ?? '—'}
            </Typography>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.75rem', color: MODERN.textMuted }}>
              {row.email ?? '—'}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'roles',
        header: 'Role',
        render: (row) => <ModernStatusChip value={labelRole(row.roles)} />,
      },
      {
        field: 'siswa',
        header: 'Data Peserta',
        render: (row) =>
          row.siswa ? (
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
              {row.siswa.nama}
            </Typography>
          ) : (
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              —
            </Typography>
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
        field: 'account_status',
        header: 'Status',
        render: (row) => <ModernStatusChip value={labelStatus(row.account_status)} />,
      },
      {
        field: 'role_pilih',
        header: 'Ubah Role',
        render: (row) => {
          const terkunciBaris = terkunci(row);
          const sendiri = user?.id === row.id;
          const sibuk = roleMutation.isPending && roleMutation.variables?.id === row.id;
          const opsi = terkunciBaris
            ? [{ value: 'siswa', label: 'Siswa' }]
            : ROLE_PILIHAN.map((item) => ({ ...item }));
          return (
            <TextField
              select
              size="small"
              label="Role"
              value={row.roles ?? ''}
              disabled={!bolehUbahRole || sendiri || sibuk || terkunciBaris}
              onChange={(event) => roleMutation.mutate({ id: row.id, role: event.target.value })}
              slotProps={{
                htmlInput: { 'aria-label': `Role untuk ${row.name ?? row.id}` },
                select: { native: true },
              }}
              sx={{ minWidth: 140 }}
            >
              {opsi.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </TextField>
          );
        },
      },
    ],
    [bolehUbahRole, roleMutation, user?.id],
  );

  const jumlahSiswa = baris.filter((row) => row.roles?.trim().toLowerCase() === 'siswa').length;
  const jumlahAdmin = baris.filter((row) => row.roles?.trim().toLowerCase() === 'administrator').length;
  const jumlahAktif = baris.filter((row) => row.account_status === 'active').length;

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
      {galat ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {galat}
        </Alert>
      ) : null}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
          gap: '12px',
          mb: '20px',
        }}
      >
        <ModernStatCard label="Total akun" value={String(baris.length)} icon="group" caption="Seluruh role" />
        <ModernStatCard label="Administrator" value={String(jumlahAdmin)} icon="verified_user" accent={MODERN.primary} caption="Akses penuh" />
        <ModernStatCard label="Akun siswa" value={String(jumlahSiswa)} icon="school" accent={MODERN.success} caption="Role tunggal mahasiswa" />
        <ModernStatCard label="Akun aktif" value={String(jumlahAktif)} icon="person" accent={MODERN.info} caption="Dapat login" />
      </Box>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <ModernCard
            title={t('users.daftar')}
            subtitle={t('users.daftarSub', { jumlah: baris.length })}
            fullHeight
          >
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
                <Box sx={{ display: 'flex', gap: '4px' }}>
                  <ModernRowButton
                    icon="visibility"
                    label="Lihat"
                    ariaLabel={`Lihat rincian akun ${row.name ?? row.id}`}
                    onClick={() => setTerpilih(row)}
                  />
                  <ModernRowButton
                    icon="send"
                    label="Kredensial"
                    ariaLabel={`Kirim kredensial ${row.name ?? row.id}`}
                    onClick={() => bukaKredensial(row)}
                  />
                </Box>
              )}
              emptyText="Belum ada pengguna"
              loading={usersQuery.isLoading}
            />
          </ModernCard>
        </Grid>

        {terpilih ? (
          <Grid size={{ xs: 12, lg: 4 }}>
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
                <ModernInfoRow
                  label="Data Peserta"
                  value={terpilih.siswa ? `${terpilih.siswa.nama} (#${terpilih.siswa.id})` : null}
                  hint={
                    terkunci(terpilih)
                      ? 'Role terkunci: semua mahasiswa memakai satu role "Siswa".'
                      : undefined
                  }
                />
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
                  Akun siswa dibuat lewat “Buat akun mahasiswa” di panel bawah halaman ini — proses
                  itu sekaligus menautkan akun ke baris peserta. Akun bertaut tidak bisa dipindah ke
                  role petugas (server menolak dengan <code>ROLE_SISWA_LOCKED</code>).
                </Box>
              </Box>

              <Button
                variant="text"
                onClick={() => setTerpilih(null)}
                sx={{ mt: '8px', textTransform: 'none' }}
              >
                Tutup rincian
              </Button>
            </ModernCard>
          </Grid>
        ) : null}
      </Grid>

      <Box sx={{ mt: '16px' }}>
        <AkunSiswaPanel />
      </Box>

      <CredentialModal
        open={Boolean(kredensialTarget)}
        delivery={delivery}
        loading={credentialMutation.isPending}
        error={kredensialError}
        onClose={() => {
          setKredensialTarget(null);
          setDelivery(null);
          setKredensialError(null);
        }}
        onRetry={() => {
          if (kredensialTarget) credentialMutation.mutate(kredensialTarget.id);
        }}
      />
    </ModernPage>
  );
}
