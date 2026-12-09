import type { FormEvent, ReactNode } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Typography } from '@mui/material';
import { LEGACY, LEGACY_GRADIENT } from '../theme/legacyTokens';

/**
 * Modal form gaya legacy.
 *
 * Replika `div.modal.fade` + `div.modal-dialog.modal-dialog-centered.modal-lg`
 * pada `app/views/partials/siswa/list.php`:
 * - judul `h4.record-title` di header modal,
 * - tombol tutup `btn-sm btn-danger` "×" di pojok kanan atas,
 * - footer berisi tombol Batal & Simpan.
 *
 * Field di dalam `children` diletakkan pada grid horizontal label-4/input-8
 * (replika `col-sm-4` / `col-sm-8` legacy).
 */

/** Props FormModal. */
export interface FormModalProps {
  /** Modal terbuka? */
  open: boolean;
  /** Judul modal, mis. "Siswa". */
  title: string;
  /** Submit sedang berjalan. */
  busy?: boolean;
  /** Submit ditekan (data sudah tervalidasi). */
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Modal ditutup. */
  onClose: () => void;
  /** Isi form — field horizontal label-4/input-8. */
  children: ReactNode;
  /** Tombol tambahan di footer. */
  footerExtra?: ReactNode;
}

/**
 * Modal form.
 *
 * @param props Props FormModal.
 */
export function FormModal({
  open,
  title,
  busy = false,
  onSubmit,
  onClose,
  children,
  footerExtra,
}: FormModalProps) {
  /**
   * Tangani submit form.
   *
   * @param event Event submit.
   */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(event);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        component: 'form',
        onSubmit: handleSubmit,
      }}
    >
      <DialogTitle
        id="form-modal-title"
        component="div"
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${LEGACY.border}`,
          py: '16px',
        }}
      >
        <Typography
          variant="h4"
          component="h4"
          className="record-title"
          sx={{ fontWeight: 500, color: LEGACY.primary, fontSize: '1.5rem' }}
        >
          {title}
        </Typography>
        <IconButton
          onClick={onClose}
          aria-label="Tutup"
          disabled={busy}
          sx={{
            bgcolor: LEGACY.danger,
            color: '#fff',
            width: 28,
            height: 28,
            borderRadius: '3px',
            fontSize: '1.25rem',
            lineHeight: 1,
            '&:hover': { bgcolor: '#b5191f' },
          }}
        >
          ×
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: '16px' }}>{children}</DialogContent>

      <DialogActions sx={{ borderTop: `1px solid ${LEGACY.border}`, p: '16px' }}>
        {footerExtra}
        <Button
          onClick={onClose}
          disabled={busy}
          sx={{
            textTransform: 'none',
            fontWeight: 400,
            borderRadius: '4px',
            color: LEGACY.bodyText,
            border: '1px solid transparent',
          }}
        >
          Batal
        </Button>
        <Button
          type="submit"
          disabled={busy}
          sx={{
            background: LEGACY_GRADIENT.primary,
            color: '#fff',
            borderRadius: '4px',
            textTransform: 'none',
            fontWeight: 400,
            '&:hover': { background: LEGACY.primaryDark },
          }}
        >
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * Baris field horizontal legacy — label di kiri (4/12), input di kanan (8/12).
 *
 * @param props Props HorizontalField.
 */
export interface HorizontalFieldProps {
  /** Id elemen input (dipakai `htmlFor` label). */
  htmlFor: string;
  /** Teks label. */
  label: string;
  /** Field wajib? Tanda bintang merah ditampilkan. */
  required?: boolean;
  /** Isi kolom input. */
  children: ReactNode;
}

/**
 * Baris field horizontal.
 *
 * @param props Props HorizontalField.
 */
export function HorizontalField({ htmlFor, label, required = false, children }: HorizontalFieldProps) {
  return (
    <Box
      className="form-grid-row"
      sx={{ display: 'flex', flexWrap: 'wrap', margin: '-8px', mb: '8px' }}
    >
      <Box sx={{ width: { xs: '100%', sm: '33.3333%' }, padding: '8px' }}>
        <Typography
          component="label"
          htmlFor={htmlFor}
          sx={{ display: 'block', mb: '4px', fontSize: '1rem', color: LEGACY.bodyText }}
        >
          {label}{' '}
          {required ? (
            <span className="required-mark text-danger" style={{ color: LEGACY.danger }}>
              *
            </span>
          ) : null}
        </Typography>
      </Box>
      <Box sx={{ width: { xs: '100%', sm: '66.6667%' }, padding: '8px' }}>{children}</Box>
    </Box>
  );
}
