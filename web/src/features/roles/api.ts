import { apiGet, apiPost } from '../../api/client';

/** Hasil `POST /api/users/:id/credentials/resend`. */
export interface CredentialDelivery {
  user: { id: number; name: string; email: string; phone: string | null; roles: string };
  expiresAt: string;
  resetUrl: string;
  message: string;
  emailLink: string | null;
  whatsappLink: string | null;
}

/**
 * Pilihan mahasiswa untuk pembuatan akun.
 */
export interface StudentOption {
  id: number;
  nama: string;
  email: string;
  nik: string | null;
  hasAccount: boolean;
}

/** Cari mahasiswa yang akan dibuatkan akun. */
export function fetchStudentOptions(search: string) {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiGet<StudentOption[]>(`/api/users/students/options${query}`);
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
