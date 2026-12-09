import { ApiError } from '../api/client';

/**
 * Pesan galat yang ramah untuk user.
 *
 * Untuk 403 (Forbidden), pesan mentah dari server menyebut detail teknis
 * ("Role \"siswa\" tidak memiliki izin \"list\" pada halaman \"users\"") —
 * itu membingungkan untuk user biasa. Diganti penjelasan yang jelas.
 *
 * @param error Galat dari query.
 * @param fallback Pesan bawaan bila galat tak dikenal.
 */
export function pesanGalat(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status === 403) {
    return 'Anda tidak memiliki izin untuk membuka halaman ini. Hubungi administrator bila Anda merasa ini keliru.';
  }

  if (error instanceof Error) return error.message;

  return fallback;
}
