/**
 * Klien HTTP untuk API PSSP.
 *
 * Aturan:
 * - selalu mengirim cookie session (`credentials: 'include'`),
 * - request mutasi menyertakan header `X-CSRF-Token`,
 * - error dinormalisasi menjadi `ApiError` supaya UI bisa menampilkan pesan
 *   dan menandai field yang bermasalah.
 */

/** Bentuk error API yang sudah dinormalisasi. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Bentuk response sukses API. */
export interface ApiSuccess<T> {
  data: T;
  meta?: {
    total: number;
    page: number;
    limit: number;
    pages: number;
  };
}

/** Token CSRF — diisi setelah login, dipakai untuk request mutasi. */
let csrfToken: string | null = null;

/** Simpan token CSRF hasil login. */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

/** Ambil token CSRF saat ini. */
export function getCsrfToken(): string | null {
  return csrfToken;
}

/** Opsi tambahan untuk pemanggilan API. */
export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

/**
 * Panggil API.
 *
 * @param path Path relatif, mis. `/api/siswa`.
 * @param options Metode, header, dan body.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiSuccess<T>> {
  const { body, headers, ...rest } = options;

  const finalHeaders = new Headers(headers);
  finalHeaders.set('Accept', 'application/json');

  const method = (rest.method ?? 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  if (body !== undefined) {
    finalHeaders.set('Content-Type', 'application/json');
  }

  if (isMutation && csrfToken) {
    finalHeaders.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(path, {
    ...rest,
    method,
    headers: finalHeaders,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const teks = await response.text();
  let payload: unknown = null;
  if (teks) {
    try {
      payload = JSON.parse(teks);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errorBody = (payload as { error?: { code?: string; message?: string; fields?: Record<string, string> } })
      ?.error;
    throw new ApiError(
      response.status,
      errorBody?.code ?? 'UNKNOWN_ERROR',
      errorBody?.message ?? `Permintaan gagal (${response.status})`,
      errorBody?.fields,
    );
  }

  return payload as ApiSuccess<T>;
}

/** Permintaan GET. */
export function apiGet<T>(path: string, options: RequestOptions = {}): Promise<ApiSuccess<T>> {
  return apiRequest<T>(path, { ...options, method: 'GET' });
}

/** Permintaan POST. */
export function apiPost<T>(path: string, body?: unknown, options: RequestOptions = {}) {
  return apiRequest<T>(path, { ...options, method: 'POST', body });
}

/** Permintaan PATCH. */
export function apiPatch<T>(path: string, body?: unknown, options: RequestOptions = {}) {
  return apiRequest<T>(path, { ...options, method: 'PATCH', body });
}

/** Permintaan PUT. */
export function apiPut<T>(path: string, body?: unknown, options: RequestOptions = {}) {
  return apiRequest<T>(path, { ...options, method: 'PUT', body });
}

/** Permintaan DELETE. */
export function apiDelete<T>(path: string, options: RequestOptions = {}): Promise<ApiSuccess<T>> {
  return apiRequest<T>(path, { ...options, method: 'DELETE' });
}

/**
 * Permintaan multipart (unggah berkas).
 *
 * Bentuk body `FormData` — browser yang menambahkan header
 * `Content-Type` + boundary, jadi jangan pernah men-set manual.
 *
 * Token CSRF tetap dikirim lewat header `X-CSRF-Token`.
 *
 * @param path Path relatif, mis. `/api/uploads/siswa/1/photo`.
 * @param formData Data formulir (berkas + field biasa).
 */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: RequestOptions = {},
): Promise<ApiSuccess<T>> {
  const { headers, ...rest } = options;
  const finalHeaders = new Headers(headers);
  finalHeaders.set('Accept', 'application/json');

  // `Content-Type` SENGAJA tak di-set — boundary hanya boleh dibuat
  // oleh browser. Men-set manual membuat body tak terbaca.
  if (csrfToken) {
    finalHeaders.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(path, {
    ...rest,
    method: 'POST',
    headers: finalHeaders,
    credentials: 'include',
    body: formData,
  });

  const teks = await response.text();
  let payload: unknown = null;
  if (teks) {
    try {
      payload = JSON.parse(teks);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errorBody = (payload as { error?: { code?: string; message?: string; fields?: Record<string, string> } })
      ?.error;
    throw new ApiError(
      response.status,
      errorBody?.code ?? 'UNKNOWN_ERROR',
      errorBody?.message ?? `Permintaan gagal (${response.status})`,
      errorBody?.fields,
    );
  }

  return payload as ApiSuccess<T>;
}
