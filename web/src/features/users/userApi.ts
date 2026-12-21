import { apiGet, apiPatch } from '../../api/client';

/**
 * Klien API Manajemen User.
 *
 * Bentuk baris akun mengikuti `GET /api/users` (server). Field `siswa`
 * berisi ringkasan baris peserta yang tertaut ke akun itu — kalau ada,
 * role akun terkunci pada `siswa` (semua mahasiswa satu role).
 */

/** Baris akun dari `GET /api/users`. */
export interface UserListRow {
  id: number;
  name: string | null;
  email: string | null;
  phone?: string | null;
  roles: string | null;
  provinsi: string | null;
  kabkota: string | null;
  account_status: string | null;
  email_status: string | null;
  created_at: string | null;
  /** Baris peserta yang tertaut ke akun ini (role `siswa`). */
  siswa?: { id: number; nama: string } | null;
}

/**
 * Terjemahkan nama role DB ke label Bahasa Indonesia.
 *
 * @param role Nama role dari server (lowercase).
 */
export function labelRole(role: string | null | undefined): string {
  if (!role) return '—';
  const peta: Record<string, string> = {
    administrator: 'Administrator',
    kemendagri: 'Kemendagri',
    provinsi: 'Provinsi',
    kabkota: 'Kab/Kota',
    gubernur: 'Gubernur',
    kemenlu: 'Kemenlu',
    siswa: 'Siswa',
  };
  return peta[role.trim().toLowerCase()] ?? role;
}

/**
 * Daftar seluruh akun.
 */
export function fetchUsers() {
  return apiGet<UserListRow[]>('/api/users');
}

/**
 * Ubah role satu akun.
 *
 * Server menolak akun yang tertaut ke baris peserta (`ROLE_SISWA_LOCKED`)
 * dan administrator yang mengubah role dirinya sendiri.
 */
export function updateUserRole(userId: number, role: string) {
  return apiPatch<{ id: number; roles: string }>(`/api/users/${userId}/role`, { role });
}

/**
 * Opsi role yang boleh ditetapkan.
 *
 * Role `siswa` TIDAK bisa dipilih bebas: akun siswa dibuat lewat
 * "Buat akun mahasiswa" supaya tautan ke baris peserta terbentuk benar.
 */
export const ROLE_PILIHAN = [
  { value: 'administrator', label: 'Administrator' },
  { value: 'provinsi', label: 'Provinsi' },
  { value: 'kabkota', label: 'Kab/Kota' },
  { value: 'kemendagri', label: 'Kemendagri' },
  { value: 'kemenlu', label: 'Kemenlu' },
  { value: 'gubernur', label: 'Gubernur' },
] as const;
