/**
 * Deklarasi tipe untuk paket `multer`.
 *
 * `multer@2.x` belum menyertakan file `.d.ts` (paketnya hanya
 * mengosongkan `index.js` + `lib/`), dan paket `@types/multer` untuk v2
 * belum terbit. Daripada menambah dependency runtime ke types (yang
 * tak bisa di-*install* di lingkungan produksi), deklarasi minimum ini
 * ditulis lokal di `src/types/`.
 *
 * Yang dideklarasikan hanya permukaan API yang dipakai modul upload PSSP:
 * `memoryStorage`, `MulterError`, dan factory `multer()`.
 *
 * CATATAN: `fileFilter` dapat mengembalikan `AppError` milik proyek ini
 * (bukan `Error` biasa) — makanya callback-nya bertipe `(error: unknown)`.
 */

/** Berkas yang diterima multer. */
export interface MulterFile {
  /** Nama field di form. */
  fieldname: string;
  /** Nama berkas asli (dari klien). */
  originalname: string;
  /** Encoding karakter. */
  encoding: string;
  /** MIME type. */
  mimetype: string;
  /** Ukuran dalam byte. */
  size: number;
  /** Isi berkas (hanya terisi untuk memory storage). */
  buffer: Buffer;
}

/** Penyimpanan berkas — hanya `memoryStorage` yang dipakai. */
export interface MulterStorage {
  _handleFile(
    req: unknown,
    file: MulterFile,
    callback: (error: unknown, info: MulterFile) => void,
  ): void;
  _removeFile(
    req: unknown,
    file: MulterFile,
    callback: (error: unknown) => void,
  ): void;
}

/** Opsi `fileFilter`. */
export type MulterFileFilterCallback = (error: unknown, acceptFile?: boolean) => void;

/** Opsi pembuatan instance multer. */
export interface MulterOptions {
  /** Penyimpanan berkas. */
  storage?: MulterStorage;
  /** Batas ukuran & jumlah berkas. */
  limits?: {
    fileSize?: number;
    files?: number;
    fields?: number;
    parts?: number;
  };
  /** Penyaring tipe berkas. */
  fileFilter?: (
    req: unknown,
    file: MulterFile,
    callback: MulterFileFilterCallback,
  ) => void;
}

/** Middleware multer — populates `req.file` / `req.files`. */
export interface MulterMiddleware {
  (req: unknown, res: unknown, next: (error?: unknown) => void): void;
  single(fieldname: string): MulterMiddleware;
  array(fieldname: string, maxCount?: number): MulterMiddleware;
  fields(fields: { name: string; maxCount?: number }[]): MulterMiddleware;
  none(): MulterMiddleware;
  any(): MulterMiddleware;
}

/** Galat yang dilempar multer. */
export class MulterError extends Error {
  code: string;
  field?: string;
  constructor(code: string, field?: string, message?: string);
}

/** Penyimpanan di memori. */
export function memoryStorage(): MulterStorage;

/** Factory instance multer. */
export function multer(options?: MulterOptions): MulterMiddleware;
