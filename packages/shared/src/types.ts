import type { Action, Role } from './acl';

export * from './acl';
export * from './enums';
export * from './nav';

/** Metadata paginasi yang menyertai setiap response list. */
export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

/** Bentuk response list standar API. */
export interface ListResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

/** Bentuk response error standar API. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

/** Pengguna yang sedang login (dikembalikan `GET /api/auth/me`). */
export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  roles: Role;
  /** diisi untuk role `provinsi` / `kabkota` — dipakai row-level scoping */
  provinsi: string | null;
  kabkota: string | null;
  profile_photo: string | null;
  /**
   * Akun wajib mengganti kata sandi sebelum boleh memakai aplikasi.
   *
   * TRUE hanya untuk akun siswa yang dibuat otomatis dengan kata sandi
   * awal — saat pertama masuk wajib mengganti kata sandi itu. Server yang
   * menegakkan (bukan cuma redirect di UI).
   */
  wajib_ganti_password: boolean;
}

/** Hasil `GET /api/auth/me` — user + hak akses. */
export interface MeResponse {
  user: CurrentUser;
  /** daftar aksi per halaman yang boleh diakses role ini */
  permissions: Record<string, Action[]>;
}

/** Query list yang didukung seluruh endpoint list. */
export interface ListQuery {
  search?: string;
  page?: number;
  limit?: number;
  orderby?: string;
  ordertype?: 'asc' | 'desc';
  /** filter per-field legacy, mis. `?provinsi=Papua` */
  [key: string]: unknown;
}

/** Field error validasi per-field (untuk form di frontend). */
export interface FieldErrors {
  [field: string]: string;
}
