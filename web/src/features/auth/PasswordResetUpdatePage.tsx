import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box } from '@mui/material';
import { apiPost, ApiError } from '../../api/client';
import { LEGACY, LEGACY_GRADIENT } from '../../theme/legacyTokens';
import { InfoLayout } from './InfoLayout';

/**
 * Halaman penetapan kata sandi baru lewat token reset.
 *
 * Replika `app/views/partials/passwordmanager/password_reset_form.php`:
 * - `.container` → `<h3>Password Reset</h3>` → `<hr>` → `.row` → `.col-sm-6`
 *   → dua `.form-group` (label + input `type=password`) → tombol
 *   `btn-success` "Ganti Password".
 *
 * State sukses mengikuti `password_reset_completed.php`.
 *
 * Token diambil dari query string `key` — tautan reset yang dibuat server
 * (mode "link", lihat spec §5.1) selalu memuat parameter tersebut.
 */
export function PasswordResetUpdatePage() {
  const [searchParams] = useSearchParams();
  const key = searchParams.get('key') ?? '';

  const [password, setPassword] = useState('');
  const [cpassword, setCpassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** Pesan validasi per-field (dari 422 zod) — tampil di bawah input terkait. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  /** Kirim kata sandi baru ke server. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!key) {
      setError('Invalid Password Reset Key');
      return;
    }

    setSubmitting(true);
    try {
      await apiPost('/api/password/reset', { key, password, cpassword });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        // Zod mengembalikan peta `fields` per-field — tanpa ini user hanya
        // melihat pesan generik tanpa tahu bagian mana yang salah.
        setFieldErrors(err.fields ?? {});
      } else {
        setError('Terjadi kesalahan saat menghubungi server. Silakan coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <InfoLayout>
      <Box sx={{ maxWidth: '1140px', margin: '0 auto', padding: '0 15px' }}>
        {done ? (
          /* Legacy `password_reset_completed.php` — kartu `.card.card-body`. */
          <Box sx={{ display: 'flex', justifyContent: 'center' }}>
            <Box sx={{ width: '50%', padding: '0 15px' }}>
              <Box
                className="card card-body"
                sx={{
                  padding: '20px',
                  border: `1px solid ${LEGACY.border}`,
                  borderRadius: '4px',
                  background: LEGACY.surface,
                  boxShadow: '0 .5rem 1rem rgba(0,0,0,.15)',
                }}
              >
                <Box
                  component="h2"
                  sx={{
                    margin: 0,
                    fontSize: '32px',
                    fontWeight: 500,
                    color: LEGACY.primary,
                  }}
                >
                  Password Reset
                </Box>
                <hr
                  style={{
                    marginTop: '16px',
                    marginBottom: '16px',
                    borderTop: '1px solid rgba(0,0,0,0.1)',
                  }}
                />
                <Box
                  component="h4"
                  className="text-success animated bounce"
                  sx={{ color: LEGACY.success, fontSize: '16px', fontWeight: 700 }}
                >
                  <span className="material-icons" style={{ fontSize: 24, verticalAlign: 'middle' }}>
                    check_circle
                  </span>{' '}
                  Kata sandi Anda telah berhasil diubah
                </Box>
                <hr
                  style={{
                    marginTop: '16px',
                    marginBottom: '16px',
                    borderTop: '1px solid rgba(0,0,0,0.1)',
                  }}
                />
              </Box>
              <br />
              <Box
                component="a"
                href="/login"
                className="btn btn-info"
                sx={{
                  display: 'inline-block',
                  padding: '6px 12px',
                  fontSize: '16px',
                  lineHeight: '24px',
                  borderRadius: '4px',
                  color: '#fff',
                  textDecoration: 'none',
                  background: LEGACY_GRADIENT.dark,
                  border: `1px solid ${LEGACY.info}`,
                }}
              >
                Klik disini untuk login
              </Box>
            </Box>
          </Box>
        ) : !key ? (
          /* Tanpa token → tampilkan pesan legacy "Invalid Password Reset Key". */
          <Box
            role="alert"
            sx={{
              padding: '12px 15px',
              border: `1px solid ${LEGACY.danger}`,
              borderRadius: '4px',
              color: LEGACY.danger,
              background: '#f8d7da',
              fontSize: '16px',
            }}
          >
            Invalid Password Reset Key
          </Box>
        ) : (
          <>
            <Box
              component="h3"
              sx={{ margin: 0, fontSize: '28px', fontWeight: 500, color: LEGACY.primary }}
            >
              Password Reset
            </Box>
            <hr
              style={{
                marginTop: '16px',
                marginBottom: '16px',
                borderTop: '1px solid rgba(0,0,0,0.1)',
              }}
            />

            <Box sx={{ display: 'flex' }}>
              {/* Legacy `.col-sm-6` — 50% dari container. */}
              <Box sx={{ width: '50%', padding: '0 15px' }}>
                {error ? (
                  <Box
                    role="alert"
                    sx={{
                      marginBottom: '16px',
                      padding: '12px 15px',
                      border: `1px solid ${LEGACY.danger}`,
                      borderRadius: '4px',
                      color: LEGACY.danger,
                      background: '#f8d7da',
                      fontSize: '16px',
                    }}
                  >
                    {error}
                  </Box>
                ) : null}

                <Box component="form" onSubmit={handleSubmit} noValidate>
                  <Box sx={{ marginBottom: '16px' }}>
                    <Box
                      component="label"
                      htmlFor="txtpass"
                      sx={{ display: 'block', marginBottom: '4px', fontSize: '16px' }}
                    >
                      New Password
                    </Box>
                    <Box
                      component="input"
                      id="txtpass"
                      type="password"
                      name="password"
                      placeholder="Your New Password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      className="form-control default"
                      sx={{
                        display: 'block',
                        width: '100%',
                        height: '38px',
                        border: '1px solid #ced4da',
                        borderRadius: '4px',
                        padding: '6px 12px',
                        fontSize: '16px',
                        fontFamily: 'inherit',
                        color: LEGACY.bodyText,
                        background: '#fff',
                        outline: 'none',
                        '&:focus': { borderColor: '#66afe9' },
                      }}
                    />
                    {fieldErrors.password ? (
                      <Box
                        data-testid="pm-error-password"
                        sx={{ marginTop: '4px', color: LEGACY.danger, fontSize: '14px' }}
                      >
                        {fieldErrors.password}
                      </Box>
                    ) : null}
                  </Box>

                  <Box sx={{ marginBottom: '16px' }}>
                    <Box
                      component="label"
                      htmlFor="txtcpass"
                      sx={{ display: 'block', marginBottom: '4px', fontSize: '16px' }}
                    >
                      Confirm new password
                    </Box>
                    <Box
                      component="input"
                      id="txtcpass"
                      type="password"
                      name="cpassword"
                      placeholder="Confirm Password"
                      value={cpassword}
                      onChange={(event) => setCpassword(event.target.value)}
                      required
                      className="form-control default"
                      sx={{
                        display: 'block',
                        width: '100%',
                        height: '38px',
                        border: '1px solid #ced4da',
                        borderRadius: '4px',
                        padding: '6px 12px',
                        fontSize: '16px',
                        fontFamily: 'inherit',
                        color: LEGACY.bodyText,
                        background: '#fff',
                        outline: 'none',
                        '&:focus': { borderColor: '#66afe9' },
                      }}
                    />
                    {fieldErrors.cpassword ? (
                      <Box
                        data-testid="pm-error-cpassword"
                        sx={{ marginTop: '4px', color: LEGACY.danger, fontSize: '14px' }}
                      >
                        {fieldErrors.cpassword}
                      </Box>
                    ) : null}
                  </Box>

                  <Box sx={{ marginTop: '8px' }}>
                    <Box
                      component="button"
                      type="submit"
                      disabled={submitting}
                      className="btn btn-success"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: '40px',
                        padding: '6px 12px',
                        fontSize: '16px',
                        lineHeight: '24px',
                        fontFamily: 'inherit',
                        borderRadius: '4px',
                        color: '#fff',
                        background: LEGACY_GRADIENT.success,
                        border: `1px solid ${LEGACY.success}`,
                        cursor: 'pointer',
                        '&:hover': { background: LEGACY.success },
                      }}
                    >
                      {submitting ? 'Memproses…' : 'Ganti Password'}
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Box>
          </>
        )}
      </Box>
    </InfoLayout>
  );
}
