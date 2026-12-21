import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { fetchPortalAkses, type FiturAkses } from '../features/portal/api';

/**
 * Akses fitur milik siswa yang sedang login.
 *
 * Sumber kebenaran tetap server (`GET /api/portal/akses`): menu dan kartu
 * hanya disembunyikan sebagai kenyamanan, endpoint modulnya tetap menolak
 * permintaan langsung lewat `requireFiturSiswa` (403).
 *
 * Halaman yang bukan milik siswa (Data Entry, Manajemen User, App Logs, dan
 * sejenisnya) tidak pernah muncul di menu siswa — batas itu ditetapkan di
 * `HALAMAN_SISWA`, bukan disimpulkan dari ACL legacy yang memberi `list`
 * ke banyak halaman.
 */

/** Halaman sidebar yang dipetakan ke fitur siswa. */
const HALAMAN_FITUR: Record<string, FiturAkses['fitur']> = {
  beasiswa: 'beasiswa',
  pembayaran: 'pembayaran',
  dokumen: 'dokumen',
  dokumen_upload: 'dokumen',
  universitas: 'universitas',
  jurusan: 'universitas',
};

/** Halaman yang selalu boleh dilihat siswa (portal pribadi & forum). */
const HALAMAN_TETAP = new Set(['home', 'portal', 'forum']);

/**
 * Apakah halaman boleh dilihat siswa menurut akses efektifnya.
 *
 * @param page Nama halaman ACL (mis. `beasiswa`, `dokumen_upload`).
 */
export function bolehHalamanSiswa(
  page: string,
  akses: FiturAkses[] | undefined,
): boolean {
  if (HALAMAN_TETAP.has(page)) return true;
  const fitur = HALAMAN_FITUR[page];
  // Halaman yang bukan modul siswa tidak pernah lolos, walau ACL legacy
  // memberi `list` ke role `siswa` (mis. `users`, `app_logs`).
  if (!fitur) return false;
  // Selama akses belum termuat, ikuti default server (boleh) supaya menu tidak
  // berkedip; server tetap menolak 403 bila fiturnya ternyata dimatikan.
  if (!Array.isArray(akses)) return true;
  return akses.find((baris) => baris.fitur === fitur)?.diizinkan === true;
}

/** Akses fitur siswa yang login + pemeriksa halaman. */
export function useAksesSiswa() {
  const { user } = useAuth();
  const siswa = user?.roles?.trim().toLowerCase() === 'siswa';
  const query = useQuery({
    queryKey: ['portal', 'akses'],
    // Server bisa membalas bentuk lain (mis. galat yang sudah dinormalisasi);
    // pastikan selalu array supaya pemanggil tak perlu memeriksa tipe.
    queryFn: async () => {
      const hasil = await fetchPortalAkses();
      return Array.isArray(hasil?.data) ? hasil.data : [];
    },
    enabled: siswa,
    staleTime: 60_000,
  });

  const data = query.data;
  /** Fitur (`beasiswa`, `pembayaran`, `dokumen`, `universitas`) boleh dipakai. */
  const boleh = (fitur: string): boolean => {
    if (!siswa) return true;
    return data?.find((baris) => baris.fitur === fitur)?.diizinkan === true;
  };
  /** Halaman sidebar boleh dilihat. */
  const bolehHalaman = (page: string): boolean => {
    if (!siswa) return true;
    return bolehHalamanSiswa(page, data);
  };

  return { boleh, bolehHalaman, isLoading: siswa && query.isPending, data: data ?? [] };
}
