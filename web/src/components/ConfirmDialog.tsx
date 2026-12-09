import type { ReactNode } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';

/**
 * Dialog konfirmasi untuk aksi berbahaya (hapus tunggal & bulk delete).
 *
 * `busy` dipakai untuk mencegah klik ganda saat request sedang berjalan.
 */

/** Props ConfirmDialog. */
export interface ConfirmDialogProps {
  /** Dialog terbuka? */
  open: boolean;
  /** Judul dialog. */
  title: string;
  /** Penjelasan singkat apa yang akan terjadi. */
  description?: string;
  /** Label tombol konfirmasi (default "Hapus"). */
  confirmLabel?: string;
  /** Label tombol batal (default "Batal"). */
  cancelLabel?: string;
  /** Request sedang berjalan — tombol dinonaktifkan. */
  busy?: boolean;
  /** Tombol konfirmasi ditekan. */
  onConfirm: () => void;
  /** Tombol batal ditekan / dialog ditutup. */
  onCancel: () => void;
  /** Konten tambahan di dalam dialog. */
  children?: ReactNode;
}

/** Dialog konfirmasi generik. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Hapus',
  cancelLabel = 'Batal',
  busy = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} aria-labelledby="confirm-dialog-title">
      <DialogTitle id="confirm-dialog-title">{title}</DialogTitle>
      <DialogContent>
        {description ? <DialogContentText>{description}</DialogContentText> : null}
        {children}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button
          onClick={onConfirm}
          disabled={busy}
          color="error"
          variant="contained"
          autoFocus
        >
          {busy ? 'Memproses…' : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
