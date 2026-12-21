import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernStatusTabs } from '../../components/modern/ModernStatusTabs';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import {
  fetchAksiMatriks,
  fetchRoleMatrix,
  fetchRoles,
  fetchSelisihMatriks,
  sinkronkanMatriks,
  type RoleRingkas,
} from './roleApi';

/**
 * Halaman Role Permissions — matriks hak akses yang bisa diperiksa.
 *
 * **Sumber kebenaran tetap kode.** `ROLE_PAGES` di `@pssp/shared` adalah
 * satu-satunya yang MENEGAKKAN akses (`requirePermission`). Tabel
 * `role_permissions` di database hanya cermin tampilan — itu sebabnya
 * halaman ini menyediakan "Sinkronkan ke database": menyalin matriks kode
 * ke tabel supaya yang dibaca administrator sama dengan yang ditegakkan
 * server.
 *
 * Tampilan: pilih satu role, lalu tabel halaman × aksi. Differences
 * antara kode dan isi tabel ditampilkan apa adanya supaya administrator
 * tahu kalau tabelnya belum sinkron.
 */

/** Halaman "Akses Siswa" — dibedakan karena punya gate per-siswa. */
const HALAMAN_KHUSUS: Record<string, string> = {
  'akses-siswa': 'Akses Siswa (dikunci per peserta, bukan per role)',
};

/** Halaman Role Permissions. */
export function RolePermissionsPage() {
  const client = useQueryClient();
  const [role, setRole] = useState<string>('administrator');

  const roles = useQuery({
    queryKey: ['roles', 'registry'],
    queryFn: async () => (await fetchRoles()).data ?? [],
  });

  const aksi = useQuery({
    queryKey: ['roles', 'matrix', 'aksi'],
    queryFn: async () => (await fetchAksiMatriks()).data ?? [],
  });

  const matrix = useQuery({
    queryKey: ['roles', 'matrix', role],
    queryFn: async () => (await fetchRoleMatrix(role)).data,
    enabled: Boolean(role),
  });

  const selisih = useQuery({
    queryKey: ['roles', 'matrix', 'selisih'],
    queryFn: async () => (await fetchSelisihMatriks()).data ?? [],
  });

  const sinkron = useMutation({
    mutationFn: () => sinkronkanMatriks(),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['roles'] });
      await client.refetchQueries({ queryKey: ['roles', 'matrix', 'selisih'] });
    },
  });

  const daftarRole = roles.data ?? [];
  const daftarAksi = aksi.data ?? [];
  const baris = matrix.data?.halaman ?? [];
  const daftarSelisih = selisih.data ?? [];

  const totalSelisih = useMemo(() => daftarSelisih.length, [daftarSelisih]);

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow="Administrasi"
        title="Role Permissions"
        subtitle="Matriks hak akses per role. Yang ditegakkan server adalah matriks di kode; tabel database adalah cermin tampilan."
        actions={
          <Button
            variant="outlined"
            disableElevation
            disabled={sinkron.isPending}
            onClick={() => sinkron.mutate()}
            sx={{ textTransform: 'none' }}
          >
            {sinkron.isPending ? 'Menyinkronkan…' : 'Sinkronkan ke database'}
          </Button>
        }
      />

      {sinkron.isSuccess ? (
        <Alert severity="success" sx={{ mb: '16px' }}>
          Tabel `role_permissions` disinkronkan: {sinkron.data?.data.ditulis ?? 0} baris ditulis,{' '}
          {sinkron.data?.data.dihapus ?? 0} baris lama dihapus.
        </Alert>
      ) : null}
      {sinkron.error ? (
        <Alert severity="error" sx={{ mb: '16px' }}>
          {pesanGalat(sinkron.error, 'Gagal menyinkronkan matriks')}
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
        <ModernStatCard label="Jumlah role" value={String(daftarRole.length || '—')} icon="verified_user" caption="Dalam matriks" />
        <ModernStatCard label="Aksi tersedia" value={String(daftarAksi.length || '—')} icon="done_all" accent={MODERN.info} caption="Kolom matriks" />
        <ModernStatCard label="Halaman terdata" value={String(baris.length || '—')} icon="view_module" accent={MODERN.success} caption="Per role" />
        <ModernStatCard
          label="Selisih vs database"
          value={String(totalSelisih)}
          icon="table_chart"
          accent={totalSelisih > 0 ? MODERN.warning : MODERN.success}
          caption={totalSelisih > 0 ? 'Tabel belum sinkron' : 'Tabel sinkron'}
        />
      </Box>

      <ModernCard
        title="Pilih role"
        subtitle="Setiap role punya matriks halaman × aksi sendiri. Role `siswa` hanya untuk data pribadi di portal."
      >
        <ModernStatusTabs
          label="Role:"
          value={role}
          onChange={setRole}
          tabs={daftarRole.map((item: RoleRingkas) => ({
            value: item.role,
            label: item.label,
            count: item.jumlah_aksi,
          }))}
        />
      </ModernCard>

      <Box sx={{ mt: '16px' }}>
        <ModernCard
          title={`Matriks akses — ${matrix.data?.label ?? role}`}
          subtitle={matrix.data?.description}
          action={
            <Button size="small" onClick={() => void matrix.refetch()} sx={{ textTransform: 'none' }}>
              Muat ulang
            </Button>
          }
        >
          {matrix.error ? (
            <Alert severity="error">{pesanGalat(matrix.error, 'Gagal memuat matriks role')}</Alert>
          ) : (
            <Box sx={{ overflowX: 'auto' }}>
              <Box
                component="table"
                sx={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: 640,
                  fontSize: '0.8125rem',
                  '& th, & td': { textAlign: 'left', px: '12px', py: '8px' },
                  '& tbody tr:nth-of-type(odd)': { background: MODERN.canvas },
                  '& thead th': {
                    position: 'sticky',
                    top: 0,
                    background: MODERN.surface,
                    borderBottom: `1px solid ${MODERN.border}`,
                    fontSize: '11px',
                    letterSpacing: '.06em',
                    textTransform: 'uppercase',
                    color: MODERN.textMuted,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  },
                }}
              >
                <thead>
                  <tr>
                    <th scope="col">Halaman</th>
                    {daftarAksi.map((item) => (
                      <th scope="col" key={item.aksi}>
                        {item.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {baris.map((row) => (
                    <tr key={row.halaman}>
                      <th scope="row" style={{ fontWeight: 600, color: MODERN.text }}>
                        {row.label}
                        {HALAMAN_KHUSUS[row.halaman] ? (
                          <Typography
                            component="span"
                            sx={{ display: 'block', fontSize: '11px', color: MODERN.warning, fontWeight: 500 }}
                          >
                            {HALAMAN_KHUSUS[row.halaman]}
                          </Typography>
                        ) : null}
                      </th>
                      {daftarAksi.map((item) => {
                        const punya = row.aksi.includes(item.aksi);
                        // Halaman yang diblokir untuk role ini tak boleh
                        // tampil seolah boleh dibuka — beri tanda batas.
                        const diblokir = row.dibatasi && punya;
                        return (
                          <td key={item.aksi}>
                            {diblokir ? (
                              <span
                                style={{ color: MODERN.warning, fontWeight: 700 }}
                                title="Dibatasi server: role ini tak dapat membuka halaman tersebut"
                              >
                                ⊘
                              </span>
                            ) : punya ? (
                              <span style={{ color: MODERN.success, fontWeight: 700 }}>✓</span>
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
              <Typography
                component="p"
                sx={{ mt: '10px', fontSize: '11px', color: MODERN.textMuted }}
              >
                ✓ diizinkan · — tak diizinkan · ⊘ diizinkan di matriks legacy
                tapi diblokir server untuk role ini
              </Typography>
            </Box>
          )}
        </ModernCard>
      </Box>

      <Box sx={{ mt: '16px' }}>
        <ModernCard
          title="Selisih kode vs tabel database"
          subtitle="Tabel `role_permissions` tidak dipakai untuk gating. Selisih di bawah berarti tabel belum mencerminkan matriks kode."
        >
          {selisih.error ? (
            <Alert severity="error">{pesanGalat(selisih.error, 'Gagal memuat selisih matriks')}</Alert>
          ) : daftarSelisih.length === 0 ? (
            <Box
              sx={{
                p: '14px',
                borderRadius: `${MODERN_RADIUS.control}px`,
                background: MODERN.successLight,
                border: `1px solid ${MODERN.success}22`,
              }}
            >
              <Typography sx={{ fontSize: '0.8125rem', color: MODERN.success, m: 0 }}>
                Tabel database sudah mencerminkan matriks kode. Tak ada selisih.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: '6px' }}>
              {daftarSelisih.slice(0, 60).map((item) => (
                <Typography key={`${item.role}-${item.halaman}-${item.aksi}`} sx={{ fontSize: '0.8125rem', color: MODERN.textTable, m: 0 }}>
                  <code>{item.role}</code> · {item.halaman} · {item.aksi} — hanya ada di{' '}
                  {item.hanya_di === 'kode' ? 'kode' : 'database'}
                </Typography>
              ))}
              {daftarSelisih.length > 60 ? (
                <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, m: 0 }}>
                  … dan {daftarSelisih.length - 60} selisih lain. Tekan “Sinkronkan ke database” untuk
                  menyelaraskan.
                </Typography>
              ) : null}
            </Box>
          )}
        </ModernCard>
      </Box>
    </ModernPage>
  );
}
