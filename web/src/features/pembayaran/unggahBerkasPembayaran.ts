import { apiUpload } from '../../api/client';
import type { PembayaranUploadKey } from './PembayaranUploadField';

/**
 * Unggah berkas transkrip/invoice/bukti milik satu baris `pembayaran`.
 *
 * Dipakai halaman Invoice & Transkrip dan modal "Unggah Berkas Baru" di
 * halaman Profil Beasiswa — keduanya menulis ke tabel yang sama lewat
 * `POST /api/uploads/pembayaran/:id/:field`.
 *
 * Berkas dikirim satu per satu agar galat menunjuk field yang gagal.
 */
export async function unggahBerkasPembayaran(
  pembayaranId: number,
  files: Record<PembayaranUploadKey, File | null>,
): Promise<void> {
  const urutan: PembayaranUploadKey[] = ['invoice', 'transcript', 'bukti'];
  for (const field of urutan) {
    const file = files[field];
    if (!file) continue;
    const formData = new FormData();
    formData.append('file', file);
    await apiUpload(`/api/uploads/pembayaran/${pembayaranId}/${field}`, formData);
  }
}
