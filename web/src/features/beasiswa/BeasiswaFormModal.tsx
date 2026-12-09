import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from '@mui/material';
import { STATUS_BEASISWA, STATUS_SISWA } from '@pssp/shared';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Form modal Edit Beasiswa (R11).
 *
 * Menggantikan aksi "Edit" yang sebelumnya noop. Field yang diedit Persis
 * kolom yang di-display di tabel — supaya apa yang user lihat di tabel
 * bisa dikoreksi di tempat.
 *
 * Nilai dikirim lewat `onSubmit`; pemanggil memutuskan cara menyimpan
 * (mutasi API + invalidasi cache).
 */

/** Bentuk data yang diedit form. */
export interface BeasiswaFormValues {
  nama_siswa: string;
  nik: string;
  jenis_kelamin: string;
  provinsi: string;
  kabkota: string;
  negara: string;
  negara_bagian: string;
  universitas: string;
  jurusan: string;
  jenjang_pendidikan: string;
  status_siswa: string;
  status_beasiswa: string;
  ipk: string;
}

/** Props BeasiswaFormModal. */
export interface BeasiswaFormModalProps {
  /** Modal terbuka? */
  open: boolean;
  /** Data yang diedit (null = tambah baru). */
  initialValues: Partial<BeasiswaFormValues> | null;
  /** Judul modal. */
  title: string;
  /** Permintaan sedang berjalan? */
  busy?: boolean;
  /** Pesan galat dari server (opsional). */
  error?: string;
  /** Dipanggil saat modal ditutup. */
  onClose: () => void;
  /** Dipanggil saat form disubmit. */
  onSubmit: (values: BeasiswaFormValues) => void;
}

/** Nilai default form — string kosong supaya input selalu controlled. */
const KOSONG: BeasiswaFormValues = {
  nama_siswa: '',
  nik: '',
  jenis_kelamin: '',
  provinsi: '',
  kabkota: '',
  negara: '',
  negara_bagian: '',
  universitas: '',
  jurusan: '',
  jenjang_pendidikan: '',
  status_siswa: '',
  status_beasiswa: '',
  ipk: '',
};

/**
 * Form modal edit beasiswa.
 *
 * @param props Props modal.
 */
export function BeasiswaFormModal({
  open,
  initialValues,
  title,
  busy = false,
  error,
  onClose,
  onSubmit,
}: BeasiswaFormModalProps) {
  const [values, setValues] = useState<BeasiswaFormValues>(KOSONG);

  // Reset form tiap kali modal dibuka dengan data baru.
  useEffect(() => {
    if (open) {
      setValues({ ...KOSONG, ...(initialValues ?? {}) });
    }
  }, [open, initialValues]);

  /** Ubah satu field. */
  function ubah(field: keyof BeasiswaFormValues, nilai: string) {
    setValues((prev) => ({ ...prev, [field]: nilai }));
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: `${MODERN.radius.card}px`,
          boxShadow: MODERN_SHADOW.lg,
        },
      }}
    >
      <DialogTitle sx={{ fontSize: '1.0625rem', fontWeight: 600, color: MODERN.text }}>
        {title}
      </DialogTitle>

      <DialogContent dividers>
        {error ? (
          <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
            {error}
          </Alert>
        ) : null}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: '12px' }}>
          <TextField
            label="Nama Siswa"
            size="small"
            value={values.nama_siswa}
            onChange={(e) => ubah('nama_siswa', e.target.value)}
          />
          <TextField
            label="NIK"
            size="small"
            value={values.nik}
            onChange={(e) => ubah('nik', e.target.value)}
          />
          <TextField
            label="Jenis Kelamin"
            size="small"
            select
            value={values.jenis_kelamin}
            onChange={(e) => ubah('jenis_kelamin', e.target.value)}
          >
            <MenuItem value="">—</MenuItem>
            <MenuItem value="Pria">Pria</MenuItem>
            <MenuItem value="Wanita">Wanita</MenuItem>
          </TextField>
          <TextField
            label="IPK"
            size="small"
            type="number"
            inputProps={{ min: 0, max: 4, step: 0.01 }}
            value={values.ipk}
            onChange={(e) => ubah('ipk', e.target.value)}
          />
          <TextField
            label="Provinsi"
            size="small"
            value={values.provinsi}
            onChange={(e) => ubah('provinsi', e.target.value)}
          />
          <TextField
            label="Kab/Kota"
            size="small"
            value={values.kabkota}
            onChange={(e) => ubah('kabkota', e.target.value)}
          />
          <TextField
            label="Negara"
            size="small"
            value={values.negara}
            onChange={(e) => ubah('negara', e.target.value)}
          />
          <TextField
            label="Negara Bagian"
            size="small"
            value={values.negara_bagian}
            onChange={(e) => ubah('negara_bagian', e.target.value)}
          />
          <TextField
            label="Universitas"
            size="small"
            value={values.universitas}
            onChange={(e) => ubah('universitas', e.target.value)}
          />
          <TextField
            label="Jurusan"
            size="small"
            value={values.jurusan}
            onChange={(e) => ubah('jurusan', e.target.value)}
          />
          <TextField
            label="Jenjang Pendidikan"
            size="small"
            value={values.jenjang_pendidikan}
            onChange={(e) => ubah('jenjang_pendidikan', e.target.value)}
          />
          <TextField
            label="Status Siswa"
            size="small"
            select
            value={values.status_siswa}
            onChange={(e) => ubah('status_siswa', e.target.value)}
          >
            <MenuItem value="">—</MenuItem>
            {STATUS_SISWA.map((nilai) => (
              <MenuItem key={nilai} value={nilai}>
                {nilai}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Status Beasiswa"
            size="small"
            select
            value={values.status_beasiswa}
            onChange={(e) => ubah('status_beasiswa', e.target.value)}
          >
            <MenuItem value="">—</MenuItem>
            {STATUS_BEASISWA.map((nilai) => (
              <MenuItem key={nilai} value={nilai}>
                {nilai}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: '24px', py: '16px' }}>
        <Button onClick={onClose} disabled={busy} color="inherit">
          Batal
        </Button>
        <Button
          onClick={() => onSubmit(values)}
          disabled={busy || values.nama_siswa.trim() === ''}
          variant="contained"
          disableElevation
          sx={{ background: MODERN.primary, '&:hover': { background: MODERN.primaryDark } }}
        >
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
