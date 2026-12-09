import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors';

/**
 * Rate limiter berbasis memori untuk endpoint sensitif (login).
 *
 * Kenapa implementasi sendiri, bukan `express-rate-limit`:
 * - Spec §10b mengunci daftar dependency; menambah paket berarti mengubah
 *   kontrak versi yang sudah diverifikasi.
 * - Kebutuhan kita sempit: satu endpoint, kuota per kombinasi IP+username.
 *
 * CATATAN OPERASIONAL: store bersifat in-memory per proses. Pada deployment
 * multi-instance, kuota effectively terpecah per instance. Untuk R1 (single
 * instance) ini memadai; bila diskalakan, pindahkan ke store bersama
 * (Redis) — antarmuka `RateLimiterStore` di bawah sudah disiapkan untuk itu.
 */

/** Batas default: 5 percobaan per 15 menit. */
export const DEFAULT_LOGIN_MAX_ATTEMPTS = 5;

/** Jendela waktu default: 15 menit (dalam milidetik). */
export const DEFAULT_LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Satu catatan kuota untuk satu kunci (kombinasi IP + username). */
interface AttemptRecord {
  /** Jumlah percobaan yang terpakai dalam jendela berjalan. */
  count: number;
  /** Waktu kedaluwarsa catatan ini (epoch ms). */
  resetAt: number;
}

/** Penyimpanan kuota — saat ini in-memory. */
export class RateLimiterStore {
  private readonly records = new Map<string, AttemptRecord>();

  /** Ambil catatan kuota untuk kunci tertentu. */
  get(key: string): AttemptRecord | undefined {
    return this.records.get(key);
  }

  /** Simpan / perbarui catatan kuota. */
  set(key: string, record: AttemptRecord): void {
    this.records.set(key, record);
  }

  /** Hapus catatan (dipakai saat kuota direset). */
  delete(key: string): void {
    this.records.delete(key);
  }

  /** Buang seluruh catatan (dipakai test). */
  clear(): void {
    this.records.clear();
  }

  /** Jumlah catatan aktif — untuk observability & test. */
  get size(): number {
    return this.records.size;
  }
}

/** Store global — dipakai oleh middleware bawaan. */
export const defaultRateLimiterStore = new RateLimiterStore();

/**
 * Ambil IP pengirim.
 *
 * `app.set('trust proxy', 1)` sudah aktif, jadi `req.ip` memakai header
 * `X-Forwarded-For` sesuai proxy di depan. Kalau proxy tidak ada, `req.ip`
 * mengembalikan IP socket.
 */
function clientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

/**
 * Middleware rate limit.
 *
 * @param options Konfigurasi kuota.
 * @param options.maxAttempts Jumlah percobaan maksimum dalam satu jendela.
 * @param options.windowMs Panjang jendela waktu.
 * @param options.keyBuilder Fungsi penentu kunci kuota (default: IP + username).
 * @param options.store Penyimpanan kuota (default: store global).
 * @param options.onBlocked Dipanggil saat kuota habis (default: balas 429).
 * @param options.message Kalimat 429 (default: kalimat generik "percobaan login").
 *                        Bisa berupa fungsi yang menerima sisa detik.
 */
export function rateLimit(options: {
  maxAttempts?: number;
  windowMs?: number;
  keyBuilder?: (req: Request) => string;
  store?: RateLimiterStore;
  onBlocked?: (req: Request, res: Response, retryAfterSeconds: number) => void;
  message?: string | ((retryAfterSeconds: number) => string);
}) {
  const maxAttempts = options.maxAttempts ?? DEFAULT_LOGIN_MAX_ATTEMPTS;
  const windowMs = options.windowMs ?? DEFAULT_LOGIN_WINDOW_MS;
  const store = options.store ?? defaultRateLimiterStore;
  const keyBuilder =
    options.keyBuilder ??
    ((req: Request) => `${clientIp(req)}|${String((req.body ?? {}).username ?? '')}`.toLowerCase());

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = keyBuilder(req);
    const now = Date.now();
    const record = store.get(key);

    // Catatan belum ada atau sudah kedaluwarsa → mulai jendela baru.
    if (!record || record.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    // Kuota habis → tolak dengan 429 + Retry-After.
    if (record.count >= maxAttempts) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));

      if (options.onBlocked) {
        options.onBlocked(req, res, retryAfterSeconds);
        return;
      }

      const pesan =
        typeof options.message === 'function'
          ? options.message(retryAfterSeconds)
          : (options.message ??
            `Terlalu banyak percobaan login. Coba lagi dalam ${retryAfterSeconds} detik.`);

      next(new AppError(429, 'RATE_LIMITED', pesan));
      return;
    }

    // Kuota masih tersedia → pakai satu slot lalu lanjut.
    record.count += 1;
    store.set(key, record);
    next();
  };
}

/**
 * Rate limiter khusus `POST /api/auth/login`.
 *
 * Kunci kuota = IP + username (lowercase). Kombinasi ini mencegah dua hal:
 * - penyerang mengunci akun korban dengan kunci IP saja (korban bisa saja
 *   memakai IP berbeda),
 * - penyerang lolos dari kuota dengan memakai banyak username berbeda
 *   dari satu IP.
 *
 * Kuota direset setelah login BERHASIL — supaya pengguna sah yang salah
 * ketik beberapa kali lalu akhirnya benar tidak terkunci 15 menit.
 */
export const loginRateLimiter = rateLimit({
  maxAttempts: DEFAULT_LOGIN_MAX_ATTEMPTS,
  windowMs: DEFAULT_LOGIN_WINDOW_MS,
});

/**
 * Reset kuota login untuk kombinasi IP + username tertentu.
 *
 * Dipanggil setelah autentikasi berhasil.
 *
 * @param req Request Express.
 * @param store Penyimpanan kuota (default: store global).
 */
export function resetLoginRateLimit(req: Request, store: RateLimiterStore = defaultRateLimiterStore): void {
  const key = `${clientIp(req)}|${String((req.body ?? {}).username ?? '')}`.toLowerCase();
  store.delete(key);
}

/** Batas percobaan permintaan reset password per jendela waktu. */
export const DEFAULT_PASSWORD_RESET_MAX_ATTEMPTS = 5;

/**
 * Batas permintaan reset password per IP per jendela waktu.
 *
 * Lapis pertama dari dua lapis proteksi. Email yang berbeda tiap request
 * tidak boleh membuat kuota baru — kalau begitu endpoint ini bisa dipakai
 * sebagai oracle untuk menebak email terdaftar.
 */
export const DEFAULT_PASSWORD_RESET_IP_MAX_ATTEMPTS = 10;

/**
 * Limiter per IP untuk `POST /api/password/request-reset`.
 *
 * Kunci kuota HANYA IP. Alasannya: endpoint membalas berbeda untuk email
 * terdaftar vs tidak terdaftar (paritas legacy), jadi tanpa lapis ini
 * penyerang bisa mengiterasi email dan memakai respons 404/200 sebagai oracle.
 */
export const passwordResetIpRateLimiter = rateLimit({
  maxAttempts: DEFAULT_PASSWORD_RESET_IP_MAX_ATTEMPTS,
  windowMs: DEFAULT_LOGIN_WINDOW_MS,
  keyBuilder: (req: Request) => clientIp(req),
  message: (retryAfterSeconds) =>
    `Terlalu banyak permintaan reset password dari alamat ini. Coba lagi dalam ${retryAfterSeconds} detik.`,
});

/**
 * Limiter per (IP + email) untuk `POST /api/password/request-reset`.
 *
 * Lapis kedua — mencegah spam permintaan untuk satu email yang sama.
 *
 * Email dinormalisasi (trim + lowercase) supaya varian whitespace tidak
 * membuat kuota terpisah untuk user yang sama.
 */
export const passwordResetRateLimiter = rateLimit({
  maxAttempts: DEFAULT_PASSWORD_RESET_MAX_ATTEMPTS,
  windowMs: DEFAULT_LOGIN_WINDOW_MS,
  keyBuilder: (req: Request) =>
    `${clientIp(req)}|${String((req.body ?? {}).email ?? '').trim().toLowerCase()}`,
  message: (retryAfterSeconds) =>
    `Terlalu banyak permintaan reset password untuk email ini. Coba lagi dalam ${retryAfterSeconds} detik.`,
});
