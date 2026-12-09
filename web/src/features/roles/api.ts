import { apiGet, apiPatch, apiPost } from '../../api/client';

/** Baris akun dari `GET /api/users`. */
export interface AccountRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  roles: string;
  provinsi: string | null;
  kabkota: string | null;
  account_status: string;
  email_status: string;
  created_at: string | null;
  siswa: { id: number; nama: string } | null;
}

/** Hasil `POST /api/users/:id/credentials/resend`. */
export interface CredentialDelivery {
  user: { id: number; name: string; email: string; phone: string | null; roles: string };
  expiresAt: string;
  resetUrl: string;
  message: string;
  emailLink: string | null;
  whatsappLink: string | null;
}

/** Pilihan mahasiswa untuk pembuatan akun. */
export interface StudentOption {
  id: number;
  nama: string;
  email: string;
  nik: string | null;
  hasAccount: boolean;
}

/** Matriks permission: `matrix[role][page] = actions[]`. */
export type PermissionMatrix = Record<string, Record<string, string[]>>;

/** Semua role yang bisa ditetapkan administrator. */
export const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'administrator', label: 'Administrator' },
  { value: 'provinsi', label: 'Provinsi' },
  { value: 'kabkota', label: 'Kab/Kota' },
  { value: 'siswa', label: 'Siswa' },
  { value: 'kemendagri', label: 'Kemendagri' },
  { value: 'kemenlu', label: 'Kemenlu' },
  { value: 'gubernur', label: 'Gubernur' },
];

/** Label role untuk ditampilkan. */
export function labelRole(role: string | null | undefined): string {
  if (!role) return '—';
  return ROLE_OPTIONS.find((option) => option.value === role.trim().toLowerCase())?.label ?? role;
}

/** Ambil seluruh akun (administrator). */
export function fetchAccounts() {
  return apiGet<AccountRow[]>('/api/users');
}

/** Ambil matriks permission semua role. */
export function fetchPermissionMatrix() {
  return apiGet<{ matrix: PermissionMatrix }>('/api/users/permissions');
}

/** Jumlah mahasiswa (dari `meta.total` daftar siswa). */
export async function fetchStudentTotal(): Promise<number> {
  const body = (await apiGet<unknown>('/api/siswa?page=1&pageSize=1')) as unknown as {
    meta?: { total?: number };
  };
  return body.meta?.total ?? 0;
}

/** Cari mahasiswa yang akan dibuatkan akun. */
export function fetchStudentOptions(search: string) {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiGet<StudentOption[]>(`/api/users/students/options${query}`);
}

/** Ubah role satu akun. */
export function updateRole(userId: number, role: string) {
  return apiPatch<{ id: number; roles: string }>(`/api/users/${userId}/role`, { role });
}

/** Buat akun login untuk satu mahasiswa (idempoten di server). */
export function createStudentAccount(siswaId: number) {
  return apiPost<{ id: number; name: string; email: string; created: boolean }>(
    `/api/users/students/${siswaId}/account`,
  );
}

/** Terbitkan tautan kredensial siap-kirim untuk satu akun. */
export function resendCredentials(userId: number) {
  return apiPost<CredentialDelivery>(`/api/users/${userId}/credentials/resend`);
}
