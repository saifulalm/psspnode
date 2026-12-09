import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';

/**
 * Halaman `/login` untuk pengguna yang sudah masuk.
 *
 * Akun yang sudah punya sesi tidak perlu melihat formulir lagi; halaman ini
 * mengembalikan mereka ke beranda sesuai role sambil menampilkan indikator
 * singkat. Tetap berupa halaman nyata supaya `/login` tidak pernah kosong.
 */
export function LoginSaatMasuk() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const siswa = user?.roles?.trim().toLowerCase() === 'siswa';

  useEffect(() => {
    navigate(siswa ? '/portal' : '/', { replace: true });
  }, [navigate, siswa]);

  return (
    <Box sx={{ display: 'flex', minHeight: '40vh', alignItems: 'center', justifyContent: 'center' }}>
      <CircularProgress />
    </Box>
  );
}
