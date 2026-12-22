import { useRef, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { apiUpload } from '../../api/client';
import { MODERN } from '../../theme/modernTokens';
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';
import { ModernField } from '../../components/modern/ModernField';

/** Field pembayaran yang punya endpoint unggah. */
export type PembayaranUploadKey = 'invoice' | 'transcript' | 'bukti';

/** Batas ukuran berkas — sama dengan `MAX_FILE_BYTES` di server (10 MB). */
const MAKS_UKURAN = 10 * 1024 * 1024;

export interface PembayaranUploadFieldProps {
  /** Nama field di URL upload: invoice | transcript | bukti. */
  field: PembayaranUploadKey;
  /** Label tampil. */
  label: string;
  /** Path relatif tersimpan (`uploads/files/...`). */
  value?: string;
  /** ID baris pembayaran; null saat menambah baru. */
  pembayaranId: number | null;
  /** Berkas yang menunggu disimpan (baris baru). */
  pendingFile: File | null;
  /** Dipanggil saat path berubah (hasil unggah). */
  onValueChange: (path: string) => void;
  /** Dipanggil saat memilih berkas untuk baris baru. */
  onPendingFile: (file: File | null) => void;
  /** Lebar kolom grid. */
  span?: 1 | 2;
}

/** Ambil nama berkas dari path tersimpan. */
function namaBerkas(path: string): string {
  const bersih = path.trim().replace(/\\/g, '/');
  if (!bersih) return '';
  return bersih.split('/').pop() ?? bersih;
}

/**
 * Kolom unggah dokumen pembayaran.
 *
 * - Baris yang sudah tersimpan: berkas langsung diunggah ke
 *   `POST /api/uploads/pembayaran/:id/:field` dan path kolom diperbarui.
 * - Baris baru: berkas ditahan dulu, lalu diunggah setelah baris dibuat
 *   (form induk yang mengurus urutan simpan → unggah).
 */
export function PembayaranUploadField({
  field,
  label,
  value,
  pembayaranId,
  pendingFile,
  onValueChange,
  onPendingFile,
  span = 2,
}: PembayaranUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  const nama = namaBerkas(value ?? '');
  const namaTampil = pendingFile?.name ?? (nama || 'Belum ada berkas');

  async function pilihBerkas(file: File | null) {
    setPesan(null);
    if (!file) return;
    if (file.size > MAKS_UKURAN) {
      setPesan('Ukuran berkas melebihi 10 MB.');
      return;
    }

    if (pembayaranId === null) {
      onPendingFile(file);
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const respons = await apiUpload<{ path: string; url: string }>(
        `/api/uploads/pembayaran/${pembayaranId}/${field}`,
        formData,
      );
      onValueChange(respons.data.path);
      onPendingFile(null);
    } catch (error) {
      setPesan(error instanceof Error ? error.message : 'Unggah gagal.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <ModernField htmlFor={`field-${field}_link`} label={label} span={span}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          flexWrap: 'wrap',
          border: `1px dashed ${MODERN.border}`,
          borderRadius: `${MODERN.radius.control}px`,
          background: MODERN.canvas,
          px: '10px',
          py: '8px',
        }}
      >
        <span
          className="material-icons"
          aria-hidden="true"
          style={{ fontSize: 18, color: MODERN.textMuted }}
        >
          attach_file
        </span>
        <Typography
          sx={{
            flex: 1,
            minWidth: 0,
            fontSize: '0.8125rem',
            color: nama || pendingFile ? MODERN.text : MODERN.textMuted,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
          title={namaTampil}
        >
          {namaTampil}
        </Typography>

        {nama && !pendingFile ? (
          <TombolLihatBerkas
            nilai={nama}
            judul={namaTampil}
            sx={{
              minHeight: 34,
              px: '12px',
              borderRadius: '8px',
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: MODERN.primary,
              '&:hover': { background: MODERN.surfaceMuted },
            }}
          >
            Lihat
          </TombolLihatBerkas>
        ) : null}

        <Button
          type="button"
          size="small"
          variant="outlined"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          sx={{ minHeight: 34, textTransform: 'none' }}
        >
          {busy ? <CircularProgress size={14} sx={{ mr: 1 }} /> : null}
          {nama || pendingFile ? 'Ganti berkas' : 'Pilih berkas'}
        </Button>

        <input
          ref={inputRef}
          id={`field-${field}_link`}
          type="file"
          hidden
          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
          onChange={(event) => void pilihBerkas(event.target.files?.[0] ?? null)}
        />
      </Box>

      <Typography sx={{ mt: '4px', fontSize: '12px', color: MODERN.textMuted }}>
        {pembayaranId === null
          ? 'Berkas akan diunggah setelah data disimpan.'
          : 'PDF, Word, Excel, atau gambar — maksimal 10 MB.'}
      </Typography>

      {pesan ? (
        <Alert severity="error" sx={{ mt: '8px', py: 0 }} role="alert">
          {pesan}
        </Alert>
      ) : null}
    </ModernField>
  );
}
