import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  IconButton,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernEmptyState } from '../../components/modern/ModernEmptyState';
import { useSnackbar } from '../../components/SnackbarHost';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../auth/AuthContext';
import { NAV_ITEMS } from '@pssp/shared';
import {
  createStudentAccount,
  fetchAccounts,
  fetchPermissionMatrix,
  fetchStudentOptions,
  fetchStudentTotal,
  labelRole,
  resendCredentials,
  ROLE_OPTIONS,
  updateRole,
  type AccountRow,
  type CredentialDelivery,
} from './api';
import { CredentialModal } from './CredentialModal';

/**
 * Halaman Roles & Akses (administrator).
 *
 * Tiga tugas, satu layar:
 * 1. melihat 4 akun beserta role-nya dan mengubah role,
 * 2. mengirim ulang kredensial lewat email / WhatsApp yang terdaftar,
 * 3. membuat akun login untuk mahasiswa yang belum punya.
 *
 * Server tetap penjaga tunggal: setiap mutasi dijaga
 * `requirePermission('users', 'edit'/'accountedit')`.
 */

/** Kolom matriks akses — role yang punya akun di aplikasi ini. */
const MATRIX_ROLES = ['administrator', 'provinsi', 'kabkota', 'siswa'] as const;

/** Label halaman yang tidak ada di NAV_ITEMS. */
const PAGE_LABELS: Record<string, string> = {
  users: 'Manajemen User',
  roles: 'Roles',
  role_permissions: 'Role Permissions',
  home: 'Dashboard',
};

/** Delegasi status akun ke bahasa manusia. */
function labelStatus(status: string): string {
  return status === 'active' ? 'Aktif' : status === 'inactive' ? 'Nonaktif' : status;
}

/** Inisial untuk avatar teks. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Chip role berwarna sesuai tingkat akses. */
function RolePill({ role }: { role: string }) {
  const admin = role === 'administrator';
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        px: '10px',
        py: '3px',
        borderRadius: `${MODERN_RADIUS.chip}px`,
        fontSize: '0.75rem',
        fontWeight: 700,
        color: admin ? MODERN.primary : MODERN.textTable,
        background: admin ? MODERN.primaryLight : MODERN.surfaceMuted,
        border: `1px solid ${admin ? '#D6E2FF' : MODERN.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <span className="material-icons" style={{ fontSize: 14 }}>
        {admin ? 'shield' : role === 'siswa' ? 'school' : 'badge'}
      </span>
      {labelRole(role)}
    </Box>
  );
}

/** Halaman Roles & Akses. */
export function RolesPage() {
  const { t } = useI18n();
  const { user, can } = useAuth();
  const { show } = useSnackbar();
  const queryClient = useQueryClient();

  const bolehKelola = can('users', 'edit');

  const accounts = useQuery({
    queryKey: ['roles', 'accounts'],
    queryFn: async () => (await fetchAccounts()).data ?? [],
  });

  const matrix = useQuery({
    queryKey: ['roles', 'matrix'],
    queryFn: async () => (await fetchPermissionMatrix()).data.matrix,
    enabled: bolehKelola,
  });

  // Jumlah mahasiswa aktif — angka nyata, bukan konstanta tampilan.
  const siswaTotal = useQuery({
    queryKey: ['roles', 'siswa-total'],
    queryFn: fetchStudentTotal,
    enabled: bolehKelola,
  });

  const [cari, setCari] = useState('');
  const [cariAktif, setCariAktif] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setCariAktif(cari.trim()), 300);
    return () => clearTimeout(timer);
  }, [cari]);

  const studentOptions = useQuery({
    queryKey: ['roles', 'students', cariAktif],
    queryFn: async () => (await fetchStudentOptions(cariAktif)).data ?? [],
    enabled: bolehKelola && cariAktif.length >= 2,
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) => updateRole(id, role),
    onSuccess: (response, variables) => {
      show(`Role ${variables.role === 'administrator' ? 'Administrator' : labelRole(variables.role)} tersimpan.`);
      void queryClient.invalidateQueries({ queryKey: ['roles', 'accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['roles', 'matrix'] });
      return response;
    },
    onError: (error) => show(pesanGalat(error, 'Gagal mengubah role'), 'error'),
  });

  const [kredensial, setKredensial] = useState<{ target: AccountRow | null; nama: string } | null>(
    null,
  );
  const [delivery, setDelivery] = useState<CredentialDelivery | null>(null);
  const [kredensialError, setKredensialError] = useState<string | null>(null);

  const credentialMutation = useMutation({
    mutationFn: (id: number) => resendCredentials(id),
    onSuccess: (response) => {
      setDelivery(response.data);
      setKredensialError(null);
    },
    onError: (error) => setKredensialError(pesanGalat(error, 'Gagal menyiapkan kredensial')),
  });

  const createMutation = useMutation({
    mutationFn: (siswaId: number) => createStudentAccount(siswaId),
    onSuccess: (response) => {
      const created = response.data;
      const row =
        accounts.data?.find((item) => item.id === created.id) ?? {
          id: created.id,
          name: created.name,
          email: created.email,
          phone: null,
          roles: 'siswa',
          provinsi: null,
          kabkota: null,
          account_status: 'active',
          email_status: 'verified',
          created_at: null,
          siswa: null,
        };
      show(
        created.created ? `Akun siswa dibuat untuk ${created.name}.` : `Akun ${created.name} sudah ada — ditautkan.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['roles', 'accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['roles', 'students'] });
      bukaKredensial(row);
    },
    onError: (error) => show(pesanGalat(error, 'Gagal membuat akun siswa'), 'error'),
  });

  function bukaKredensial(row: AccountRow) {
    setKredensial({ target: row, nama: row.name });
    setDelivery(null);
    setKredensialError(null);
    credentialMutation.mutate(row.id);
  }

  function tutupKredensial() {
    setKredensial(null);
    setDelivery(null);
    setKredensialError(null);
  }

  const daftar = accounts.data ?? [];
  const jumlahAdmin = daftar.filter((row) => row.roles === 'administrator').length;
  const jumlahSiswa = daftar.filter((row) => row.roles === 'siswa').length;

  /** Baris matriks: halaman dari menu + halaman akun. */
  const barisMatriks = useMemo(() => {
    const pages = new Set<string>();
    for (const item of NAV_ITEMS) pages.add(item.page);
    for (const page of Object.keys(PAGE_LABELS)) pages.add(page);
    return [...pages].map((page) => {
      const nav = NAV_ITEMS.find((item) => item.page === page);
      const label = nav?.label ?? PAGE_LABELS[page] ?? page;
      return { page, label };
    });
  }, []);

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow={t('roles.eyebrow').toUpperCase()}
        title={t('roles.judul')}
        subtitle={t('roles.sub')}
        meta={
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <RolePill role={user?.roles ?? 'administrator'} />
            <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              Perubahan role berlaku langsung setelah disimpan.
            </Typography>
          </Box>
        }
      />

      {accounts.error ? (
        <Alert
          severity="error"
          role="alert"
          sx={{ mb: '16px' }}
          action={
            <Button color="inherit" size="small" onClick={() => void accounts.refetch()}>
              Coba lagi
            </Button>
          }
        >
          {pesanGalat(accounts.error, 'Gagal memuat akun')}
        </Alert>
      ) : null}

      <Box
        sx={{
          display: 'grid',
          gap: '12px',
          gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
          mb: '16px',
        }}
      >
        <ModernStatCard label="Total akun" value={accounts.isLoading ? '—' : String(daftar.length)} icon="group" caption="Seluruh role" />
        <ModernStatCard label="Administrator" value={accounts.isLoading ? '—' : String(jumlahAdmin)} icon="shield" caption="Akses penuh" accent={MODERN.primary} />
        <ModernStatCard label="Akun siswa" value={accounts.isLoading ? '—' : String(jumlahSiswa)} icon="school" caption="Portal read-only" accent={MODERN.success} />
        <ModernStatCard label="Mahasiswa" value={siswaTotal.isLoading ? '—' : String(siswaTotal.data ?? 0)} icon="people" caption="Data aktif" accent={MODERN.info} />
      </Box>

      <Box sx={{ display: 'grid', gap: '16px', gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1.55fr) minmax(0, 1fr)' } }}>
        <ModernCard
          title={t('roles.akun')}
          subtitle={t('roles.akunSub')}
          action={
            <IconButton
              aria-label="Muat ulang daftar akun"
              onClick={() => void accounts.refetch()}
              size="small"
            >
              <span className="material-icons" style={{ fontSize: 20 }}>refresh</span>
            </IconButton>
          }
        >
          {accounts.isLoading ? (
            <Box aria-busy="true" sx={{ display: 'grid', gap: '10px', p: '16px' }}>
              {[0, 1, 2, 3].map((key) => (
                <Skeleton key={key} variant="rounded" height={74} />
              ))}
            </Box>
          ) : daftar.length === 0 ? (
            <ModernEmptyState
              icon="group_off"
              title={t('roles.kosong')}
              description="Jalankan seed akun atau buat akun mahasiswa dari panel di samping."
            />
          ) : (
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {daftar.map((row, index) => {
                const sendiri = user?.id === row.id;
                const sibuk =
                  roleMutation.isPending && roleMutation.variables?.id === row.id;
                return (
                  <Box
                    component="li"
                    key={row.id}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) auto' },
                      gap: '12px',
                      alignItems: 'center',
                      px: '16px',
                      py: '14px',
                      borderTop: index === 0 ? 'none' : `1px solid ${MODERN.rowDivider}`,
                    }}
                  >
                    <Box sx={{ display: 'flex', gap: '12px', alignItems: 'center', minWidth: 0 }}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          flex: '0 0 auto',
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          fontWeight: 800,
                          fontSize: '0.8125rem',
                          color: MODERN.primary,
                          background: MODERN.primaryLight,
                        }}
                      >
                        {initials(row.name)}
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', color: MODERN.text }}>
                            {row.name}
                          </Typography>
                          {sendiri ? (
                            <Typography sx={{ fontSize: '0.6875rem', fontWeight: 700, color: MODERN.textMuted }}>
                              (Anda)
                            </Typography>
                          ) : null}
                        </Box>
                        <Typography
                          sx={{
                            fontSize: '0.8125rem',
                            color: MODERN.textMuted,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.email}
                        </Typography>
                        <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap', mt: '6px', alignItems: 'center' }}>
                          <RolePill role={row.roles} />
                          <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                            {labelStatus(row.account_status)}
                            {row.siswa ? ` · ${row.siswa.nama}` : ''}
                          </Typography>
                        </Box>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: { xs: 'flex-start', sm: 'flex-end' } }}>
                      <TextField
                        select
                        size="small"
                        label="Role"
                        value={ROLE_OPTIONS.some((option) => option.value === row.roles) ? row.roles : ''}
                        onChange={(event) => roleMutation.mutate({ id: row.id, role: event.target.value })}
                        disabled={!bolehKelola || sendiri || sibuk}
                        slotProps={{
                          htmlInput: { 'aria-label': `Role untuk ${row.name}` },
                          select: { native: true },
                        }}
                        sx={{ minWidth: 148, background: MODERN.surface }}
                      >
                        {ROLE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </TextField>
                      <Button
                        variant="outlined"
                        size="small"
                        disabled={!bolehKelola || kredensial?.target?.id === row.id}
                        onClick={() => bukaKredensial(row)}
                        startIcon={<span className="material-icons">outgoing_mail</span>}
                        sx={{
                          textTransform: 'none',
                          minHeight: 44,
                          whiteSpace: 'nowrap',
                          borderColor: MODERN.border,
                          color: MODERN.textTable,
                        }}
                      >
                        Kirim kredensial
                      </Button>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </ModernCard>

        <Box sx={{ display: 'grid', gap: '16px', alignContent: 'start' }}>
          <ModernCard
            title={t('roles.buat')}
            subtitle={t('roles.buatSub')}
          >
            <Box sx={{ p: '16px', display: 'grid', gap: '12px' }}>
              <TextField
                size="small"
                fullWidth
                label="Cari mahasiswa"
                placeholder="Mis. Davidson atau siswa211@…"
                value={cari}
                onChange={(event) => setCari(event.target.value)}
                slotProps={{
                  htmlInput: { 'aria-describedby': 'cari-mahasiswa-hint', autoComplete: 'off' },
                }}
              />
              <Typography id="cari-mahasiswa-hint" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                Ketik minimal 2 karakter. Hasil dibatasi 10 mahasiswa.
              </Typography>

              {studentOptions.isFetching ? (
                <Skeleton variant="rounded" height={64} />
              ) : studentOptions.error ? (
                <Alert severity="error">{pesanGalat(studentOptions.error, 'Gagal mencari mahasiswa')}</Alert>
              ) : cariAktif.length < 2 ? (
                <Box sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                  Mulai mengetik untuk melihat kandidat.
                </Box>
              ) : studentOptions.data?.length === 0 ? (
                <Box sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                  Tidak ada mahasiswa yang cocok dengan “{cariAktif}”.
                </Box>
              ) : (
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: '8px' }}>
                  {studentOptions.data?.map((option) => (
                    <Box
                      component="li"
                      key={option.id}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        p: '10px 12px',
                        border: `1px solid ${MODERN.border}`,
                        borderRadius: `${MODERN_RADIUS.control}px`,
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 700 }} noWrap>
                          {option.nama}
                        </Typography>
                        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }} noWrap>
                          {option.email}
                          {option.hasAccount ? ' · sudah punya akun' : ''}
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        variant={option.hasAccount ? 'text' : 'contained'}
                        onClick={() => createMutation.mutate(option.id)}
                        disabled={createMutation.isPending}
                        sx={{ textTransform: 'none', minHeight: 40, whiteSpace: 'nowrap' }}
                      >
                        {option.hasAccount ? 'Tautkan' : 'Buat akun'}
                      </Button>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </ModernCard>

          <ModernCard title={t('roles.kirim')} subtitle={t('roles.kirimSub')}>
            <Box sx={{ p: '16px', display: 'grid', gap: '8px', fontSize: '0.8125rem', color: MODERN.textTable }}>
              <Box sx={{ display: 'flex', gap: '8px' }}>
                <span className="material-icons" style={{ fontSize: 18, color: MODERN.primary }}>lock_reset</span>
                <span>Tautan atur-ulang berlaku 24 jam. Kata sandi lama tetap berlaku sampai tautan dipakai.</span>
              </Box>
              <Box sx={{ display: 'flex', gap: '8px' }}>
                <span className="material-icons" style={{ fontSize: 18, color: MODERN.primary }}>verified_user</span>
                <span>Server belum punya SMTP/WhatsApp gateway — pesan dikirim dari aplikasi Anda sendiri lewat tombol yang tersedia.</span>
              </Box>
            </Box>
          </ModernCard>
        </Box>
      </Box>

      <Box sx={{ mt: '16px' }}>
        <ModernCard
          title={t('roles.matriks')}
          subtitle={t('roles.matriksSub')}
        >
          {matrix.isLoading ? (
            <Box sx={{ p: '16px' }}>
              <Skeleton variant="rounded" height={180} />
            </Box>
          ) : matrix.error ? (
            <Box sx={{ p: '16px' }}>
              <Alert severity="error">{pesanGalat(matrix.error, 'Gagal memuat matriks akses')}</Alert>
            </Box>
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Box
                component="table"
                sx={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: 520,
                  fontSize: '0.8125rem',
                  '& th, & td': { textAlign: 'left', px: '16px', py: '10px' },
                  '& tbody tr:nth-of-type(odd)': { background: MODERN.canvas },
                  '& thead th': {
                    position: 'sticky',
                    top: 0,
                    background: MODERN.surface,
                    borderBottom: `1px solid ${MODERN.border}`,
                    fontSize: '0.6875rem',
                    letterSpacing: '.06em',
                    textTransform: 'uppercase',
                    color: MODERN.textMuted,
                    fontWeight: 700,
                  },
                }}
              >
                <thead>
                  <tr>
                    <th scope="col">Halaman</th>
                    {MATRIX_ROLES.map((role) => (
                      <th scope="col" key={role}>
                        {labelRole(role)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {barisMatriks.map((row) => (
                    <tr key={row.page}>
                      <th scope="row" style={{ fontWeight: 600, color: MODERN.text }}>
                        {row.label}
                      </th>
                      {MATRIX_ROLES.map((role) => {
                        const actions = matrix.data?.[role]?.[row.page] ?? [];
                        const bisaLihat = actions.includes('list') || actions.includes('view');
                        const bisaKelola = actions.some((action) =>
                          ['add', 'edit', 'delete', 'editfield', 'import_data'].includes(action),
                        );
                        return (
                          <td key={role}>
                            {bisaLihat ? (
                              <span style={{ color: MODERN.success, fontWeight: 700 }}>
                                Lihat{bisaKelola ? ' · kelola' : ''}
                              </span>
                            ) : (
                              <span style={{ color: MODERN.textMuted }} aria-label="Tidak ada akses">
                                —
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          )}
        </ModernCard>
      </Box>

      <CredentialModal
        open={Boolean(kredensial)}
        delivery={delivery}
        loading={credentialMutation.isPending}
        error={kredensialError}
        onClose={tutupKredensial}
        onRetry={() => {
          if (kredensial?.target) credentialMutation.mutate(kredensial.target.id);
        }}
      />
    </ModernPage>
  );
}
