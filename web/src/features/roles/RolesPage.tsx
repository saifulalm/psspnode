import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernTable } from '../../components/modern/ModernTable';
import { ModernRowButton } from '../../components/modern/ModernRowButton';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { type LegacyColumn } from '../../components/DataTable';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { fetchRoles, perbaruiMetaRole, type RoleRingkas } from './roleApi';

/**
 * Halaman Roles — registry peran aplikasi.
 *
 * Menampilkan seluruh peran beserta: nama tampilan, deskripsi, jumlah
 * halaman/aksi yang boleh diakses, dan jumlah akun yang memakainya.
 *
 * **Role siswa tunggal.** Seluruh mahasiswa memakai satu role `siswa`;
 * akun yang tertaut ke baris `siswa` terkunci pada role itu (server
 * menolak dengan `ROLE_SISWA_LOCKED`), jadi halaman ini tidak
 * menawarkan role lain untuk tipe akun tersebut.
 *
 * Yang bisa disunting: **nama tampilan & deskripsi** saja. Hak aksesnya
 * ditegakkan dari kode (`ROLE_PAGES`) demi paritas legacy — mengubahnya
 * dari UI hanya mengubah tampilan tabel `role_permissions`.
 */

/** Baris tabel role — `id` dipakai ModernTable sebagai kunci baris. */
interface RoleBaris extends RoleRingkas {
  id: string;
}

/** Dialog ubah nama tampilan & deskripsi role. */
function DialogMetaRole({
  role,
  onTutup,
}: {
  role: RoleRingkas | null;
  onTutup: () => void;
}) {
  const client = useQueryClient();
  const [nama, setNama] = useState(role?.label ?? '');
  const [deskripsi, setDeskripsi] = useState(role?.description ?? '');
  const [galat, setGalat] = useState<string | null>(null);

  const simpan = useMutation({
    mutationFn: () =>
      perbaruiMetaRole(role!.role, { display_name: nama, description: deskripsi }),
    onSuccess: async () => {
      setGalat(null);
      await client.invalidateQueries({ queryKey: ['roles'] });
      onTutup();
    },
    onError: (error: Error) => setGalat(pesanGalat(error, 'Gagal menyimpan metadata role')),
  });

  if (!role) return null;

  return (
    <Box
      role="dialog"
      aria-label={`Ubah metadata role ${role.label}`}
      sx={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,.45)',
        display: 'grid',
        placeItems: 'center',
        p: '20px',
        zIndex: 1300,
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onTutup();
      }}
    >
      <ModernCard title={`Ubah role ${role.label}`} subtitle={`Kunci ACL: ${role.role}`}>
        <Box sx={{ display: 'grid', gap: '12px' }}>
          <TextField
            size="small"
            label="Nama tampilan"
            value={nama}
            onChange={(event) => setNama(event.target.value)}
            slotProps={{ htmlInput: { 'aria-label': 'Nama tampilan role' } }}
          />
          <TextField
            size="small"
            label="Deskripsi"
            value={deskripsi}
            onChange={(event) => setDeskripsi(event.target.value)}
            multiline
            minRows={2}
            slotProps={{ htmlInput: { 'aria-label': 'Deskripsi role' } }}
          />
          {galat ? <Alert severity="error">{galat}</Alert> : null}
          <Box sx={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <Button onClick={onTutup} sx={{ textTransform: 'none' }}>
              Batal
            </Button>
            <Button
              variant="contained"
              disableElevation
              disabled={simpan.isPending || nama.trim() === ''}
              onClick={() => simpan.mutate()}
              sx={{ textTransform: 'none' }}
            >
              {simpan.isPending ? 'Menyimpan…' : 'Simpan'}
            </Button>
          </Box>
        </Box>
      </ModernCard>
    </Box>
  );
}

/** Halaman Roles. */
export function RolesPage() {
  const [terpilih, setTerpilih] = useState<RoleRingkas | null>(null);

  const roles = useQuery({
    queryKey: ['roles', 'registry'],
    queryFn: async () => (await fetchRoles()).data ?? [],
  });

  const daftar: RoleBaris[] = (roles.data ?? []).map((item) => ({ ...item, id: item.role }));
  const roleSiswa = daftar.find((item) => item.role_siswa);

  const kolom: LegacyColumn<RoleBaris>[] = [
    {
      field: 'label',
      header: 'Role',
      render: (row) => (
        <Box sx={{ minWidth: 0 }}>
          <Typography component="span" sx={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: MODERN.text }}>
            {row.label}
          </Typography>
          <Typography component="span" sx={{ display: 'block', fontSize: '0.75rem', color: MODERN.textMuted }}>
            {row.role}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'description',
      header: 'Deskripsi',
      render: (row) => (
        <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
          {row.description}
        </Typography>
      ),
    },
    {
      field: 'jumlah_halaman',
      header: 'Halaman',
      render: (row) => (
        <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
          {row.jumlah_halaman}
          {row.jumlah_halaman_terblokir > 0 ? (
            <Typography
              component="span"
              sx={{ fontSize: '11px', color: MODERN.warning, ml: '6px' }}
              title="Dibatasi server untuk role ini"
            >
              +{row.jumlah_halaman_terblokir} diblokir
            </Typography>
          ) : null}
        </Typography>
      ),
    },
    {
      field: 'jumlah_aksi',
      header: 'Aksi',
      render: (row) => (
        <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
          {row.jumlah_aksi}
        </Typography>
      ),
    },
    {
      field: 'jumlah_akun',
      header: 'Akun',
      render: (row) => (
        <ModernStatusChip value={`${row.jumlah_akun} akun`} />
      ),
    },
    {
      field: 'role_siswa',
      header: 'Jenis',
      render: (row) =>
        row.role_siswa ? (
          <ModernStatusChip value="Role mahasiswa" />
        ) : (
          <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            Petugas
          </Typography>
        ),
    },
  ];

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow="Administrasi"
        title="Roles"
        subtitle="Daftar peran aplikasi beserta cakupan halaman dan jumlah akun pemakainya."
      />

      {roles.error ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {pesanGalat(roles.error, 'Gagal memuat daftar role')}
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
        <ModernStatCard label="Jumlah role" value={String(daftar.length || '—')} icon="verified_user" caption="Seluruh peran" />
        <ModernStatCard label="Role petugas" value={String(daftar.filter((item) => !item.role_siswa).length || '—')} icon="group" accent={MODERN.info} caption="Non-mahasiswa" />
        <ModernStatCard label="Role mahasiswa" value={roleSiswa ? '1' : '—'} icon="school" accent={MODERN.success} caption="Tunggal untuk semua mahasiswa" />
        <ModernStatCard label="Akun siswa" value={String(roleSiswa?.jumlah_akun ?? '—')} icon="person" accent={MODERN.warning} caption="Terhubung ke data peserta" />
      </Box>

      <ModernCard
        title="Daftar role"
        subtitle="Kunci ACL (kode internal) tidak dapat diubah. Nama tampilan dan deskripsi bisa disunting administrator."
        action={
          <Button size="small" onClick={() => void roles.refetch()} sx={{ textTransform: 'none' }}>
            Muat ulang
          </Button>
        }
      >
        <ModernTable
          rows={daftar}
          columns={kolom}
          total={daftar.length}
          page={1}
          limit={Math.max(daftar.length, 1)}
          onPageChange={() => {}}
          onLimitChange={() => {}}
          onSortChange={() => {}}
          actionColumn={(row) => (
            <ModernRowButton
              icon="edit"
              label="Ubah"
              ariaLabel={`Ubah metadata role ${row.label}`}
              onClick={() => setTerpilih(row)}
            />
          )}
          loading={roles.isLoading}
          emptyText="Belum ada role terdaftar."
        />
      </ModernCard>

      <Box
        sx={{
          mt: '16px',
          p: '14px 16px',
          borderRadius: `${MODERN_RADIUS.control}px`,
          background: MODERN.surfaceMuted,
          border: `1px solid ${MODERN.border}`,
        }}
      >
        <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textTable, m: 0 }}>
          <strong>Role mahasiswa tunggal.</strong> Seluruh peserta memakai role <code>siswa</code>. Akun yang
          sudah tertaut ke baris peserta terkunci pada role ini — server menolak perubahan role dengan
          <code> ROLE_SISWA_LOCKED</code> supaya data peserta tak kehilangan pemilik.
        </Typography>
      </Box>

      {/* `key` memaksa remount saat role berganti — state lokal ikut
          ter-reset ke nilai role yang baru. */}
      <DialogMetaRole key={terpilih?.role ?? 'kosong'} role={terpilih} onTutup={() => setTerpilih(null)} />
    </ModernPage>
  );
}
