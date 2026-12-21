import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { ApiError, apiPost } from '../../api/client';
import { LEGACY, LEGACY_GRADIENT } from '../../theme/legacyTokens';

/**
 * Halaman ganti kata sandi untuk akun yang dibuat otomatis.
 *
 * Konteks: akun siswa yang belum punya kredensial dibuat dari profilnya
 * dengan kata sandi awal. Flag `wajib_ganti_password` menyala sampai
 * pengguna mengganti kata sandinya sendiri.
 *
 * Penegakan ada di SERVER (`requirePasswordChangeDone`) — halaman ini
 * hanya memberi jalan keluar yang rapi, bukan penjaga tunggal.
 *
 * Aturan:
 * - kata sandi lama (yaitu kata sandi awal) wajib dicocokkan server,
 * - konfirmasi harus sama,
 * - setelah berhasil, sesi diperbarui dan pengguna masuk ke beranda.
 */
export function GantiPasswordPage() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();

  const [passwordLama, setPasswordLama] = useState('');
  const [password, setPassword] = useState('');
  const [cpassword, setCpassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  /** Kirim penggantian kata sandi ke server. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!passwordLama || !password || !cpassword) {
      setError('Semua kolom wajib diisi');
      return;
    }

    if (password !== cpassword) {
      setError('Konfirmasi kata sandi tidak sama');
      return;
    }

    setSubmitting(true);
    try {
      await apiPost('/api/password/ganti', {
        password_lama: passwordLama,
        password,
        cpassword,
      });

      // Muat ulang sesi supaya flag wajib-ganti ikut terputus di sisi
      // klien juga (server sudah mematikannya di controller).
      await refresh();
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fields ?? {});
      } else {
        setError('Terjadi kesalahan saat menghubungi server. Silakan coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundImage: "url('/images/banner-bg.jpg')",
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'auto',
        p: 3,
      }}
    >
      <Box
        data-testid="ganti-password-card"
        sx={{
          width: '100%',
          maxWidth: '520px',
          bgcolor: '#fff',
          borderRadius: '10px',
          boxShadow: '0 0 30px rgba(0,0,0,0.3)',
          p: 4,
        }}
      >
        <Typography
          variant="h5"
          component="h1"
          sx={{ fontWeight: 500, color: LEGACY.primary, fontSize: '22px' }}
        >
          <span className="material-icons" style={{ fontSize: 22, verticalAlign: 'middle' }}>
            lock_reset
          </span>{' '}
          Ganti Kata Sandi
        </Typography>
        <hr />

        <Typography sx={{ fontSize: '14px', color: LEGACY.bodyText, mb: 2 }}>
          Akun ini dibuat otomatis dengan kata sandi awal. Demi keamanan, Anda
          harus mengganti kata sandi sebelum memakai aplikasi.
          {user?.email ? (
            <>
              {' '}
              Akun: <strong>{user.email}</strong>.
            </>
          ) : null}
        </Typography>

        {error ? (
          <Alert severity="error" role="alert" sx={{ mb: 2 }}>
            {error}
          </Alert>
        ) : null}

        <Box component="form" onSubmit={handleSubmit} noValidate>
          <TextField
            label="Kata Sandi Saat Ini"
            type="password"
            value={passwordLama}
            onChange={(event) => setPasswordLama(event.target.value)}
            fullWidth
            required
            autoComplete="current-password"
            error={Boolean(fieldErrors.password_lama)}
            helperText={fieldErrors.password_lama}
            sx={{ mb: 2 }}
          />

          <TextField
            aria-label="Kata Sandi Baru"
            label="Kata Sandi Baru"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            fullWidth
            required
            autoComplete="new-password"
            error={Boolean(fieldErrors.password)}
            helperText={fieldErrors.password ?? 'Minimal 8 karakter.'}
            sx={{ mb: 2 }}
          />

          <TextField
            aria-label="Ulangi Kata Sandi Baru"
            label="Ulangi Kata Sandi Baru"
            type="password"
            value={cpassword}
            onChange={(event) => setCpassword(event.target.value)}
            fullWidth
            required
            autoComplete="new-password"
            error={Boolean(fieldErrors.cpassword)}
            helperText={fieldErrors.cpassword}
            sx={{ mb: 3 }}
          />

          <Button
            type="submit"
            variant="contained"
            disabled={submitting}
            fullWidth
            sx={{
              minHeight: '40px',
              fontSize: '16px',
              borderRadius: '4px',
              background: LEGACY_GRADIENT.primary,
              textTransform: 'none',
              '&:hover': { background: LEGACY.primaryDark },
            }}
          >
            {submitting ? 'Memproses…' : 'Simpan Kata Sandi Baru'}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
