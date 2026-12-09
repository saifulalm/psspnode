/**
 * Format waktu lokal untuk seluruh aplikasi web.
 *
 * Server mengirim timestamp sebagai ISO **UTC**. Tanpa konversi, jam yang
 * tampil meleset 7 jam dari waktu lokal pengguna (WIB).
 *
 * Waktu lokal yang dipakai: `Asia/Jakarta` (WIB, UTC+7).
 */

/** Zona waktu lokal aplikasi. */
const ZONA_WAKTU = 'Asia/Jakarta';

/**
 * Ubah ISO UTC menjadi tanggal & jam waktu lokal.
 *
 * Format TANGGAL & JAM dipisah. `toLocaleTimeString('id-ID')` memakai
 * TITIK sebagai pemisah jam (`14.30.00`) walau `hour12: false` — jadi
 * jamnya diformat manual agar konsisten (`14:30:00`).
 *
 * @param iso Waktu ISO dari server.
 * @param DenganDetik Tampilkan detik? (default: ya)
 */
export function formatWaktuLokal(iso: string | null | undefined, denganDetik = true): string {
  if (!iso) return '—';

  const tanggal = new Date(iso);
  if (Number.isNaN(tanggal.getTime())) return '—';

  const tanggalPart = tanggal.toLocaleDateString('id-ID', {
    timeZone: ZONA_WAKTU,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const jam = tanggal.toLocaleString('en-US', {
    timeZone: ZONA_WAKTU,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return denganDetik ? `${tanggalPart} ${jam}` : `${tanggalPart} ${jam.slice(0, 5)}`;
}
