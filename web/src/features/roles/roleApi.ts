import { apiGet, apiPatch, apiPost } from '../../api/client';

/**
 * Klien API registry role & hak akses.
 *
 * Matriks hak akses yang ditegakkan server berasal dari kode
 * (`ROLE_PAGES` di `@pssp/shared`). Endpoint di sini menyediakan
 * PENGLIHATAN rinci + penyelarasan tabel `role_permissions` (display-only).
 */

/** Ringkasan satu role. */
export interface RoleRingkas {
  role: string;
  label: string;
  description: string;
  jumlah_halaman: number;
  /** Jumlah halaman yang diblokir server untuk role ini. */
  jumlah_halaman_terblokir: number;
  jumlah_aksi: number;
  jumlah_akun: number;
  role_siswa: boolean;
}

/** Satu baris matriks: halaman + aksi yang diizinkan. */
export interface BarisMatriks {
  halaman: string;
  label: string;
  aksi: string[];
  exclude: boolean;
  /** Benar bila halaman ini diblokir server untuk role tersebut. */
  dibatasi: boolean;
}

/** Matriks rinci satu role. */
export interface MatriksRole {
  role: string;
  label: string;
  description: string;
  halaman: BarisMatriks[];
  label_aksi: Record<string, string>;
}

/** Metadata aksi untuk header kolom. */
export interface MetaAksi {
  aksi: string;
  label: string;
}

/** Selisih antara matriks kode dan isi tabel DB. */
export interface SelisihMatriks {
  role: string;
  halaman: string;
  aksi: string;
  hanya_di: 'kode' | 'db';
}

/** Daftar role + jumlah akunnya. */
export function fetchRoles() {
  return apiGet<RoleRingkas[]>('/api/roles');
}

/** Matriks rinci satu role. */
export function fetchRoleMatrix(role: string) {
  return apiGet<MatriksRole>(`/api/roles/${encodeURIComponent(role)}/matrix`);
}

/** Daftar aksi untuk header kolom matriks. */
export function fetchAksiMatriks() {
  return apiGet<MetaAksi[]>('/api/roles/matrix/actions');
}

/** Perbedaan matriks kode vs tabel DB. */
export function fetchSelisihMatriks() {
  return apiGet<SelisihMatriks[]>('/api/roles/matrix/selisih');
}

/** Salin matriks kode ke tabel `role_permissions`. */
export function sinkronkanMatriks() {
  return apiPost<{ ditulis: number; dihapus: number }>('/api/roles/matrix/sinkron');
}

/** Ubah nama & deskripsi tampilan satu role. */
export function perbaruiMetaRole(role: string, payload: { display_name?: string; description?: string }) {
  return apiPatch<{ role: string; label: string; description: string }>(
    `/api/roles/${encodeURIComponent(role)}`,
    payload,
  );
}
