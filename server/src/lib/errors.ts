/**
 * Error domain aplikasi.
 *
 * Semua error yang melewati controller ini yang sampai ke client harus berupa
 * `AppError` — error lain dianggap bug dan menjadi 500 tanpa detail internal.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
  }
}

/** 404 — sumber daya tidak ditemukan. */
export function notFound(message = 'Data yang diminta tidak ditemukan'): AppError {
  return new AppError(404, 'NOT_FOUND', message);
}

/** 401 — belum login / sesi kedaluwarsa. */
export function unauthorized(message = 'Silakan login terlebih dahulu'): AppError {
  return new AppError(401, 'UNAUTHORIZED', message);
}

/** 403 — sudah login tapi tidak punya hak akses. */
export function forbidden(message = 'Anda tidak memiliki akses ke sumber daya ini'): AppError {
  return new AppError(403, 'FORBIDDEN', message);
}

/** 422 — validasi input gagal, accompanied errors per-field. */
export function validationError(
  message = 'Data yang dikirim tidak valid',
  fields?: Record<string, string>,
): AppError {
  return new AppError(422, 'VALIDATION_ERROR', message, fields);
}

/** 409 — bentrok data (duplikat unique / bentrok state). */
export function conflict(message = 'Data sudah ada / bentrok dengan data lain'): AppError {
  return new AppError(409, 'CONFLICT', message);
}

/** 400 — permintaan tidak bisa diproses. */
export function badRequest(message = 'Permintaan tidak valid'): AppError {
  return new AppError(400, 'BAD_REQUEST', message);
}
