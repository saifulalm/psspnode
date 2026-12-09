import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { ModernFormModal } from '../../components/modern/ModernFormModal';
import { ModernField } from '../../components/modern/ModernField';
import { MODERN } from '../../theme/modernTokens';
import { PembayaranUploadField, type PembayaranUploadKey } from './PembayaranUploadField';
import {
  STATUS_PEMBAYARAN,
  toPembayaranPayload,
  type PembayaranFormValues,
} from './pembayaran.schema';
import type { PembayaranOptions } from './PembayaranListPage';

/**
 * Form modal Invoice & Transkrip (R13).
 *
 * Dua bagian:
 * - "Dokumen & Rilis" — dokumen invoice/transkrip, tanggal rilis,
 *   keterangan, total invoice,
 * - "Pembayaran & Administrasi" — status, tanggal pembayaran, bukti,
 *   tahun akademik, semester, dientry oleh.
 *
 * Validasi mengikuti `pembayaran.schema.ts` (cerminan server). Kolom
 * `siswa_id` & `dientry_oleh` wajib — sama dengan `rules_array` legacy.
 */

/** Props PembayaranFormModal. */
export interface PembayaranFormModalProps {
  /** Modal terbuka? */
  open: boolean;
  /** Data yang diedit (null = tambah baru). */
  initialValues: Record<string, unknown> | null;
  /** Judul modal. */
  title: string;
  /** Opsi dropdown (tahun akademik, semester, provinsi). */
  options?: PembayaranOptions | null;
  /** ID baris yang diedit; null saat menambah baru. */
  pembayaranId?: number | null;
  /** Submit sedang berjalan? */
  busy?: boolean;
  /** Pesan galat dari server (opsional). */
  error?: string;
  /** Dipanggil saat modal ditutup. */
  onClose: () => void;
  /**
   * Dipanggil saat form disubmit.
   *
   * `files` berisi berkas yang dipilih untuk baris baru; parent mengunggah
   * setelah baris tersimpan dan mendapat `id`.
   */
  onSubmit: (
    values: Record<string, unknown>,
    files: Record<PembayaranUploadKey, File | null>,
  ) => void;
}

/**
 * Ubah nilai awal menjadi bentuk form.
 *
 * @param nilai Nilai awal dari server.
 */
function keFormValues(nilai: Record<string, unknown> | null): PembayaranFormValues {
  return {
    siswa_id: Number(nilai?.siswa_id ?? 0),
    tahun_akademik: nilai?.tahun_akademik !== undefined && nilai?.tahun_akademik !== null
      ? String(nilai.tahun_akademik)
      : '',
    semester: String(nilai?.semester ?? ''),
    transcript_link: String(nilai?.transcript_link ?? ''),
    tanggal_rilis_transcript: String(nilai?.tanggal_rilis_transcript ?? '').slice(0, 10),
    invoice_link: String(nilai?.invoice_link ?? ''),
    tanggal_rilis_invoice: String(nilai?.tanggal_rilis_invoice ?? '').slice(0, 10),
    total_invoice:
      nilai?.total_invoice !== undefined && nilai?.total_invoice !== null
        ? String(nilai.total_invoice)
        : '',
    keterangan_invoice: String(nilai?.keterangan_invoice ?? ''),
    tanggal_pembayaran: String(nilai?.tanggal_pembayaran ?? '').slice(0, 10),
    bukti_pembayaran: String(nilai?.bukti_pembayaran ?? ''),
    status_pembayaran: String(nilai?.status_pembayaran ?? ''),
    aktif_record: nilai?.aktif_record !== false,
    dientry_oleh: String(nilai?.dientry_oleh ?? ''),
  };
}

/**
 * Form modal Invoice & Transkrip.
 *
 * @param props Props modal.
 */
export function PembayaranFormModal({
  open,
  initialValues,
  title,
  options,
  pembayaranId = null,
  busy = false,
  error,
  onClose,
  onSubmit,
}: PembayaranFormModalProps) {
  const [values, setValues] = useState<PembayaranFormValues>(() => keFormValues(initialValues));
  const [pesanLokal, setPesanLokal] = useState<string | null>(null);
  const [berkas, setBerkas] = useState<Record<PembayaranUploadKey, File | null>>({
    invoice: null,
    transcript: null,
    bukti: null,
  });

  // Reset form tiap kali modal dibuka dengan data baru.
  useEffect(() => {
    if (open) {
      setValues(keFormValues(initialValues));
      setPesanLokal(null);
      setBerkas({ invoice: null, transcript: null, bukti: null });
    }
  }, [open, initialValues]);

  /** Ubah satu field. */
  function ubah<K extends keyof PembayaranFormValues>(
    field: K,
    nilai: PembayaranFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [field]: nilai }));
  }

  const tahunOpsi = useMemo(
    () => (options?.tahun_akademik ?? []).map((tahun) => ({
      label: tahun,
      // Kolom `tahun_akademik` bertipe INTEGER — nilai form harus angka.
      nilai: Number(tahun.split('/')[0]) || tahun,
    })),
    [options],
  );

  /**
   * Validasi minimum sebelum submit.
   *
   * Server tetap penjaga terakhir; ini hanya umpan balik cepat.
   */
  function validasi(): string | null {
    if (!values.dientry_oleh.trim()) {
      return 'Dientry Oleh wajib diisi.';
    }
    if (!values.siswa_id || values.siswa_id <= 0) {
      return 'Siswa wajib dipilih.';
    }
    return null;
  }

  return (
    <ModernFormModal
      open={open}
      title={title}
      subtitle="Lengkapi rincian invoice dan dokumen transkrip peserta"
      busy={busy}
      error={error}
      onSubmit={() => {
        const pesan = validasi();
        if (pesan) {
          setPesanLokal(pesan);
          return;
        }
        setPesanLokal(null);
        onSubmit(toPembayaranPayload(values), berkas);
      }}
      onClose={onClose}
      maxWidth="md"
    >
      {pesanLokal ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {pesanLokal}
        </Alert>
      ) : null}

      <Box sx={{ display: 'grid', gap: '18px' }}>
        {/* ---------------------------------------------------
         * Bagian 1 — Dokumen & Rilis
         * ----------------------------------------------- */}
        <Box
          sx={{
            background: MODERN.surface,
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              px: '14px',
              py: '10px',
              background: MODERN.primaryLight,
              borderBottom: `1px solid ${MODERN.border}`,
            }}
          >
            <span
              className="material-icons"
              aria-hidden="true"
              style={{ fontSize: 17, color: MODERN.primary }}
            >
              description
            </span>
            <Typography
              component="h3"
              sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.text }}
            >
              Dokumen &amp; Rilis
            </Typography>
          </Box>

          <Box sx={{ p: '14px', display: 'grid', gap: '14px' }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(220px, 1fr))' },
                gap: '14px',
              }}
            >
              <PembayaranUploadField
                field="invoice"
                label="Dokumen Invoice"
                value={values.invoice_link}
                pembayaranId={pembayaranId}
                pendingFile={berkas.invoice}
                onValueChange={(path) => ubah('invoice_link', path)}
                onPendingFile={(file) => setBerkas((prev) => ({ ...prev, invoice: file }))}
              />

              <PembayaranUploadField
                field="transcript"
                label="Dokumen Transkrip"
                value={values.transcript_link}
                pembayaranId={pembayaranId}
                pendingFile={berkas.transcript}
                onValueChange={(path) => ubah('transcript_link', path)}
                onPendingFile={(file) => setBerkas((prev) => ({ ...prev, transcript: file }))}
              />

              <ModernField htmlFor="field-tanggal_rilis_invoice" label="Tanggal Rilis Invoice">
                <TextField
                  id="field-tanggal_rilis_invoice"
                  fullWidth
                  size="small"
                  type="date"
                  value={values.tanggal_rilis_invoice}
                  onChange={(event) => ubah('tanggal_rilis_invoice', event.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </ModernField>

              <ModernField htmlFor="field-tanggal_rilis_transcript" label="Tanggal Rilis Transkrip">
                <TextField
                  id="field-tanggal_rilis_transcript"
                  fullWidth
                  size="small"
                  type="date"
                  value={values.tanggal_rilis_transcript}
                  onChange={(event) => ubah('tanggal_rilis_transcript', event.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </ModernField>

              <ModernField htmlFor="field-total_invoice" label="Total Invoice" hint="Tanpa simbol mata uang">
                <TextField
                  id="field-total_invoice"
                  fullWidth
                  size="small"
                  type="number"
                  value={values.total_invoice}
                  onChange={(event) => ubah('total_invoice', event.target.value)}
                />
              </ModernField>

              <ModernField htmlFor="field-keterangan_invoice" label="Keterangan Invoice">
                <TextField
                  id="field-keterangan_invoice"
                  fullWidth
                  size="small"
                  multiline
                  minRows={2}
                  value={values.keterangan_invoice}
                  onChange={(event) => ubah('keterangan_invoice', event.target.value)}
                />
              </ModernField>
            </Box>
          </Box>
        </Box>

        {/* ---------------------------------------------------
         * Bagian 2 — Pembayaran & Administrasi
         * ----------------------------------------------- */}
        <Box
          sx={{
            background: MODERN.surface,
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              px: '14px',
              py: '10px',
              background: MODERN.primaryLight,
              borderBottom: `1px solid ${MODERN.border}`,
            }}
          >
            <span
              className="material-icons"
              aria-hidden="true"
              style={{ fontSize: 17, color: MODERN.primary }}
            >
              account_balance_wallet
            </span>
            <Typography
              component="h3"
              sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.text }}
            >
              Pembayaran &amp; Administrasi
            </Typography>
          </Box>

          <Box sx={{ p: '14px', display: 'grid', gap: '14px' }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(220px, 1fr))' },
                gap: '14px',
              }}
            >
              <ModernField htmlFor="field-status_pembayaran" label="Status Pembayaran">
                <TextField
                  id="field-status_pembayaran"
                  fullWidth
                  size="small"
                  select
                  value={values.status_pembayaran}
                  onChange={(event) => ubah('status_pembayaran', event.target.value)}
                >
                  <MenuItem value="">—</MenuItem>
                  {STATUS_PEMBAYARAN.map((nilai) => (
                    <MenuItem key={nilai} value={nilai}>
                      {nilai}
                    </MenuItem>
                  ))}
                </TextField>
              </ModernField>

              <ModernField htmlFor="field-tahun_akademik" label="Tahun Akademik">
                <TextField
                  id="field-tahun_akademik"
                  fullWidth
                  size="small"
                  select
                  value={values.tahun_akademik}
                  onChange={(event) => ubah('tahun_akademik', event.target.value)}
                >
                  <MenuItem value="">—</MenuItem>
                  {tahunOpsi.map((item) => (
                    <MenuItem key={String(item.label)} value={String(item.nilai)}>
                      {item.label}
                    </MenuItem>
                  ))}
                </TextField>
              </ModernField>

              <ModernField htmlFor="field-semester" label="Semester">
                <TextField
                  id="field-semester"
                  fullWidth
                  size="small"
                  select
                  value={values.semester}
                  onChange={(event) => ubah('semester', event.target.value)}
                >
                  <MenuItem value="">—</MenuItem>
                  {(options?.semester ?? []).map((nilai) => (
                    <MenuItem key={nilai} value={nilai}>
                      {nilai}
                    </MenuItem>
                  ))}
                </TextField>
              </ModernField>

              <ModernField htmlFor="field-tanggal_pembayaran" label="Tanggal Pembayaran">
                <TextField
                  id="field-tanggal_pembayaran"
                  fullWidth
                  size="small"
                  type="date"
                  value={values.tanggal_pembayaran}
                  onChange={(event) => ubah('tanggal_pembayaran', event.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </ModernField>

              <PembayaranUploadField
                field="bukti"
                label="Bukti Pembayaran"
                value={values.bukti_pembayaran}
                pembayaranId={pembayaranId}
                pendingFile={berkas.bukti}
                onValueChange={(path) => ubah('bukti_pembayaran', path)}
                onPendingFile={(file) => setBerkas((prev) => ({ ...prev, bukti: file }))}
              />

              <ModernField htmlFor="field-dientry_oleh" label="Dientry Oleh" required>
                <TextField
                  id="field-dientry_oleh"
                  fullWidth
                  size="small"
                  value={values.dientry_oleh}
                  onChange={(event) => ubah('dientry_oleh', event.target.value)}
                />
              </ModernField>
            </Box>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            type="button"
            variant="text"
            color="inherit"
            onClick={onClose}
            disabled={busy}
            sx={{ color: MODERN.textMuted }}
          >
            Batal
          </Button>
        </Box>
      </Box>
    </ModernFormModal>
  );
}
