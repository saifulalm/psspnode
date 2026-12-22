import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from '../lib/errors';
import { cariServerRoot } from '../lib/serverRoot';
import { S3Client } from '../lib/s3-client';

/**
 * Service upload berkas.
 *
 * Paritas dengan legacy:
 * - `system/BaseController.php:162` → `file_upload_settings['profilephoto']`:
 *   `{extensions: .jpg,.png,.gif,.jpeg, filesize: 3 (MB), limit: 1,
 *     returnfullpath: true, uploadDir: uploads/photos/}`,
 * - `config.php:55-59` → `UPLOAD_DIR = "uploads/"`,
 *   `UPLOAD_FILE_DIR = uploads/files/`, `UPLOAD_IMG_DIR = uploads/photos/`.
 *
 * Yang DIBAWA ke Node:
 * - folder `uploads/photos/` (foto profil) & `uploads/files/` (dokumen),
 * - batas 3 MB untuk foto,
 * - nama file **dibuat server** (bukan dari input user) supaya tidak ada
 *   path traversal atau tabrakan nama.
 *
 * Yang TIDAK dibawa: `returnfullpath: true` (URL absolut `SITE_ADDR`) —
 * Node tak punya konstanta SITE_ADDR, jadi yang disimpan adalah path
 * relatif (`uploads/photos/xxx.jpg`) dan file disajikan lewat endpoint
 * API yang butuh login + row-scope check.
 */

/** Direktori root proyek server — dasar untuk path relatif. */
const SERVER_ROOT = cariServerRoot(path.dirname(fileURLToPath(import.meta.url)));

/**
 * Folder dasar penyimpanan berkas.
 *
 * Default `server/uploads`, bisa dipindah tanpa mengubah data DB lewat
 * env `UPLOAD_ROOT` (mis. volume atau folder aplikasi lama). Kolom DB tetap
 * menyimpan path relatif `uploads/<folder>/<nama>`.
 */
const UPLOAD_ROOT = process.env.UPLOAD_ROOT
  ? path.resolve(process.env.UPLOAD_ROOT)
  : path.resolve(SERVER_ROOT, 'uploads');

/** Path absolut dari path relatif tersimpan (`uploads/files/a.pdf`). */
function pathDisk(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/');
  const tanpaPrefix = normalized.replace(/^uploads\//, '');
  return path.resolve(UPLOAD_ROOT, tanpaPrefix);
}

/**
 * Backend penyimpanan aktif.
 *
 * `disk` (default) → berkas di `UPLOAD_ROOT` seperti sebelumnya.
 * `s3` → berkas di object storage S3-compatible (RustFS / MinIO / S3).
 *
 * Dipilih lewat env supaya pindah backend tidak mengubah pemanggil:
 *   STORAGE_BACKEND=s3
 *   RUSTFS_ENDPOINT=http://127.0.0.1:9000
 *   RUSTFS_ACCESS_KEY=...  RUSTFS_SECRET_KEY=...  RUSTFS_BUCKET=pssp-dokumen
 *
 * `ponytail:` berkas lama di disk TIDAK otomatis dipindah saat backend
 * berganti — jalankan `node scripts/migrasi-ke-s3.mjs` sekali setelah
 * RustFS menyala.
 */
export const STORAGE_BACKEND = (process.env.STORAGE_BACKEND ?? 'disk').toLowerCase();

/**
 * Konfigurasi S3 di-snapshot saat modul dimuat, bukan dibaca ulang tiap
 * panggilan — supaya perilaku backend tidak berubah di tengah jalan bila
 * env disentuh proses lain, dan supaya bisa diuji.
 */
const KONFIG_S3 = {
  endpoint: process.env.RUSTFS_ENDPOINT,
  accessKeyId: process.env.RUSTFS_ACCESS_KEY,
  secretAccessKey: process.env.RUSTFS_SECRET_KEY,
  bucket: process.env.RUSTFS_BUCKET ?? 'pssp-dokumen',
  region: process.env.RUSTFS_REGION ?? 'us-east-1',
};

/** Klien S3 aktif, atau `null` saat backend disk / env belum lengkap. */
let klienS3: S3Client | null | undefined;

/** Klien object storage, dibuat sekali. */
export function klienObjectStorage(): S3Client | null {
  if (klienS3 === undefined) {
    if (STORAGE_BACKEND !== 's3') {
      klienS3 = null;
    } else if (!KONFIG_S3.endpoint || !KONFIG_S3.accessKeyId || !KONFIG_S3.secretAccessKey) {
      // Gagal cepat: lebih baik server menolak daripada diam-diam menulis
      // ke disk padahal admin mengira berkas masuk object storage.
      throw new AppError(
        500,
        'STORAGE_NOT_CONFIGURED',
        'STORAGE_BACKEND=s3 tetapi RUSTFS_ENDPOINT / RUSTFS_ACCESS_KEY / RUSTFS_SECRET_KEY belum diisi.',
      );
    } else {
      klienS3 = new S3Client({
        endpoint: KONFIG_S3.endpoint,
        accessKeyId: KONFIG_S3.accessKeyId,
        secretAccessKey: KONFIG_S3.secretAccessKey,
        bucket: KONFIG_S3.bucket,
        region: KONFIG_S3.region,
      });
    }
  }
  return klienS3;
}

/** Key objek S3 untuk sebuah path relatif (`uploads/files/a.pdf`). */
function keyS3(relativePath: string): string {
  return relativePath.replace(/\\/g, '/').replace(/^uploads\//, '');
}

/** Folder penyimpanan berkas, relatif terhadap root proyek server. */
export const UPLOAD_DIRS = {
  /** Foto profil siswa. */
  photo: 'uploads/photos',
  /** Dokumen transkrip / invoice / bukti pembayaran. */
  file: 'uploads/files',
} as const;

/** MIME type yang diizinkan untuk foto profil. */
export const ALLOWED_PHOTO_MIME = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
] as const;

/** MIME type yang diizinkan untuk dokumen. */
export const ALLOWED_FILE_MIME = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

/** Batas ukuran foto profil — 3 MB (parity legacy `filesize: 3`). */
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

/** Batas ukuran dokumen — 10 MB (legacy dropzone `maximum="10"`). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Peta ekstensi → MIME type (untuk kasus browser mengirim `application/octet-stream`). */
const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** Deskripsi berkas yang sudah diterima multer. */
export interface UploadedFile {
  /**
   * Nama berkas asli (dari klien) — hanya untuk metadata.
   *
   * PENTING: multer memakai nama field **`originalname`** (lowercase 'n'),
   * bukan `originalName`. Keduanya dipetakan di sini supaya service tak
   * perlu tahu detail internal multer.
   */
  originalname?: string;
  /** Alias camelCase dari `originalname`. */
  originalName?: string;
  /**
   * MIME type.
   *
   * Multer memakai nama field **`mimetype`** (lowercase 't'), bukan
   * `mimeType` — keduanya diterima di sini.
   */
  mimetype?: string;
  /** Alias camelCase dari `mimetype`. */
  mimeType?: string;
  /** Ukuran dalam byte. */
  size: number;
  /** Isi berkas. */
  buffer: Buffer;
}

/**
 * Ambil nama berkas asli dari bentuk multer.
 *
 * @param file Berkas dari multer.
 */
function namaAsli(file: UploadedFile): string {
  return file.originalName ?? file.originalname ?? '';
}

/** Hasil penyimpanan berkas. */
export interface StoredFile {
  /** Path relatif terhadap root proyek server, mis. `uploads/photos/abc.jpg`. */
  relativePath: string;
  /** Nama berkas yang dibuat server. */
  filename: string;
  /** MIME type. */
  mimeType: string;
  /** Ukuran dalam byte. */
  size: number;
  /** URL API untuk mengambil berkas. */
  url: string;
}

/**
 * Ambil MIME type yang aman untuk sebuah berkas.
 *
 * Browser kadang mengirim `application/octet-stream` untuk berkas yang
 * tak dikenal tipe-nya. Dalam kasus itu MIME dikoreksi dari EKSTENSI —
 *ekstensi hanya dipakai sebagai petunjuk, bukan sebagai sumber kebenaran
 * (validasi utama tetap whitelist MIME).
 *
 * @param file Berkas dari multer.
 */
function resolveMimeType(file: UploadedFile): string {
  const mime = file.mimeType ?? file.mimetype ?? 'application/octet-stream';
  if (mime && mime !== 'application/octet-stream') {
    return mime;
  }
  const ext = path.extname(namaAsli(file)).toLowerCase();
  return MIME_BY_EXTENSION[ext] ?? mime;
}

/**
 * Simpan berkas ke disk dengan nama yang dibuat server.
 *
 * @param file Berkas dari multer.
 * @param kind Folder tujuan (`photo` atau `file`).
 * @param allowedMime Daftar MIME yang diizinkan.
 * @param maxBytes Batas ukuran.
 * @throws AppError 400 bila tipe/ukuran tak memenuhi syarat.
 */
export async function storeUpload(
  file: UploadedFile,
  kind: keyof typeof UPLOAD_DIRS,
  allowedMime: readonly string[],
  maxBytes: number,
): Promise<StoredFile> {
  const mimeType = resolveMimeType(file);

  if (!allowedMime.includes(mimeType)) {
    throw new AppError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      `Tipe berkas "${mimeType}" tidak didukung. Yang diizinkan: ${allowedMime.join(', ')}.`,
    );
  }

  if (file.size > maxBytes) {
    const maksMb = Math.round(maxBytes / (1024 * 1024));
    throw new AppError(
      400,
      'FILE_TOO_LARGE',
      `Ukuran berkas melebihi batas ${maksMb} MB.`,
    );
  }

  // Nama berkas dibuat server — nama asli TIDAK dipakai. Ini menutup
  // celah path traversal (`../../config.php`) dan tabrakan nama.
  const ext = path.extname(namaAsli(file)).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const filename = `${randomBytes(16).toString('hex')}${ext}`;

  const folder = UPLOAD_DIRS[kind];
  const relativePath = `${folder}/${filename}`;
  const klien = klienObjectStorage();

  if (klien) {
    // Opsi 2: object storage (RustFS / MinIO / S3).
    await klien.putObject(keyS3(relativePath), file.buffer, mimeType);
  } else {
    // Opsi 1: disk lokal.
    const absoluteDir = pathDisk(folder);
    await mkdir(absoluteDir, { recursive: true });

    const { writeFile } = await import('node:fs/promises');
    await writeFile(path.join(absoluteDir, filename), file.buffer);
  }

  return {
    relativePath,
    filename,
    mimeType,
    size: file.size,
    url: `/api/uploads/${filename}`,
  };
}

/**
 * Hapus berkas dari disk.
 *
 * Dipakai saat berkas diganti (upload baru menimpa) — berkas lama tak
 * boleh menggantung di disk. Kegagalan dihabaikan: berkas yang sudah
 * hilang bukan error.
 *
 * @param relativePath Path relatif seperti `uploads/photos/abc.jpg`.
 */
export async function removeUpload(relativePath: string | null | undefined): Promise<void> {
  if (!relativePath) return;

  // Hanya path di dalam folder `uploads/` yang boleh dihapus — mencegah
  // penghapusan file di luar area unggahan bila kolom berisi data aneh.
  const normalized = relativePath.replace(/\\/g, '/');
  if (!normalized.startsWith('uploads/')) return;

  const klien = klienObjectStorage();
  if (klien) {
    // Opsi 2: hapus objek di storage.
    try {
      await klien.deleteObject(keyS3(normalized));
    } catch {
      // Berkas sudah tidak ada / storage tak terjangkau — bukan error.
    }
    return;
  }

  const target = pathDisk(normalized);
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return;

  try {
    await unlink(target);
  } catch {
    // Berkas sudah tidak ada — bukan error.
  }
}

/**
 * Baca seluruh isi berkas dari backend aktif.
 *
 * Dipakai jalur penyajian berkas supaya controller tak perlu tahu
 * backend mana yang aktif.
 *
 * @param relativePath Path relatif seperti `uploads/files/abc.pdf`.
 * @returns Isi berkas, atau `null` bila tak ditemukan.
 */
export async function readUpload(relativePath: string): Promise<Buffer | null> {
  const normalized = relativePath.replace(/\\/g, '/');
  if (!normalized.startsWith('uploads/')) return null;

  const klien = klienObjectStorage();
  if (klien) {
    try {
      return await klien.getObject(keyS3(normalized));
    } catch {
      return null;
    }
  }

  const target = pathDisk(normalized);
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return null;
  try {
    return readFileSync(target);
  } catch {
    return null;
  }
}

/**
 * Resolve path absolut sebuah berkas unggahan, dengan proteksi path
 * traversal.
 *
 * Berkas disimpan di SUBDIREKTORI (`uploads/photos/`, `uploads/files/`),
 * tapi URL-nya hanya memuat nama berkas (`/api/uploads/<nama>`). Jadi
 * pencarian dilakukan di kedua subfolder itu.
 *
 * @param filename Nama berkas (bukan path lengkap).
 * @returns Path absolut, atau `null` bila nama berkas tidak aman.
 */
export function resolveUploadPath(filename: string): string | null {
  if (!isPlainFilename(filename)) {
    return null;
  }

  for (const folder of Object.values(UPLOAD_DIRS)) {
    const target = pathDisk(`${folder}/${filename}`);
    if (!target.startsWith(UPLOAD_ROOT + path.sep)) continue;
    if (existsSync(target)) return target;
  }

  return null;
}

/** Info berkas yang cukup untuk tiket & penyajian, apa pun backendnya. */
export interface InfoBerkas {
  /** Path relatif berawalan `uploads/` — kunci yang dipakai DB & S3. */
  relatif: string;
  /** Ukuran byte. */
  ukuran: number;
  /**
   * Sidik jari stabil untuk tiket.
   *
   * - Backend disk  : path absolut + mtime (perilaku lama, tak berubah).
   * - Backend S3    : ETag objek (tidak ada mtime di object storage).
   */
  capJari: string;
}

/**
 * Cari info berkas dari nama polos, TANPA peduli backend aktif.
 *
 * Dipakai jalur unduhan bertiket: pada backend S3 berkas tidak ada di
 * disk, jadi `resolveUploadPath` mengembalikan `null`. Menggantungkan
 * tiket pada disk akan mematikan unduhan begitu pindah ke object storage.
 *
 * @param filename Nama berkas polos dari URL.
 */
export async function infoBerkas(filename: string): Promise<InfoBerkas | null> {
  if (!isPlainFilename(filename)) return null;

  const klien = klienObjectStorage();
  if (klien) {
    for (const folder of Object.values(UPLOAD_DIRS)) {
      const relatif = `${folder}/${filename}`;
      try {
        const head = await klien.headObject(keyS3(relatif));
        if (head) {
          return {
            relatif,
            ukuran: head.size,
            capJari: head.etag ? `s3:${head.etag}` : `s3:${head.size}`,
          };
        }
      } catch {
        // Coba folder berikutnya.
      }
    }
    return null;
  }

  const absolute = resolveUploadPath(filename);
  if (!absolute) return null;
  const info = statSync(absolute);
  return {
    relatif: `uploads/${path.relative(UPLOAD_ROOT, absolute).replace(/\\/g, '/')}`,
    ukuran: info.size,
    capJari: `disk:${absolute}|${info.size}|${Math.floor(info.mtimeMs)}`,
  };
}

/**
 * Nama berkas dari URL harus polos: tanpa pemisah path dan tanpa `..`.
 *
 * Dipisah dari `resolveUploadPath` supaya pemanggil bisa membedakan
 * "nama tidak valid" (400) dari "berkas tidak ada di disk" (404).
 *
 * @param filename Nama berkas dari parameter URL.
 */
export function isPlainFilename(filename: string): boolean {
  return Boolean(filename) && !filename.includes('/') && !filename.includes('\\') && !filename.includes('..');
}

/**
 * Apakah berkas benar-benar ada di salah satu folder unggahan.
 *
 * Dipakai untuk menandai tautan berkas yang datanya ada di DB tetapi
 * filenya tidak ikut termigrasi (berkas lama hilang).
 *
 * @param filename Nama berkas polos.
 * @param folder Folder unggahan yang diperiksa (default: semua).
 */
export function uploadFileExists(
  filename: string | null | undefined,
  folder?: keyof typeof UPLOAD_DIRS,
): boolean {
  if (!filename || !isPlainFilename(filename)) return false;
  const folders = folder ? [UPLOAD_DIRS[folder]] : Object.values(UPLOAD_DIRS);
  return folders.some((dir) => existsSync(pathDisk(`${dir}/${filename}`)));
}

/**
 * Resolve path absolut dari path relatif tersimpan (mis.
 * `uploads/photos/abc.jpg`).
 *
 * Berbeda dengan `resolveUploadPath` yang menerima NAMA berkas dari URL,
 * fungsi ini menerima path relatif lengkap — dipakai saat perlu memeriksa
 * keberadaan berkas di disk.
 *
 * @param relativePath Path relatif seperti `uploads/photos/abc.jpg`.
 * @returns Path absolut, atau `null` bila path tak aman / tak di dalam
 *          folder `uploads/`.
 */
export function resolveUploadRelativePath(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;

  const normalized = relativePath.replace(/\\/g, '/');
  if (!normalized.startsWith('uploads/')) return null;

  const target = pathDisk(normalized);
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return null;

  return target;
}

/**
 * Ambil path relatif berkas dari path relatif tersimpan.
 *
 * Kolom DB bisa berisi URL absolut (data legacy) — yang seperti itu tak
 * boleh diproses sebagai path lokal.
 *
 * @param relativePath Nilai kolom DB.
 */
export function toUploadRelativePath(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;
  const normalized = relativePath.replace(/\\/g, '/');
  if (!normalized.startsWith('uploads/')) return null;
  return normalized;
}
