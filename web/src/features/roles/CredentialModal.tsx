import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Skeleton,
  Typography,
} from '@mui/material';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../theme/modernTokens';
import type { CredentialDelivery } from './api';

/**
 * Lembar kredensial — menampilkan pesan siap-kirim untuk satu akun.
 *
 * Server belum punya transport SMTP/WhatsApp, jadi pesan tidak dikirim
 * otomatis: administrator membuka tautan email / WhatsApp dari perangkatnya
 * sendiri, atau menyalin pesan. Teks di UI menyatakan itu secara eksplisit
 * supaya tidak terlihat seolah pesan sudah terkirim.
 */
export interface CredentialModalProps {
  open: boolean;
  delivery: CredentialDelivery | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
}

/** Salin teks ke clipboard; kembalikan status berhasil. */
async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

/** Dialog kredensial. */
export function CredentialModal({
  open,
  delivery,
  loading,
  error,
  onClose,
  onRetry,
}: CredentialModalProps) {
  const [tersalin, setTersalin] = useState<'pesan' | 'tautan' | null>(null);

  useEffect(() => {
    if (!open) setTersalin(null);
  }, [open]);

  async function salin(jenis: 'pesan' | 'tautan', value: string) {
    const ok = await copyText(value);
    if (ok) setTersalin(jenis);
  }

  const kadaluarsa = delivery
    ? new Date(delivery.expiresAt).toLocaleString('id-ID', {
        dateStyle: 'long',
        timeStyle: 'short',
      })
    : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="credential-dialog-title"
      slotProps={{
        paper: {
          sx: {
            borderRadius: `${MODERN_RADIUS.panel}px`,
            boxShadow: MODERN_SHADOW.lift,
            background: MODERN.surface,
          },
        },
      }}
    >
      <DialogTitle id="credential-dialog-title" sx={{ pr: '52px', fontWeight: 800 }}>
        Kirim kredensial
        <IconButton
          aria-label="Tutup"
          onClick={onClose}
          sx={{ position: 'absolute', right: 10, top: 10 }}
        >
          <span className="material-icons" style={{ fontSize: 20 }}>
            close
          </span>
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {loading ? (
          <Box aria-busy="true" aria-label="Menyiapkan tautan kredensial" sx={{ display: 'grid', gap: '12px' }}>
            <Skeleton variant="text" width="60%" height={28} />
            <Skeleton variant="rounded" height={130} />
            <Skeleton variant="text" width="40%" />
          </Box>
        ) : error ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={onRetry}>
                Coba lagi
              </Button>
            }
          >
            {error}
          </Alert>
        ) : delivery ? (
          <Box sx={{ display: 'grid', gap: '14px' }}>
            <Box
              sx={{
                display: 'grid',
                gap: '2px',
                p: '12px 14px',
                borderRadius: `${MODERN_RADIUS.control}px`,
                background: MODERN.surfaceMuted,
                border: `1px solid ${MODERN.border}`,
              }}
            >
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem' }}>{delivery.user.name}</Typography>
              <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                {delivery.user.email}
                {delivery.user.phone ? ` · ${delivery.user.phone}` : ' · nomor telepon belum terdaftar'}
              </Typography>
              <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, mt: '4px' }}>
                Tautan berlaku sampai {kadaluarsa}. Kata sandi lama tetap berlaku sampai tautan dipakai.
              </Typography>
            </Box>

            <Box
              component="pre"
              aria-label="Isi pesan kredensial"
              sx={{
                m: 0,
                p: '14px',
                maxHeight: 240,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                fontSize: '0.8125rem',
                lineHeight: 1.55,
                color: MODERN.textTable,
                background: MODERN.surfaceMuted,
                border: `1px dashed ${MODERN.border}`,
                borderRadius: `${MODERN_RADIUS.control}px`,
              }}
            >
              {delivery.message}
            </Box>

            <Box
              role="note"
              sx={{
                display: 'flex',
                gap: '8px',
                alignItems: 'flex-start',
                fontSize: '0.8125rem',
                color: MODERN.textMuted,
              }}
            >
              <span className="material-icons" style={{ fontSize: 18, color: MODERN.primary }}>
                info
              </span>
              Server belum terhubung ke layanan email/WhatsApp. Buka salah satu tombol di bawah untuk
              mengirim dari aplikasi Anda sendiri — pesan sudah terisi lengkap.
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <Button
                variant="text"
                size="small"
                onClick={() => salin('pesan', delivery.message)}
                startIcon={<span className="material-icons">content_copy</span>}
              >
                {tersalin === 'pesan' ? 'Pesan tersalin' : 'Salin pesan'}
              </Button>
              <Button
                variant="text"
                size="small"
                onClick={() => salin('tautan', delivery.resetUrl)}
                startIcon={<span className="material-icons">link</span>}
              >
                {tersalin === 'tautan' ? 'Tautan tersalin' : 'Salin tautan'}
              </Button>
            </Box>

            {!delivery.whatsappLink ? (
              <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                WhatsApp tidak tersedia karena nomor telepon akun ini kosong.
              </Typography>
            ) : null}
          </Box>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: '20px', py: '14px', gap: '8px', flexWrap: 'wrap' }}>
        <Button onClick={onClose} sx={{ textTransform: 'none', color: MODERN.textMuted }}>
          Tutup
        </Button>
        {delivery ? (
          <>
            <Button
              component="a"
              href={delivery.emailLink ?? undefined}
              variant="outlined"
              disabled={!delivery.emailLink}
              startIcon={<span className="material-icons">mail</span>}
              sx={{ textTransform: 'none', minHeight: 44 }}
            >
              Buka email
            </Button>
            <Button
              component="a"
              href={delivery.whatsappLink ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              variant="contained"
              disabled={!delivery.whatsappLink}
              startIcon={<span className="material-icons">chat</span>}
              sx={{ textTransform: 'none', minHeight: 44 }}
            >
              Buka WhatsApp
            </Button>
          </>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
