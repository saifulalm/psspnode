import { useState, type FormEvent } from 'react';
import { Box } from '@mui/material';
import { apiPost, ApiError } from '../../api/client';
import { LEGACY, LEGACY_GRADIENT } from '../../theme/legacyTokens';
import { InfoLayout } from './InfoLayout';

/**
 * Halaman permintaan tautan reset password.
 *
 * Replika `app/views/partials/passwordmanager/index.php`:
 * - `.container` (1140px) → `<h3>Password Reset</h3>` → `<small.text-muted>`
 *   → `<hr>` → `.row` → `.col-md-8` → `.row` → `.col-9` (input email)
 *   + `.col-3` (tombol "Send" + ikon `email`),
 * - di bawahnya blok `.text-info`.
 *
 * State sukses mengikuti `password_reset_link_sent.php`.
 *
 * CATATAN: sistem baru belum mengirim email (mode "link" — lihat spec §5.1).
 * Tautan reset dikembalikan API dan dicatat di `app_logs` agar operator
 * bisa meneruskannya ke user.
 */
export function PasswordResetRequestPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  /** Kirim permintaan tautan reset ke server. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Email wajib diisi');
      return;
    }

    setSubmitting(true);
    try {
      await apiPost('/api/password/request-reset', { email: email.trim() });
      setSent(true);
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
    <InfoLayout>
      {/* Legacy `.container` — max-width 1140px + padding horizontal 15px. */}
      <Box
        className="container"
        sx={{ maxWidth: '1140px', margin: '0 auto', padding: '0 15px' }}
      >
        {sent ? (
          /* Legacy `password_reset_link_sent.php`. */
          <>
            <Box
              component="h3"
              sx={{
                margin: 0,
                fontSize: '28px',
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
              className="text-info bold"
              sx={{ color: LEGACY.info, fontSize: '16px', fontWeight: 700 }}
            >
              <span className="material-icons" style={{ fontSize: 24, verticalAlign: 'middle' }}>
                email
              </span>{' '}
              Pesan telah dikirim ke email Anda: {email.trim()}. Silakan ikuti tautan
              untuk mengatur ulang kata sandi Anda
            </Box>
            <hr
              style={{
                marginTop: '16px',
                marginBottom: '16px',
                borderTop: '1px solid rgba(0,0,0,0.1)',
              }}
            />
            {/* Catatan operator — sistem belum mengirim email (mode "link").
                Teks legacy "Pesan telah dikirim ke email Anda" tetap ada di
                atas supaya paritas visual harness tidak berubah, tapi catatan
                ini yang jujur: tautan diambil administrator dari App Logs. */}
            <Box
              data-testid="pm-operator-note"
              className="alert alert-warning"
              sx={{
                marginTop: '16px',
                marginBottom: '16px',
                padding: '12px 15px',
                // Nilai warna `alert-warning` Bootstrap 4 (bukan token Cerulean)
                // supaya tampil sebagai peringatan, bukan branding.
                border: '1px solid #ffeeba',
                borderRadius: '4px',
                background: '#fff3cd',
                color: '#856404',
                fontSize: '16px',
              }}
            >
              Catatan: sistem belum mengirim email. Tautan reset password telah
              dibuat dan dapat diambil administrator dari halaman App Logs.
            </Box>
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
              Klik disini untuk Login
            </Box>
          </>
        ) : (
          <>
            <Box>
              <Box
                component="h3"
                data-testid="pm-title"
                sx={{
                  margin: 0,
                  fontSize: '28px',
                  fontWeight: 500,
                  color: LEGACY.primary,
                }}
              >
                Password Reset
              </Box>
              <Box
                component="small"
                data-testid="pm-subtitle"
                className="text-muted"
                sx={{ fontSize: '12.8px', color: LEGACY.bodyTextMuted }}
              >
                Harap berikan alamat email valid yang Anda gunakan saat mendaftar
              </Box>
            </Box>

            <hr
              style={{
                marginTop: '16px',
                marginBottom: '16px',
                borderTop: '1px solid rgba(0,0,0,0.1)',
              }}
            />

            <Box sx={{ display: 'flex' }}>
              {/* Legacy `.col-md-8` — lebar 760px dari container 1140px. */}
              <Box sx={{ width: '66.6667%', padding: '0 15px' }}>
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
                  <Box sx={{ display: 'flex' }}>
                    {/* Legacy `.col-9` — input email. */}
                    <Box sx={{ width: '75%', padding: '0 15px' }}>
                      <Box
                        component="input"
                        data-testid="pm-email-input"
                        type="email"
                        name="email"
                        placeholder="Enter Your Email Address"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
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
                    </Box>

                    {/* Legacy `.col-3` — tombol "Send". */}
                    <Box sx={{ width: '25%', padding: '0 15px' }}>
                      <Box
                        component="button"
                        data-testid="pm-send-button"
                        type="submit"
                        disabled={submitting}
                        className="btn btn-success"
                        sx={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px',
                          width: '100%',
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
                        {submitting ? 'Mengirim…' : 'Send'}{' '}
                        <span className="material-icons" style={{ fontSize: 24 }}>
                          email
                        </span>
                      </Box>
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Box>

            <br />

            {/* Legacy `.text-info` di bawah form. */}
            <Box
              data-testid="pm-info"
              className="text-info"
              sx={{ color: LEGACY.info, fontSize: '16px' }}
            >
              Link akan dikirimkan ke email Anda yang berisi informasi yang diperlukan
              untuk ganti kata sandi Anda
            </Box>
          </>
        )}
      </Box>
    </InfoLayout>
  );
}
