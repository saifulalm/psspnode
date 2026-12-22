import { useState, type ReactNode } from 'react';
import { Box } from '@mui/material';
import { ViewerDokumen } from './ViewerDokumen';
import { namaBerkas as ambilNamaBerkas } from '../../lib/tautanBerkas';

/**
 * Tombol/pengganti tautan untuk MEMBUKA dokumen di viewer aman.
 *
 * Pengganti langsung `<a href="/api/uploads/x" target="_blank">`: alih-alih
 * membuka tab baru (yang memunculkan toolbar PDF dengan tombol unduh),
 * komponen ini membuka `ViewerDokumen` di dalam aplikasi. Menu klik kanan
 * tertutup dan tombol unduh baru muncul setelah kata sandi unduh.
 *
 * Nilai `nilai` boleh berupa nama berkas polos, path legacy
 * (`uploads/files/x.pdf`), atau URL absolut — nama berkasnya diekstrak
 * dengan util yang sama (`namaBerkas`).
 */

/** Props TombolLihatBerkas. */
export interface TombolLihatBerkasProps {
  /** Nilai berkas dari database (nama polos / path / URL). */
  nilai: string | null | undefined;
  /** Judul dialog; default nama berkas. */
  judul?: string;
  /** Isi tautan (ikon + teks). */
  children: ReactNode;
  /** Gaya tambahan untuk pemicu. */
  sx?: Record<string, unknown>;
}

/**
 * Pemicu viewer dokumen aman.
 *
 * @param props Props komponen.
 */
export function TombolLihatBerkas({ nilai, judul, children, sx }: TombolLihatBerkasProps) {
  const [terbuka, setTerbuka] = useState(false);
  const nama = ambilNamaBerkas(nilai);

  // Tanpa nama berkas yang sah, tak ada yang bisa ditampilkan.
  if (!nama) return null;

  return (
    <>
      <Box
        component="button"
        type="button"
        onClick={() => setTerbuka(true)}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          font: 'inherit',
          color: 'inherit',
          p: 0,
          ...sx,
        }}
      >
        {children}
      </Box>
      <ViewerDokumen
        nama={terbuka ? nama : null}
        judul={judul}
        onTutup={() => setTerbuka(false)}
      />
    </>
  );
}
