import { Router } from 'express';
import multer from 'multer';
import {
  serveUploadHandler,
  uploadDokumenPembayaranHandler,
  uploadDokumenSiswaHandler,
  uploadFotoSiswaHandler,
} from '../controllers/upload.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { AppError } from '../lib/errors';
import {
  ALLOWED_FILE_MIME,
  ALLOWED_PHOTO_MIME,
  MAX_FILE_BYTES,
  MAX_PHOTO_BYTES,
} from '../services/upload.service';

/**
 * Router unggah berkas.
 *
 * Penyimpanan memakai **memory storage** — berkas ditahan di RAM lalu
 * ditulis ke disk oleh service. Alasannya: nama berkas dibuat server
 * (bukan dari input pengguna), jadi `diskStorage` tak menambah manfaat
 * apa pun, dan memory storage menghindari file sampah di disk bila
 * validasi gagal.
 */

/**
 * Filter multer: batasi MIME & ukuran sebelum berkas masuk ke service.
 *
 * Validasi ultimate tetap di service (Whitelist MIME + ukuran) — filter
 * ini cuma lapisan pertama yang murah.
 *
 * @param allowedMime Daftar MIME yang diizinkan.
 * @param maxBytes Batas ukuran.
 */
function buatFilter(allowedMime: readonly string[], maxBytes: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, callback) => {
      // Multer memakai `file.mimetype` (lowercase 't').
      if (!allowedMime.includes(file.mimetype)) {
        callback(
          new AppError(
            400,
            'UNSUPPORTED_FILE_TYPE',
            `Tipe berkas "${file.mimetype}" tidak didukung.`,
          ),
        );
        return;
      }
      callback(null, true);
    },
  });
}

/** Middleware upload foto profil (3 MB, gambar saja). */
const uploadFoto = buatFilter(ALLOWED_PHOTO_MIME, MAX_PHOTO_BYTES);

/** Middleware upload dokumen (10 MB, PDF/gambar/dokumen office). */
const uploadDokumen = buatFilter(ALLOWED_FILE_MIME, MAX_FILE_BYTES);

/**
 * Ubah error multer menjadi `AppError` yang ramah.
 *
 * `LIMIT_FILE_SIZE` → 413 dengan pesan jelas; error lain dibiarkan
 * (akan tertangani error handler global sebagai 500).
 */
function tanganiErrorMulter(
  error: unknown,
  _req: import('express').Request,
  _res: import('express').Response,
  next: import('express').NextFunction,
): void {
  // `AppError` dari `fileFilter` (tipe berkas tak didukung) harus
  // diteruskan apa adanya — kalau tidak, ia jadi 500 generik dan
  // pesan aslinya hilang.
  if (error instanceof AppError) {
    next(error);
    return;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      next(
        new AppError(
          413,
          'FILE_TOO_LARGE',
          'Ukuran berkas melebihi batas yang diizinkan.',
        ),
      );
      return;
    }
    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      next(
        new AppError(400, 'INVALID_FIELD', 'Field berkas tidak dikenali.'),
      );
      return;
    }
  }
  next(error);
}

/**
 * Router unggah.
 *
 * SEMUA endpoint butuh login. Serve berkas butuh izin baca `siswa`
 * (semua file adalah data pribadi peserta).
 */
export const uploadRouter = Router();

uploadRouter.post(
  '/siswa/:id/photo',
  requireAuth,
  requireCsrf,
  requirePermission('siswa', 'edit'),
  uploadFoto.single('photo'),
  tanganiErrorMulter,
  uploadFotoSiswaHandler,
);

uploadRouter.post(
  '/pembayaran/:id/:field',
  requireAuth,
  requireCsrf,
  requirePermission('pembayaran', 'edit'),
  uploadDokumen.single('file'),
  tanganiErrorMulter,
  uploadDokumenPembayaranHandler,
);

uploadRouter.post(
  '/siswa/:id/dokumen',
  requireAuth,
  requireCsrf,
  requirePermission('dokumen_upload', 'add'),
  uploadDokumen.single('file'),
  tanganiErrorMulter,
  uploadDokumenSiswaHandler,
);

uploadRouter.get(
  '/:filename',
  requireAuth,
  requirePermission('siswa', 'view'),
  serveUploadHandler,
);
