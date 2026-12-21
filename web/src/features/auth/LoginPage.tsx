import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Typography } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { ApiError } from '../../api/client';
import { LEGACY, LEGACY_GRADIENT } from '../../theme/legacyTokens';
import { LoginNavbar } from './LoginNavbar';

/**
 * Halaman login — paritas legacy.
 *
 * Replika `app/views/partials/index/index.php`:
 * - latar body `banner-bg.jpg`,
 * - kartu `login-card-holder` (bg-secondary, radius 10px, shadow 30px),
 * - kolom kiri 8/12 (grafis) dan kanan 4/12 (form putih),
 * - logo 80×80 di atas form,
 * - judul `h4` berisi ikon `lock_open` + "User Login",
 * - input group dengan ikon `account_circle` / `lock` di kanan,
 * - tautan "Reset Password?" merah,
 * - tombol "Login" full width.
 *
 * Validasi client-side hanya untuk kolom kosong; penentuan sah/tidaknya
 * kredensial tetap di server (paritas legacy: pesan error sama untuk email
 * tidak terdaftar maupun password salah).
 */
export function LoginPage({ siswa = false }: { siswa?: boolean }) {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  /** Kirim form login. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Username/email dan password wajib diisi');
      return;
    }

    setSubmitting(true);
    try {
      if (siswa) await login(email.trim(), password, { mode: 'siswa' });
      else await login(email.trim(), password);
      navigate(siswa ? '/portal' : '/', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Terjadi kesalahan saat menghubungi server. Silakan coba lagi.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        // Navbar legacy `fixed-top` 59px → konten digeser 59px ke bawah
        // (legacy `body { padding-top: 59px }`).
        pt: '59px',
        backgroundImage: "url('/images/banner-bg.jpg')",
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'auto',
      }}
    >
      <LoginNavbar />

      {/* Legacy `.py-5 > .container` — container BS4 max-width 1140px + padding 15px. */}
      <Box
        sx={{
          width: '100%',
          maxWidth: '1140px',
          px: '15px',
          // Legacy `.py-5` = padding vertikal 3rem.
          pt: '48px',
          pb: '48px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Legacy `.row.justify-content-center` — margin horizontal -15px. */}
        <Box sx={{ display: 'flex', justifyContent: 'center', mx: '-15px' }}>
          {/* Legacy `.col-md-10.bg-secondary.login-card-holder` — 950px. */}
          <Box
            data-testid="login-card"
            className="login-card-holder"
            sx={{
              width: '83.3333%',
              maxWidth: '1140px',
              px: '15px',
              bgcolor: LEGACY.secondary,
              borderRadius: '10px',
              boxShadow: '0 0 30px rgba(0,0,0,0.3)',
              overflow: 'hidden',
              mt: '70px',
            }}
          >
            {/* Legacy `.container > .row` — margin horizontal -15px. */}
            <Box sx={{ display: 'flex', mx: '-15px' }}>
              {/* Kolom kiri legacy `col-sm-8.svg.hover` — Area grafis. */}
              <Box
                data-testid="login-graphic"
                sx={{
                  width: '66.6667%',
                  px: '15px',
                  position: 'relative',
                  // Legacy memakai `background-size: contain` pada kolom;
                  // digantikan `<img>` agar bisa diuji lewat DOM.
                }}
              >
                <img
                  src="/images/PSSP_HomeLogo.jpeg"
                  alt="PSSP"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                  }}
                />
              </Box>

              {/* Kolom kanan legacy `col-sm-4.bg-white` — Form login. */}
              <Box
                data-testid="login-form-column"
                sx={{ width: '33.3333%', bgcolor: '#fff', px: '15px' }}
              >
                <Box sx={{ textAlign: 'center', pt: '24px' }}>
                  <img src="/images/sa.png" alt="PSSP" width={80} height={80} />
                </Box>

                <Box sx={{ p: '24px' }} className="bg-white p-4 animated fadeIn page-content">
                  <Typography
                    variant="h4"
                    component="h4"
                    sx={{ fontWeight: 500, color: LEGACY.primary, fontSize: '24px' }}
                  >
                    <span className="material-icons" style={{ fontSize: 24, verticalAlign: 'middle' }}>
                      lock_open
                    </span>{' '}
                    {siswa ? 'User Login Siswa' : 'User Login'}
                  </Typography>
                  <hr />

                  {error ? (
                    <Alert severity="error" role="alert" sx={{ my: 2 }}>
                      {error}
                    </Alert>
                  ) : null}

                  <Box component="form" onSubmit={handleSubmit} noValidate>
                    <Box sx={{ display: 'flex', alignItems: 'stretch', mb: 2 }}>
                      {/* Legacy `<input class="form-control">` — bukan MUI
                          TextField: `fieldset` MUI memakai border
                          `rgba(0,0,0,0.23)` yang tak bisa dicocokkan ke
                          `#ced4da` milik BS4. */}
                      <Box
                        component="input"
                        type={siswa ? 'email' : 'text'}
                        aria-label={siswa ? 'Email Terdaftar' : undefined}
                        placeholder={siswa ? 'Email Terdaftar' : 'Username Or Email'}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                        autoComplete="username"
                        sx={{
                          height: '38px',
                          border: '1px solid #ced4da',
                          // Legacy: sisi kanan input menyatu dengan ikon →
                          // border kanan dihilangkan, radius hanya di kiri.
                          borderRight: 0,
                          borderRadius: '4px 0 0 4px',
                          padding: '6px 12px',
                          fontSize: '16px',
                          fontFamily: 'inherit',
                          width: '100%',
                          minWidth: 0,
                          outline: 'none',
                          '&:focus': { borderColor: '#66afe9' },
                        }}
                      />
                      <Box
                        data-testid="login-input-icon"
                        className="input-group-text"
                        sx={{
                          width: '50px',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          bgcolor: LEGACY.secondary,
                          border: '1px solid #ced4da',
                          borderRadius: '0 4px 4px 0',
                        }}
                      >
                        <span className="material-icons" style={{ fontSize: 24 }}>
                          account_circle
                        </span>
                      </Box>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'stretch', mb: 2 }}>
                      <Box
                        component="input"
                        type="password"
                        aria-label={siswa ? 'Password' : undefined}
                        placeholder="Password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                        autoComplete="current-password"
                        sx={{
                          height: '38px',
                          border: '1px solid #ced4da',
                          // Legacy: sisi kanan input menyatu dengan ikon →
                          // border kanan dihilangkan, radius hanya di kiri.
                          borderRight: 0,
                          borderRadius: '4px 0 0 4px',
                          padding: '6px 12px',
                          fontSize: '16px',
                          fontFamily: 'inherit',
                          width: '100%',
                          minWidth: 0,
                          outline: 'none',
                          '&:focus': { borderColor: '#66afe9' },
                        }}
                      />
                      <Box
                        data-testid="login-input-icon"
                        className="input-group-text"
                        sx={{
                          width: '50px',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          bgcolor: LEGACY.secondary,
                          border: '1px solid #ced4da',
                          borderRadius: '0 4px 4px 0',
                        }}
                      >
                        <span className="material-icons" style={{ fontSize: 24 }}>
                          lock
                        </span>
                      </Box>
                    </Box>

                    {/* Legacy `.row.clearfix.mt-3.mb-3` — margin -15px + padding 15px. */}
                    <Box sx={{ display: 'flex', mt: '24px', mb: '24px', mx: '-15px' }}>
                      <Box sx={{ width: '50%', px: '15px' }}>
                        <Box
                          component="a"
                          href="/passwordmanager"
                          sx={{
                            color: LEGACY.danger,
                            fontSize: '16px',
                            textDecoration: 'none',
                          }}
                        >
                          Reset Password?
                        </Box>
                      </Box>
                    </Box>

                    <Box sx={{ textAlign: 'center' }}>
                      <Button
                        type="submit"
                        variant="contained"
                        disabled={submitting}
                        sx={{
                          width: '100%',
                          minHeight: '40px',
                          fontSize: '16px',
                          padding: '6px 12px',
                          lineHeight: '24px',
                          borderRadius: '4px',
                          background: LEGACY_GRADIENT.primary,
                          color: '#fff',
                          textTransform: 'none',
                          fontWeight: 400,
                          '&:hover': { background: LEGACY.primaryDark },
                        }}
                      >
                        {submitting ? 'Memproses…' : 'Login'}{' '}
                        <span className="material-icons" style={{ fontSize: 24 }}>
                          lock_open
                        </span>
                      </Button>
                    </Box>

                    <hr />
                    {siswa && <a href="/login">Login petugas</a>}
                  </Box>
                </Box>
              </Box>
            </Box>
          </Box>
        </Box>

        {/* Legacy `.col-md-12` berisi `<h4 class="text-center p-3 small">`. */}
        <Box
          component="h4"
          data-testid="login-footer"
          sx={{
            width: '100%',
            textAlign: 'center',
            m: 0,
            p: '16px',
            fontSize: '12.8px',
            fontWeight: 500,
            color: LEGACY.primary,
          }}
        >
          BUP@PSSP 2024 - {new Date().getFullYear()} Ver.2.0
        </Box>
      </Box>
    </Box>
  );
}
