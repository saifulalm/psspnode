import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Komponen unggah berkas modern (R13).
 *
 * Dipakai untuk:
 * - foto profil siswa (`siswa.profilephoto`),
 * - dokumen transkrip / invoice / bukti pembayaran (`pembayaran`).
 *
 * Sifat:
 * - **managed** — nilai & callback dikendalikan penuh oleh pemanggil
 *   (form wizard/ edit), komponen ini tak menyimpan state berkas sendiri
 *   kecuali untuk pratinjau,
 * - **drag & drop** + tombol browse,
 * - **validasi sisi klien** (tipe & ukuran) sebagai umpan balik cepat —
 *   validasi ultimate tetap milik server,
 * - **path relatif** yang tersimpan di DB ditampilkan sebagai tautan
 *   unduh lewat `/api/uploads/<nama>`.
 *
 * CATATAN AKSESIBILITAS: ikon di dalam tombol diberi `aria-hidden` supaya
 * tak ikut masuk ke accessible name (tombol jadi "Unggah Foto" bukan
 * "cloud_upload Unggah Foto").
 */

/** Props ModernFileUpload. */
export interface ModernFileUploadProps {
  /** Label field (ditampilkan di atas area unggah). */
  label: string;
  /** Nama field (untuk `id` & asosiasi label). */
  name: string;
  /**
   * Path relatif berkas yang sudah tersimpan (mis.
   * `uploads/photos/abc.jpg`), atau `null` bila belum ada.
   */
  value?: string | null;
  /** MIME type yang diizinkan. */
  accept?: string[];
  /** Batas ukuran dalam byte. */
  maxBytes?: number;
  /** Nama berkas saat ini (dipakai pada label tombol). */
  fileName?: string | null;
  /** Pesan galat (dari server atau validasi lokal). */
  error?: string;
  /** Unggahan sedang berjalan? */
  busy?: boolean;
  /** Berkas dipilih (dipanggil saat pengguna memilih berkas baru). */
  onSelect: (file: File) => void;
  /** Berkas dihapus (dipanggil saat pengguna menekan tombol hapus). */
  onClear?: () => void;
  /** Teks tombol browse. */
  buttonLabel?: string;
}

/**
 * Format ukuran berkas menjadi string yang enak dibaca.
 *
 * @param bytes Ukuran dalam byte.
 */
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Area unggah berkas.
 *
 * @param props Props komponen.
 */
export function ModernFileUpload({
  label,
  name,
  value,
  accept = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  maxBytes = 3 * 1024 * 1024,
  fileName,
  error,
  busy = false,
  onSelect,
  onClear,
  buttonLabel = 'Pilih Berkas',
}: ModernFileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pesanLokal, setPesanLokal] = useState<string | null>(null);

  /**
   * Validasi berkas sebelum diteruskan ke pemanggil.
   *
   * @param file Berkas yang dipilih.
   */
  function validasi(file: File): void {
    if (accept.length > 0 && !accept.includes(file.type)) {
      setPesanLokal(
        `Tipe berkas "${file.type || 'tidak dikenal'}" tidak didukung. Yang diizinkan: ${accept.join(', ')}.`,
      );
      return;
    }
    if (file.size > maxBytes) {
      setPesanLokal(
        `Ukuran berkas ${formatSize(file.size)} melebihi batas ${formatSize(maxBytes)}.`,
      );
      return;
    }
    setPesanLokal(null);
    onSelect(file);
  }

  /** Tangani berkas dari input file. */
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) validasi(file);
    // Reset nilai input supaya berkas yang sama bisa dipilih ulang.
    event.target.value = '';
  }

  /** Tangani berkas dari drag & drop. */
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) validasi(file);
  }

  const adaBerkas = Boolean(value || fileName);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <Typography
        component="label"
        htmlFor={`upload-${name}`}
        sx={{ fontSize: '0.75rem', fontWeight: 600, color: MODERN.textMuted }}
      >
        {label}
      </Typography>

      <Box
        data-testid={`file-upload-${name}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '12px 14px',
          borderRadius: `${MODERN_RADIUS.control}px`,
          border: `1px ${dragging ? 'solid' : 'dashed'} ${
            dragging ? MODERN.primary : MODERN.border
          }`,
          background: dragging ? MODERN.primaryLight : MODERN.surfaceMuted,
          transition: 'border-color 140ms cubic-bezier(0.22, 1, 0.36, 1), background 140ms',
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            width: 34,
            height: 34,
            borderRadius: '8px',
            background: MODERN.surface,
            color: MODERN.primary,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: MODERN_SHADOW.sm,
          }}
        >
          <span className="material-icons" style={{ fontSize: 18 }}>
            {adaBerkas ? 'description' : 'cloud_upload'}
          </span>
        </Box>

        <Box sx={{ minWidth: 0, flexGrow: 1 }}>
          {adaBerkas ? (
            <>
              <Typography
                component="p"
                sx={{
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: MODERN.text,
                  wordBreak: 'break-all',
                  lineHeight: 1.35,
                }}
              >
                {fileName ?? (value as string).split('/').pop()}
              </Typography>
              {value ? (
                <Typography
                  component="a"
                  href={`/api/uploads/${(value as string).split('/').pop()}`}
                  target="_blank"
                  rel="noreferrer"
                  sx={{
                    display: 'inline-block',
                    mt: '2px',
                    fontSize: '0.6875rem',
                    color: MODERN.primary,
                    textDecoration: 'none',
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  Lihat berkas
                </Typography>
              ) : null}
            </>
          ) : (
            <Typography component="p" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
              Tarik berkas ke sini, atau pilih dari perangkat. Maks{' '}
              {formatSize(maxBytes)}.
            </Typography>
          )}
        </Box>

        <input
          id={`upload-${name}`}
          ref={inputRef}
          type="file"
          accept={accept.join(',')}
          disabled={busy}
          onChange={handleChange}
          style={{ display: 'none' }}
        />

        <Button
          type="button"
          variant="outlined"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          startIcon={
            busy ? (
              <CircularProgress size={14} />
            ) : (
              // CATATAN: `upload` TIDAK ada di Material Icons v1.011 (2016)
              // — ia akan dirender sebagai TEKS LITERAL. `cloud_upload`
              // dipakai sebagai gantinya (sudah diverifikasi lewat
              // pengukuran lebar glyph di browser).
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 16 }}>
                cloud_upload
              </span>
            )
          }
          sx={{
            borderColor: MODERN.border,
            color: MODERN.textTable,
            borderRadius: `${MODERN_RADIUS.control}px`,
            flexShrink: 0,
            '&:hover': { borderColor: MODERN.textMuted, background: MODERN.hover },
          }}
        >
          {adaBerkas ? 'Ganti' : buttonLabel}
        </Button>

        {adaBerkas && onClear ? (
          <Button
            type="button"
            variant="text"
            disabled={busy}
            onClick={onClear}
            aria-label={`Hapus ${label}`}
            sx={{
              color: MODERN.textMuted,
              minWidth: 32,
              px: '4px',
              flexShrink: 0,
              '&:hover': { background: MODERN.hover, color: MODERN.danger },
            }}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 16 }}>
              close
            </span>
          </Button>
        ) : null}
      </Box>

      {pesanLokal || error ? (
        <Typography
          component="p"
          role="alert"
          sx={{ fontSize: '0.6875rem', color: MODERN.danger }}
        >
          {pesanLokal ?? error}
        </Typography>
      ) : null}
    </Box>
  );
}
