import type { FormEvent, ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material';
import { MODERN, MODERN_ANIM, MODERN_MOTION, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Modal form modern R12.
 *
 * Menggantikan `FormModal` (legacy) untuk halaman hasil redesign:
 * - gaya modern (radius besar, bayangan halus, tanpa tombol merah "×"),
 * - animasi masuk (scale + fade),
 * - area konten bisa digulir sendiri supaya footer selalu terlihat,
 * - tetap `<form>` sehingga tombol submit native bekerja.
 *
 * `FormModal` legacy TIDAK diubah — halaman paritas masih memakainya.
 */

/** Props ModernFormModal. */
export interface ModernFormModalProps {
  /** Modal terbuka? */
  open: boolean;
  /** Judul modal. */
  title: string;
  /** Kalimat kecil di bawah judul. */
  subtitle?: string;
  /** Submit sedang berjalan. */
  busy?: boolean;
  /** Pesan galat dari server (opsional) — ditampilkan di atas isi form. */
  error?: string;
  /** Submit ditekan (data sudah tervalidasi). */
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Modal ditutup. */
  onClose: () => void;
  /** Isi form. */
  children: ReactNode;
  /** Konten di sisi kiri footer (mis. stepper ringkas). */
  footerExtra?: ReactNode;
  /** Tombol utama di footer (default "Simpan"). */
  submitLabel?: string;
  /** Label tombol yang sedang memproses. */
  busyLabel?: string;
  /** Tombol sekunder tambahan sebelum "Batal" (mis. "Kembali"). */
  secondaryAction?: ReactNode;
  /** Lebar maksimum dialog. */
  maxWidth?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

/**
 * Modal form modern.
 *
 * @param props Props modal.
 */
export function ModernFormModal({
  open,
  title,
  subtitle,
  busy = false,
  error,
  onSubmit,
  onClose,
  children,
  footerExtra,
  submitLabel = 'Simpan',
  busyLabel = 'Menyimpan…',
  secondaryAction,
  maxWidth = 'md',
}: ModernFormModalProps) {
  /** Cegah submit saat request sedang berjalan. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    onSubmit(event);
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      maxWidth={maxWidth}
      fullWidth
      fullScreen={false}
      PaperProps={{
        sx: {
          borderRadius: `${MODERN.radius.panel}px`,
          boxShadow: MODERN_SHADOW.lg,
          background: MODERN.surface,
          // Animasi masuk: skala 0.97 → 1 + fade.
          animation: `${MODERN_ANIM.scaleIn} ${MODERN_MOTION.base} ${MODERN_MOTION.easeOut} both`,
          // Pada layar kecil modal لمس FULL agar tidak ada ruang mati di
          // bawah keyboard HP.
          m: { xs: '8px', sm: '16px' },
          maxHeight: { xs: 'calc(100dvh - 16px)', sm: 'calc(100dvh - 32px)' },
        },
      }}
    >
      {/* Form dibungkus EKSPLISIT (bukan lewat `component: 'form'` pada
          Paper). Alasannya: menggabungkan `slotProps.paper` dan
          `PaperProps` membuat `onSubmit` form kadang tidak terpasang —
          tombol "Simpan" lalu tidak pernah memanggil handler. */}
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, maxHeight: 'inherit' }}
      >
      <DialogTitle
        sx={{
          px: { xs: '16px', sm: '24px' },
          pt: { xs: '16px', sm: '20px' },
          pb: '12px',
          borderBottom: `1px solid ${MODERN.border}`,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography
              component="h2"
              sx={{ fontSize: '1.0625rem', fontWeight: 600, color: MODERN.text }}
            >
              {title}
            </Typography>
            {subtitle ? (
              <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                {subtitle}
              </Typography>
            ) : null}
          </Box>
          <IconButton
            onClick={onClose}
            aria-label="Tutup"
            disabled={busy}
            size="small"
            sx={{
              color: MODERN.textMuted,
              background: MODERN.surfaceMuted,
              borderRadius: '8px',
              flexShrink: 0,
              '&:hover': { background: MODERN.hover, color: MODERN.text },
            }}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              close
            </span>
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent
        sx={{
          px: { xs: '16px', sm: '24px' },
          py: '16px',
          // Konten digulir sendiri; footer tetap menempel di bawah.
          overflowY: 'auto',
        }}
      >
        {error ? (
          <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
            {error}
          </Alert>
        ) : null}
        {children}
      </DialogContent>

      <DialogActions
        sx={{
          px: { xs: '16px', sm: '24px' },
          py: '14px',
          borderTop: `1px solid ${MODERN.border}`,
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        {footerExtra}
        <Box sx={{ flexGrow: 1 }} />
        {secondaryAction}
        <Button
          onClick={onClose}
          disabled={busy}
          color="inherit"
          sx={{
            color: MODERN.textMuted,
            borderRadius: `${MODERN.radius.control}px`,
            transition: `background ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
          }}
        >
          Batal
        </Button>
        <Button
          type="submit"
          disabled={busy}
          variant="contained"
          disableElevation
          sx={{
            background: MODERN.primary,
            borderRadius: `${MODERN.radius.control}px`,
            px: '20px',
            '&:hover': { background: MODERN.primaryDark },
          }}
        >
          {busy ? busyLabel : submitLabel}
        </Button>
      </DialogActions>
      </Box>
    </Dialog>
  );
}
