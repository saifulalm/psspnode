import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from './AuthContext';
import { useAksesSiswa } from './useAksesSiswa';
import { RUTE } from '../lib/rute';

/**
 * Penjaga rute berfitur untuk akun siswa.
 *
 * Siswa yang fiturnya dimatikan administrator tidak boleh masuk lewat URL
 * langsung — diarahkan kembali ke portal. Role petugas tidak dibatasi di sini;
 * batas mereka sudah ditetapkan matriks ACL (`requirePermission`).
 *
 * Menyembunyikan menu bukan penjaga tunggal: server tetap menolak endpoint
 * modul itu dengan 403.
 *
 * @param page Nama halaman ACL, mis. `beasiswa`.
 */
export function PenjagaFiturSiswa({ page, children }: { page: string; children: ReactNode }) {
  const { user } = useAuth();
  const { bolehHalaman, isLoading } = useAksesSiswa();
  const siswa = user?.roles?.trim().toLowerCase() === 'siswa';

  if (!siswa) return <>{children}</>;
  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }} aria-busy="true">
        <CircularProgress size={28} />
      </Box>
    );
  }
  if (!bolehHalaman(page)) return <Navigate to={RUTE.portal} replace />;
  return <>{children}</>;
}
