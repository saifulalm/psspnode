import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';

/**
 * Komponen foto profil peserta (R15).
 *
 * Dua sumber tampilan:
 * 1. Berkas foto (`siswa.profilephoto`) — dibaca lewat
 *    `GET /api/uploads/<nama>`. Endpoint itu butuh cookie sesi, jadi
 *    dipakai `<img>` biasa, bukan `fetch` blob.
 * 2. Avatar inisial — fallback saat `profilephoto` NULL (kondisi saat
 *    ini: semua peserta belum punya foto) atau saat berkas gagal dimuat.
 *
 * Fallback inisial adalah jalur utama saat ini, bukan pelengkap — jadi
 * harus selalu tampil sesuatu, tak pernah `<img>` rusak.
 */

/** Props ProfilFoto. */
export interface ProfilFotoProps {
  /** Nama lengkap peserta (dipakai untuk inisial & alt). */
  nama: string | null | undefined;
  /** Nama berkas foto profil; null bila belum ada. */
  foto: string | null | undefined;
  /** Panjang sisi kotak foto (px). */
  ukuran?: number;
}

/**
 * Inisial dari nama lengkap — maksimal dua huruf.
 *
 * @param nama Nama lengkap.
 */
export function inisial(nama: string | null | undefined): string {
  if (!nama) return '?';
  const bagian = nama.trim().split(/\s+/).slice(0, 2);
  return bagian.map((kata) => kata.charAt(0).toUpperCase()).join('') || '?';
}

/**
 * Bangun URL endpoint `GET /api/uploads/:filename`.
 *
 * @param foto Nama berkas (bisa berisi path).
 * @returns URL absolut dari path web, atau `null` bila foto kosong.
 */
export function urlFotoProfil(foto: string | null | undefined): string | null {
  if (!foto) return null;

  const namaBerkas = foto.split(/[\\/]/).pop();
  if (!namaBerkas) return null;

  return `/api/uploads/${encodeURIComponent(namaBerkas)}`;
}

/**
 * Kotak foto profil dengan fallback avatar inisial.
 *
 * @param props Props komponen.
 */
export function ProfilFoto({ nama, foto, ukuran = 120 }: ProfilFotoProps) {
  const [gagal, setGagal] = useState(false);
  const url = urlFotoProfil(foto);

  // Reset state "gagal" saat foto BERUBAH. Tanpa ini, gambar yang gagal
  // dimuat untuk satu peserta membuat instance komponen yang sama
  // terus menampilkan inisial — termasuk untuk peserta berikutnya yang
  // fotonya sebenarnya ada (mis. daftar dirender ulang).
  const fotoSebelumnya = useRef(url);
  useEffect(() => {
    if (fotoSebelumnya.current !== url) {
      fotoSebelumnya.current = url;
      setGagal(false);
    }
  }, [url]);

  const gayaKotak = {
    width: ukuran,
    height: ukuran,
    borderRadius: `${MODERN.radius.circle}px`,
    overflow: 'hidden',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: MODERN.primary,
    color: '#fff',
    // PENTING: satuan px, BUKAN rem. Versi sebelumnya memakai
    // `${ukuran / 6}rem` → "20rem" = 320px, sehingga inisial 320px tak
    // muat di kotak 120px dan terpotong keluar lingkaran.
    fontSize: `${Math.max(12, Math.round(ukuran / 6))}px`,
    fontWeight: 700,
    boxShadow: MODERN_SHADOW.md,
    border: `1px solid ${MODERN.border}`,
  } as const;

  // Foto ada tapi gagal dimuat → jatuh ke inisial.
  if (url && !gagal) {
    return (
      <Box sx={gayaKotak} data-testid="profil-foto">
        <img
          src={url}
          alt={`Foto profil ${nama ?? 'peserta'}`}
          onError={() => setGagal(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </Box>
    );
  }

  return (
    <Box sx={gayaKotak} data-testid="profil-foto" aria-label={`Foto profil ${nama ?? 'peserta'}`}>
      {inisial(nama)}
    </Box>
  );
}
